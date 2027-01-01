// SAO 100 Floors — Floor 003 3D Quest Demo v2 (MIT)
// 主線：霧中鈴聲 → 兩名騎士 → 山間隘口（野外 Boss 怠惰樹人、小村代塞爾）→ 枯根之廳（守層 Boss 邪惡樹人・涅里烏斯）。
// 支線：公會的證明（女王蜘蛛巢穴）、拉繩人的最後一趟（樹城升降籃）。數值依 floors/floor-003 規格。
// 依 TECH_STACK_AND_ENGINE_MANUAL 實裝：Draw call 預算與三檔畫質、SAO 特效（§3）、自動曝光（§4）、全域風場與天氣（§5）、
// 鎖敵與 120 ms 輸入緩衝（§6）、仇恨值表與 AI 隊友行為樹（§7）、save-schema 存檔／雙死亡模式／Entity Snapshot／雙語（§8）、
// 鍵鼠＋手把震動＋觸控（§9）、人眼高度英雄構圖進場（§10）。主角為原創劍士造型。
import * as THREE from 'three';
import { createAincradCinemaPipeline } from '../floor-001/aincrad-lighting.js?v=2';
import * as ART from './art.js?v=8';
import { LOOK, Lamp, createLightRig, useField } from './look.js?v=1'; // 霧、漏光、燈光場與固定點光名額
import * as FL from './flora.js?v=1';
import { createPhonePipeline } from './post.js?v=1'; // 手機檔的輕量後製（電腦高畫質沿用 S05）
import { poseNerius, createNeriusFx } from './nerius.js?v=3';
import { createAmbience } from './ambience.js?v=2';
import { createFx } from './fx.js?v=3';
import { createTown } from './town.js?v=2';
import { preloadPeople, createFighter } from './people.js?v=2';
import { NEST, PASS, LIFT, buildNest, buildPass, createRegion } from './places.js?v=2';
import { createQueen, createTreent } from './foes.js?v=2';
import { tr, applyDom, localize } from './i18n.js?v=5';
import { createMenu, settingsPanel, syncSettings, paintVolume, symbol } from '../../shared/aincrad-ui/menu.js?v=1'; // 共用系統選單
import { createUiSkin } from '../../shared/ui-skin/skin.js?v=1'; // S54：選單的兩款外觀
import { lessons, readSlot, mountBar, highlight, slotSummary, bindEditor } from '../floor-001/palette.js?v=2'; // 與第一層共用技能快捷欄（同一組欄位與改鍵）
import { chime } from '../floor-001/controls.js?v=2'; // 第一層選單音
import { watchOrientation } from '../../shared/phone/orient.js?v=1'; // S41 手機轉向、防連點放大、靜音鍵與背景暫停
import { stopZoom } from '../../shared/phone/zoom.js?v=1';
import { unlockOnTap, playWhenSilent, pauseInBackground } from '../../shared/phone/sound.js?v=1';
import { createGroundWarn } from '../../shared/ground-warn/ground-warn.js?v=1'; // S43 地面攻擊預警
import { createDynres, enabled } from '../../shared/dynres/dynres.js?v=1'; // S25 連續卡頓時先降算圖解析度（?dynres=0 關閉）
import { createFpsMeter } from '../../shared/fps-meter/fps-meter.js?v=1'; // S38 網址加 ?fps=1 顯示幀率

const RAW = 'https://raw.githubusercontent.com/waterdolphinkiller/sao-100-floors/main/floors/floor-003/audio/';
const TRACKS = { town: '01-zumfut-heartbeat.ogg', mist: '02-mist-listens.ogg', war: '03-black-and-white.ogg', boss: '04-withered-root-hall.ogg' };
const PBR = '../floor-001/textures/pbr/';
const HDR_URL = PBR + 'aincrad_sky_1k.hdr';
const SWORD_URL = '../floor-001/models/weapon_straight_sword.glb';
const RAPIER_URL = '../floor-001/models/weapon_rapier.glb';
// 三種武器數值照第一層 docs/demos/floor-001/game.js WEAPONS
const WEAPONS = [
  { id: 'sword', nameKey: 'w.sword', skillKey: 'sk.sword', light: 105, skill: 310, color: 0x6ce8ff, css: '#7ceeff', recovery: 0.48, range: 3.4, len: 1.18, url: SWORD_URL, skillStyle: 1 },
  { id: 'rapier', nameKey: 'w.rapier', skillKey: 'sk.rapier', light: 92, skill: 335, color: 0xffb8cc, css: '#ffc2d4', recovery: 0.34, range: 3.65, len: 1.28, url: RAPIER_URL, skillStyle: 4 },
  { id: 'curved', nameKey: 'w.curved', skillKey: 'sk.curved', light: 124, skill: 355, color: 0xf7c976, css: '#f8d288', recovery: 0.58, range: 3.55, len: 1.24, url: null, skillStyle: 2 },
];
const CFG = {
  maxHp: 1000, level: 4, // 第一層主角數值：HP 1000、LV 4
  walk: 5.2, run: 8.4, staminaMax: 100, dodgeCost: 24, runDrain: 14, staminaRegen: 22,
  combo: [{ dmg: 110, t: 0.36 }, { dmg: 125, t: 0.36 }, { dmg: 175, t: 0.5 }],
  skill: { dmg: 430, t: 0.45, stiff: 0.8, cd: 3.0 }, tapMax: 0.28, chargeTime: 0.55,
  dodge: { t: 0.42, iframe: 0.3, dist: 5.2 }, parry: { window: 0.22, recover: 0.26, cd: 0.45 },
  inputBuffer: 0.12, hitstop: { combo: 0.045, skill: 0.06, parry: 0.07, kill: 0.12 },
  switchCd: 9, switchBonus: 1.5,
  potionHealPct: 0.35, potions: 0, healCrystals: 3, healCrystalPct: 0.38, antidotes: 3, col: 2400,
  vis: { zumfut: 190, edge: 70, deep: 24, clearing: 36, hall: 80, nest: 46, torch: 62, pass: 170 }, regroupDelay: 20, regroupDur: 6, stirMult: 1.6, disperseR: 8, // environment.yaml combat_disperse_radius_m / regroup_delay_s
  bellHold: 2.4, safeZ: -18,
  spider: { hp: 420, speed: 4.6, sense: 15, biteTel: 0.8, bitePct: 0.05 },
  knight: { hp: 2000, speed: 4.2 },
  boss: { barHp: 2500, bars: 4, radius: 2.8, arena: 26 },
  expYield: 23700,
};
const WEATHER = [['canopy_dappled', 0.48], ['drizzle_under_canopy', 0.30], ['heavy_mist_surge', 0.22]]; // environment.yaml weather_cycle
const RANK = { 1: 1, 2: 2, 4: 3, 3: 4, 5: 5 }; // 關卡編號沿用舊存檔與 ?stage= 連結：3＝枯根之廳，隘口後來補上所以是 4；5＝攻略後自由探索
const TIERS = { ultra: { dpr: 1.55, shadow: 2048, pipeline: true, grain: 0.05 }, high: { dpr: 1.4, shadow: 2048, pipeline: true, grain: 0.035 }, performance: { dpr: 1.25, shadow: 1024, pipeline: 'phone', grain: 0 } }; // 手冊：像素比上限 1.55（行動端 1.25）
// 手機檔的五段細節：由 S25 動態解析度偵測卡頓，依序降解析度、植被密度、多重取樣與光束，順了再升回來
const STEPS = [{ dpr: 1.25, samples: 4, ray: true, plants: 1 }, { dpr: 1.1, samples: 4, ray: true, plants: 0.8 }, { dpr: 1, samples: 2, ray: true, plants: 0.62 }, { dpr: 0.88, samples: 2, ray: false, plants: 0.45 }, { dpr: 0.75, samples: 0, ray: false, plants: 0.3, direct: true }];
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
let seed = 3003; const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const $ = (id) => document.getElementById(id);
const realNow = () => performance.now() / 1000;

export function startGame({ playerId = 'GUEST', autostart = null, quality = null, weather = null } = {}) {
  // ------------------------------------------------------------------ settings & i18n
  const store = { get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } } };
  const settings = Object.assign({ quality: 'auto', lang: (navigator.language || 'zh').toLowerCase().startsWith('zh') ? 'zh' : 'en' }, store.get('sao100.f003.settings', {}));
  if (quality) settings.quality = quality;
  const T = (k, v) => tr(settings.lang, k, v), bi = (zh, en) => (settings.lang === 'en' ? en : zh);
  const saveSettings = () => store.set('sao100.f003.settings', settings);
  ART.preloadCreatures().then((st) => { G.creatures = st; upgradeSpiders(); return ART.prepareElfKnights(2); }).then((n) => { G.creatures = { ...ART.creatureStatus(), elfPool: n }; upgradeDuel(); });
  // shared aincrad-ui preferences (quality auto/detail/smooth, toggles, volumes)
  const f001 = store.get('f001.journey.v1', {}); // 第一層的設定：跨樓層沿用畫質、音量與動態偏好
  const prefs = Object.assign({ quality: 'auto', show: false, skip: false, quiet: false, radar: true, muted: false, fps: false, effects: 70, ambient: 80 },
    Object.fromEntries(['quality', 'skip', 'quiet', 'muted', 'effects', 'ambient'].filter(k => f001[k] !== undefined).map(k => [k, f001[k]])), store.get('sao100.f003.prefs', {}));
  const prefQ = { auto: 'auto', detail: 'ultra', smooth: 'performance' };
  if (!quality) settings.quality = prefQ[prefs.quality] || 'auto';
  const savePrefs = () => store.set('sao100.f003.prefs', prefs);

  // ------------------------------------------------------------------ renderer, quality tiers, lighting
  const canvas = $('game'), mobile = matchMedia('(pointer:coarse)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !(settings.quality === 'performance' || (settings.quality === 'auto' && mobile)), stencil: true, powerPreference: 'high-performance' }); // 手機檔在 post.js 的畫布裡做多重取樣，螢幕緩衝不必再開一份
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  const detectTier = () => {
    if (mobile) return 'performance';
    try { const gl = renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info'), r = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '';
      if (/SwiftShader|llvmpipe|Software|Basic Render/i.test(r)) return 'performance';
      if (/Apple M\d|NVIDIA|GeForce|RTX|Radeon RX|Radeon Pro/i.test(r)) return 'ultra'; } catch { }
    return 'high';
  };
  let tierName = settings.quality === 'auto' ? detectTier() : settings.quality;
  const buildTier = tierName, lean = buildTier === 'performance'; // lean：場景用手機檔的內容量建置
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 900);
  scene.environment = ART.smallSky(renderer); // 反射用的環境：內建的小張天空；電腦高畫質再換成完整 HDR
  let pipeline = null, phone = null; // 後製：電腦高畫質用第一層共用管線（S05），手機檔用 post.js；都不支援時直接繪製
  const hemi = new THREE.HemisphereLight(0xd6e0da, 0x2f3826, 0.75); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffe6cc, 2.3); // canopy_filtered_kelvin 4800K
  sun.castShadow = true; Object.assign(sun.shadow.camera, { left: -38, right: 38, top: 38, bottom: -38, near: 1, far: 220 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04; scene.add(sun, sun.target);
  const fogColor = new THREE.Color(0xB3BEB6), fogTown = new THREE.Color(0xAEB9B0), fogDeep = new THREE.Color(0x8FA399);
  scene.fog = new THREE.FogExp2(fogColor, 1.73 / CFG.vis.zumfut); scene.background = fogColor.clone();
  // 每區一盞會投影的主光、一盞半球光和固定幾盞點光：光源數量不變，換區不必重編著色器。leak：漏光 [強度, 一格公尺, 亮斑增益]
  const LIGHT = {
    forest: { hemi: 1.5, sun: 4.4, sunCol: 0xffdfb4, env: 0.3, sky: 0xcfe2da, ground: 0x30331c, fog: null, beam: 1, leak: [0.92, 34, 1.5], ray: 1 },
    hall: { hemi: 1.25, sun: 6.2, sunCol: 0xe8e2d4, env: 0.32, sky: 0x9fb0b8, ground: 0x453a2c, fog: 0x1c1b1a, bg: 0x0c0c0d, beam: 0, ray: 0 },
    nest: { hemi: 1.7, sun: 7.5, sunCol: 0xdfeef0, env: 0.16, sky: 0x9fb4b0, ground: 0x2a251e, fog: 0x131c1b, bg: 0x0b0f0e, beam: 0, ray: 0 },
    pass: { hemi: 2.0, sun: 4.0, sunCol: 0xffe8c8, env: 0.34, sky: 0xd4e2ea, ground: 0x4c4636, fog: 0xb4c0c5, bg: 0xb4c0c5, beam: 0.7, leak: [0.55, 58, 1.35], ray: 0.55 },
  };
  let lightBase = LIGHT.forest;
  ART.installHeightFog();
  if (!lean) ART.loadHdrEnvironment(renderer, scene, HDR_URL, 0.3);
  const grainEl = $('grain'); let basePR = 1; const query = new URLSearchParams(location.search);
  const dynres = createDynres({ on: enabled(query.get('dynres')), apply: (k) => (lean && tierName === 'performance' ? applyStep(Math.round((1 - k) * 10)) : renderer.setPixelRatio(basePR * k)) }), fpsMeter = (on) => createFpsMeter({ position: 'f003', search: on ? '?fps=1' : undefined, getScale: () => dynres.scale });
  let meter = fpsMeter(prefs.fps); // S38：設定頁的「顯示 FPS」或網址 ?fps=1
  // 畫面被鎖在 30 幀時（手機省電模式、瀏覽器限速），降畫質不會更順。開場停畫十來幀，只量螢幕節拍；遊戲中降到最低階仍釘在 33 ms 也視同鎖幀。
  // 鎖幀期間 S25 的門檻由 18 改成 36 ms，讓畫質升回來；一出現更短的幀就改回 60 幀目標
  const beat = { cap: false, n: 0, fast: 0, slow: 0, t: 0, skip: 0, list: [] };
  function setCap(on) { beat.cap = on; dynres.config.high = on ? 36 : 18; dynres.reset(performance.now()); }
  function watchBeat(ms) {
    if (beat.skip > 0) { beat.skip--; if (ms > 2 && ms < 200) beat.list.push(ms); if (!beat.skip && beat.list.length > 5) { const m = beat.list.sort((a, b) => a - b)[beat.list.length >> 1]; beat.list = []; if (m > 30 && m < 36) setCap(true); } return; }
    if (!G.playing || G.paused || G.fading || ms > 500) { beat.n = beat.fast = beat.slow = beat.t = 0; return; }
    beat.n++; beat.t += ms; if (ms < 28) beat.fast++; else if (ms > 38) beat.slow++;
    if (beat.t < 1500) return;
    if (beat.cap ? beat.fast > beat.n * 0.3 : dynres.scale <= dynres.config.floor && beat.n > 30 && beat.fast <= beat.n * 0.04 && beat.slow <= beat.n * 0.1) setCap(!beat.cap);
    beat.n = beat.fast = beat.slow = beat.t = 0;
  }
  let stepNow = 0, FWref = null, phoneBad = false;
  function applyStep(i) { stepNow = Math.min(STEPS.length - 1, Math.max(0, i)); const q = STEPS[stepNow]; basePR = Math.min(devicePixelRatio, q.dpr); renderer.setPixelRatio(basePR); phone?.configure({ samples: q.samples, ray: q.ray, sharpen: q.dpr < 1 ? 0.55 : 0.42 }); FWref?.setDetail(q.plants); }
  function applyTier(name) {
    tierName = name; const t = TIERS[name];
    if (t.pipeline === 'phone') { if (!phone && !phoneBad) try { phone = createPhonePipeline(renderer, camera, { sunDir: () => LOOK.fogSun.value }); phone?.selfTest().then(ok => { if (ok) return; phone.dispose(); phone = null; phoneBad = true; }); } catch { phone = null; } applyStep(lean ? Math.round((1 - (dynres.scale || 1)) * 10) : 0); }
    else { if (t.pipeline && !pipeline) try { pipeline = createAincradCinemaPipeline(renderer, camera); } catch { pipeline = null; } basePR = Math.min(devicePixelRatio, t.dpr, mobile ? 1.25 : 1.55); renderer.setPixelRatio(basePR * (dynres.scale || 1)); }
    if (sun.shadow.mapSize.x !== t.shadow) { sun.shadow.mapSize.set(t.shadow, t.shadow); sun.shadow.map?.dispose(); sun.shadow.map = null; }
    grainEl.style.opacity = t.grain;
  }
  applyTier(tierName);

  // ------------------------------------------------------------------ world
  const texLoader = new THREE.TextureLoader();
  const pbr = (id, rep) => {
    const load = (m, srgb) => { const t = texLoader.load(`${PBR}${id}_${m}.webp`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
    return { map: load('diff', true), normalMap: load('nor', false) }; // 場景用輕量材質，不必下載粗糙度貼圖
  };
  const forest = new THREE.Group(); scene.add(forest);
  const grid = new Map(), CELL = 12;
  const gridAdd = (c) => { const k = `${Math.floor(c.x / CELL)},${Math.floor(c.z / CELL)}`; (grid.get(k) || grid.set(k, []).get(k)).push(c); };
  const pathX = (z) => Math.sin(z / 60) * 22 - z * 0.08;
  const CLEARING = new THREE.Vector3(-46, 0, 345);
  const gridDrop = (test) => { for (const [k, l] of grid) grid.set(k, l.filter(c => !test(c))); };
  // 女王蜘蛛巢穴每輪隨機開在三處之一；三處都先留出空地，倒木才不會和樹重疊
  const nestSpots = [[42, 110, -1.2], [-48, 205, 1.2], [46, 300, -1.2]].map(([dx, z, yaw]) => { const x = pathX(z) + dx, c = Math.cos(yaw), n = Math.sin(yaw); return { x, z, yaw, clear: [[14, -2.5, 19], [0, 5, 12]].map(([a, b, r]) => ({ x: x + a * c + b * n, z: z - a * n + b * c, r })) }; });
  const FW = ART.buildForest({ forest, pbr, pathX, CLEARING, tier: buildTier, addCollider: gridAdd, clear: nestSpots.flatMap(s => s.clear) });
  FWref = FW; const { baobabs, bells, spirit, portal, spiritLight } = FW;
  const GATE = FW.gate.pos;
  const HALL = new THREE.Vector3(800, 0, 0);
  const hall = new THREE.Group(); hall.position.copy(HALL); hall.visible = false; scene.add(hall);
  const HW = ART.buildHall({ hall, pbr, arena: CFG.boss.arena, tier: buildTier });
  // ---- 區域：森林與樹城、枯根之廳、女王蜘蛛巢穴、北部隘口與代塞爾。巢穴與隘口第一次進入時才建
  let zone = 'forest', town = null; const ORIGIN = { forest: new THREE.Vector3(), hall: HALL, nest: NEST, pass: PASS }, ZN = { nest: null, pass: null };
  const nestG = new THREE.Group(), passG = new THREE.Group(); nestG.position.copy(NEST); passG.position.copy(PASS); nestG.visible = passG.visible = false; scene.add(nestG, passG);
  const liftRg = createRegion([{ a: [-9, -80], b: [-38, -114], r: 10 }, { a: [-38, -114], b: [LIFT.x, LIFT.z], r: 7 }]); // 安全圈北側只有通往升降籃的木棧道可走
  // 幾何與貼圖可以先在開場畫面背後做好（PRE），任務資料仍等真的進入時才接上
  const PRE = {}, makeZone = (id) => (PRE[id] ||= id === 'nest' ? buildNest({ group: nestG, tier: buildTier }) : buildPass({ group: passG, pbr, M: FW.M, tier: buildTier }));
  function ensureZone(id) {
    if (id === 'nest' && !ZN.nest) ZN.nest = makeZone('nest');
    if (id === 'pass' && !ZN.pass) { ZN.pass = makeZone('pass'); town.spawnPass(ZN.pass); for (const i of town.data.ore) { const o = ZN.pass.ore[i]; if (o) { o.taken = true; o.g.visible = false; } } ZN.pass.setGate(town.data.treent, true); }
    return ZN[id];
  }
  const torchL = new Lamp(0xffb06a, 0, 18, 1.35); torchL.weight = 3; torchL.visible = false; scene.add(torchL);
  const v3 = new THREE.Vector3(), v3b = new THREE.Vector3();
  const sunDir = new THREE.Vector3().copy(ART.SUN_DIR), shadowAt = { x: 1e9, z: 1e9 }, FX = createFx(scene), BFX = createNeriusFx(scene, HW.rootM);

  // ------------------------------------------------------------------ player (original swordsman)
  const P = { h: ART.makeHumanoid('swordsman'), weapon: 0, pos: new THREE.Vector3(), yaw: 0, hp: CFG.maxHp, st: CFG.staminaMax,
    state: 'idle', stateT: 0, combo: 0, comboWin: 0, skillCd: 0, iframe: 0, stun: 0, poison: 0, poisonTick: 0, regen: 0,
    potions: CFG.potions, heals: CFG.healCrystals, antidotes: CFG.antidotes, col: CFG.col, switchCd: 0, bonus: 0, hit: new Set(), swingStyle: 0, swingHit: false,
    parryT: 0, parryCd: 0, webbed: 0, ride: null, deck: null, charging: false, chargeReady: false, lastStep: new THREE.Vector3(), stepSide: 1, dead: false, speed: 0 };
  scene.add(P.h.g);
  // weapons: one third-person and one first-person instance each (shared floor-001 GLBs, procedural sabre)
  const WPN = WEAPONS.map(w => { const pal = [new THREE.Color(w.color).multiplyScalar(2.6).addScalar(0.4), new THREE.Color(w.color).multiplyScalar(1.4)]; return { ...w, pal, tp: ART.weaponModel(w.id, w.url, w.len), fp: ART.weaponModel(w.id, w.url, w.len) }; });
  const W = () => WPN[P.weapon];
  const comboT = (i) => W().recovery * (i === 2 ? 1.05 : 0.75), comboD = (i) => W().light * [1, 1.12, 1.55][i];
  scene.add(camera);
  const vm = new THREE.Group(); vm.position.set(0.3, -0.3, -0.52); camera.add(vm);
  const vmPivot = new THREE.Group(); vm.add(vmPivot);
  const rig = createLightRig(scene, lean ? 2 : 4), cast = FL.createCast({ planar: lean, near: lean ? 11 : 30 }), FIELD = {}; // cast：角色的遠近面數與腳下影子；手機檔的主光陰影貼圖只在走動幾公尺後重畫
  function setWeapon(i, silent = false) {
    if (i === P.weapon && !silent && P.h.sword.children.length) return; P.weapon = i; const w = W();
    P.h.setWeapon(w.tp.group, w.len); vmPivot.clear(); w.fp.group.rotation.set(0, 0, 0); vmPivot.add(w.fp.group);
    renderWeaponHud(); w.tp.info.onChange = w.fp.info.onChange = renderWeaponHud;
    if (!silent) { sfx.equip?.(); toast(T('p.weapon', { w: T(w.nameKey) }), 1.4); }
  }
  function renderWeaponHud() { const w = W(), n = town?.enh(P.weapon) || 0; $('wname').textContent = T(w.nameKey) + (n ? ` +${n}` : '') + (town?.venom(P.weapon) ? ' ◆' : ''); $('wname').style.color = w.css; }

  // ------------------------------------------------------------------ state
  const G = { stage: 0, playing: false, paused: false, ended: false, time: 0, now: 0, hitstop: 0, bellType: 'bronze', mode: 'explorer', faction: null, ally: null, elf: null, mate: null, torch: false, lastBell: 2, wall: 0, foeKnight: null, duel: null,
    stirredAt: -999, openedAt: -999, burstAt: -999, stirAt: new THREE.Vector2(), vis: CFG.vis.zumfut, visMul: 1, weather: 'canopy_dappled', dmgTaken: 0, potionsUsed: 0, crystalsUsed: 0, deaths: 0, switches: 0, parries: 0, hurtFlash: 0, shake: 0,
    camYaw: Math.PI, camPitch: 0.32, camDist: 6.8, camDistCur: 6.8, camPitchCur: 0.32, hero: 0, lock: null, objective: null, objSpec: null, checkpoint: null, returnTo: 0,
    mood: '', flags: new Set(), view: 'fp', fpPitch: -0.06, skillT: 0, expo: 1, buf: null, fpsAcc: 0, fpsN: 0, fpsT: 0, hpLowT: 0, bossDefeated: false, fading: false };
  const enemies = []; let boss = null, nextId = 1;

  // ------------------------------------------------------------------ audio (Web Audio; floor OGG tracks + synthesized SFX)
  let ac = null, master = null, lowpass = null, sfxBus = null, curTrack = null; const music = {};
  let ambBus = null, ambience = null;
  function ensureAudio() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      lowpass = ac.createBiquadFilter(); lowpass.type = 'lowpass'; lowpass.frequency.value = 20000; lowpass.connect(ac.destination);
      master = ac.createGain(); master.gain.value = prefs.muted ? 0 : 0.9; master.connect(lowpass);
      sfxBus = ac.createGain(); sfxBus.gain.value = 0.8 * prefs.effects / 100; sfxBus.connect(master);
      for (const [k, f] of Object.entries(TRACKS)) {
        const el = new Audio(); el.crossOrigin = 'anonymous'; el.loop = true; el.preload = 'none'; el.src = RAW + f; // 走到那一區才下載
        try { const src = ac.createMediaElementSource(el), lp = ac.createBiquadFilter(), g = ac.createGain(); lp.type = 'lowpass'; lp.frequency.value = 9000; g.gain.value = 0; src.connect(lp).connect(g).connect(master); music[k] = { el, lp, g }; } catch { }
      }
      ambBus = ac.createGain(); ambBus.gain.value = 0.55 * prefs.ambient / 100; ambBus.connect(master); ambience = createAmbience(ac, ambBus);
      if (G.stage) playTrack(zoneTrack(), true);
    } catch { ac = null; }
  }
  watchOrientation(); stopZoom(); playWhenSilent(); unlockOnTap(() => { if (!ac || document.hidden) return; if (ac.state === 'suspended') ac.resume().catch(() => { }); const m = music[curTrack]; if (G.playing && m?.el.paused) m.el.play().catch(() => { }); }); // iPhone 換曲若被擋下，下一次觸控補播
  pauseInBackground({ pause: () => { for (const m of Object.values(music)) m.el.pause(); ac?.suspend(); }, resume: () => { if (!ac) return; ac.resume().catch(() => { }); if (G.playing) playTrack(curTrack, true); } });
  function playTrack(k, force = false) {
    if (!ac) { curTrack = k; return; } if (curTrack === k && !force) return; curTrack = k;
    for (const [name, m] of Object.entries(music)) {
      if (name === k) { m.el.play().catch(() => { }); m.g.gain.setTargetAtTime(0.32 * prefs.ambient / 100, ac.currentTime, 1.2); }
      else { m.g.gain.setTargetAtTime(0, ac.currentTime, 0.8); setTimeout(() => { if (curTrack !== name) m.el.pause(); }, 3000); }
    }
  }
  const zoneTrack = () => { const fight = boss && boss.alive && !boss.dormant; if (zone === 'hall' || (zone === 'nest' && fight)) return 'boss'; if (zone === 'pass') return fight ? 'war' : P.pos.z < -84 ? 'town' : 'mist'; if (zone === 'nest') return 'mist'; return P.pos.z < -15 ? 'town' : G.stage === 2 && P.pos.distanceTo(CLEARING) < 110 && (!G.faction || G.foeKnight) ? 'war' : 'mist'; };
  const duckMusic = (v, tc) => { if (ac && music[curTrack]) music[curTrack].g.gain.setTargetAtTime(v * prefs.ambient / 100, ac.currentTime, tc); };
  function noiseBuf(sec) { const b = ac.createBuffer(1, ac.sampleRate * sec, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; }
  function tone(f, dur, type = 'sine', vol = 0.2, delay = 0) { if (!ac) return; const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g).connect(sfxBus); o.start(t); o.stop(t + dur + 0.05); }
  function noise(dur, f0, f1, vol = 0.4, type = 'bandpass') { if (!ac) return; const t = ac.currentTime, s = ac.createBufferSource(); s.buffer = noiseBuf(dur + 0.05); const bp = ac.createBiquadFilter(); bp.type = type; bp.frequency.setValueAtTime(f0, t); bp.frequency.exponentialRampToValueAtTime(f1, t + dur); const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(bp).connect(g).connect(sfxBus); s.start(t); }
  const sfx = {
    swing: () => noise(0.22, 700, 3400, 0.35),
    skill: () => { noise(0.4, 400, 5000, 0.5); tone(880, 0.35, 'triangle', 0.12); tone(1320, 0.3, 'triangle', 0.08, 0.05); },
    charge: () => { tone(660, 0.15, 'triangle', 0.1); tone(990, 0.25, 'triangle', 0.1, 0.08); },
    hit: () => { noise(0.12, 2400, 900, 0.5); tone(180, 0.12, 'square', 0.08); },
    hurt: () => { noise(0.25, 300, 120, 0.6, 'lowpass'); tone(90, 0.2, 'sawtooth', 0.12); },
    dodge: () => noise(0.25, 1800, 500, 0.25),
    clang: () => { for (const [f, v] of [[1870, 0.2], [2490, 0.14], [3320, 0.1], [4410, 0.06]]) tone(f, 0.9, 'sine', v); noise(0.12, 6000, 2500, 0.5, 'highpass'); },
    bell: (muf) => { const f0 = muf ? 330 : 660; for (const [r, a] of [[1, 1], [2, 0.5], [2.4, 0.35], [3, 0.25], [4.2, 0.12]]) tone(f0 * r, (muf ? 0.5 : 3.2) / r * 1.4, 'sine', 0.16 * a); },
    hiss: () => noise(0.5, 4000, 2000, 0.18, 'highpass'),
    roar: () => { tone(55, 1.4, 'sawtooth', 0.22); noise(1.2, 200, 80, 0.5, 'lowpass'); },
    inhale: () => { if (!ac) return; const t = ac.currentTime, s = ac.createBufferSource(); s.buffer = noiseBuf(1.6); const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.setValueAtTime(200, t); bp.frequency.exponentialRampToValueAtTime(1400, t + 1.5); const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 1.4); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6); s.connect(bp).connect(g).connect(sfxBus); s.start(t); },
    poison: () => { noise(0.9, 600, 150, 0.45, 'lowpass'); tone(70, 0.8, 'sine', 0.2); },
    stomp: () => { tone(48, 0.6, 'sine', 0.4); noise(0.4, 300, 60, 0.6, 'lowpass'); },
    crystal: () => { for (let i = 0; i < 5; i++) tone(1568 + i * 420, 0.5 - i * 0.06, 'triangle', 0.08, i * 0.03); noise(0.25, 7000, 3000, 0.2, 'highpass'); },
    hex: () => { tone(420, 0.5, 'sine', 0.18); tone(630, 0.6, 'sine', 0.14); tone(840, 0.7, 'sine', 0.08); },
    switch: () => { tone(660, 0.12, 'square', 0.1); tone(990, 0.18, 'square', 0.1, 0.1); },
    equip: () => { noise(0.18, 2600, 5200, 0.25, 'highpass'); tone(1320, 0.2, 'triangle', 0.06, 0.05); },
    teleport: () => { for (let i = 0; i < 8; i++) tone(500 + i * 180, 0.6, 'sine', 0.06, i * 0.05); },
    heartbeat: () => { tone(60, 0.18, 'sine', 0.45); tone(52, 0.2, 'sine', 0.35, 0.22); },
    shatter: () => { for (let i = 0; i < 6; i++) tone(1800 + Math.random() * 1600, 0.4, 'triangle', 0.06, i * 0.03); noise(0.5, 6000, 2500, 0.3, 'highpass'); },
    quest: () => { [659, 784, 988].forEach((f, i) => tone(f, 0.5, 'triangle', 0.1, i * 0.1)); }, torch: () => { noise(0.7, 900, 300, 0.3); noise(0.25, 3000, 1500, 0.15, 'highpass'); },
    victory: () => { [392, 523, 659, 784].forEach((f, i) => tone(f, 0.9, 'triangle', 0.14, i * 0.18)); },
  };
  let gamepad = null;
  const rumble = (strong, weak, ms) => { try { gamepad?.vibrationActuator?.playEffect?.('dual-rumble', { startDelay: 0, duration: ms, strongMagnitude: Math.min(1, strong), weakMagnitude: Math.min(1, weak) })?.catch?.(() => { }); } catch { } };

  // ------------------------------------------------------------------ HUD
  let bannerT = 0, promptT = 0, toastT = 0; const HUD = {};
  function banner(main, sub = '', t = 2.6) { $('banner-title').textContent = main; $('banner-sub').textContent = sub; $('cinematic-banner').classList.add('show'); bannerT = t; }
  let calloutT = 0;
  function callout(text, color = '#f3efe6') { const el = $('callout-toast'); el.textContent = text; el.style.color = color; el.classList.add('show'); calloutT = 1.45; }
  function prompt(text, t = 2.4) { $('prompt').textContent = text; $('prompt').classList.add('on'); promptT = t; }
  function toast(text, t = 2.4) { $('toast').textContent = text; $('toast').classList.add('on'); toastT = t; }
  function setObjective(stageKey, key, vars = null, pos = null, hideFar = false) { G.objSpec = { stageKey, key, vars }; G.objective = pos ? { pos: new THREE.Vector3(pos.x, pos.y || 0, pos.z), hideFar, zone } : null; renderObjective(); }
  function renderObjective() {
    const o = G.objSpec; if (!o) return; $('ostage').textContent = T(o.stageKey);
    const vars = o.vars ? Object.fromEntries(Object.entries(o.vars).map(([k, v]) => [k, typeof v === 'string' && /^[a-z0-9]+\.[a-z0-9.]+$/i.test(v) ? T(v) : v])) : null;
    const side = town?.sideGoal() || ''; $('otext').innerHTML = T(o.key, vars) + (side ? `<div class="side">${side}</div>` : '') + (zone !== 'forest' ? '' : `${side ? '' : '<br>'}<small class="wx">${T('weather.' + G.weather)}</small>`);
    document.documentElement.style.setProperty('--objh', `${$('obj').offsetHeight}px`); // 小地圖跟著目標框的高度往下讓
  }
  function updateHud() {
    const k = P.hp / CFG.maxHp, pct = `${(Math.max(0, Math.min(1, k)) * 100).toFixed(1)}%`, fmt = (n) => Math.ceil(n).toLocaleString('en-US');
    if (HUD.hp !== P.hp) { HUD.hp = P.hp; const f = $('player-hp-fill'); f.style.width = pct; $('player-hp-ghost').style.width = pct; f.classList.toggle('amber', k < 0.5 && k >= 0.2); f.classList.toggle('red', k < 0.2); $('player-hp-text').textContent = `${fmt(P.hp)} / ${fmt(CFG.maxHp)}`; }
    $('stfill').style.transform = `scaleX(${P.st / CFG.staminaMax})`;
    if (HUD.heals !== P.heals) { HUD.heals = P.heals; for (let i = 0; i < 3; i++) { $('gem-' + i).classList.toggle('on', i < P.heals); $('gem-' + i).classList.toggle('off', i >= P.heals); } $('hud-crystals').textContent = `×${P.heals}`; }
    if (HUD.anti !== P.antidotes) { HUD.anti = P.antidotes; for (let i = 0; i < 3; i++) { $('agem-' + i).classList.toggle('on', i < P.antidotes); $('agem-' + i).classList.toggle('off', i >= P.antidotes); } $('hud-antidotes').textContent = `×${P.antidotes}`; }
    const swCd = P.switchCd > 0.05 ? Math.ceil(P.switchCd * 20) : 0;
    if (HUD.sw !== swCd) { HUD.sw = swCd; const L = $('hud-switch'), F = $('switch-fill'), cd = P.switchCd > 0.05, partner = document.querySelector('.touch-actions [data-key=KeyQ]');
      L.textContent = cd ? `SWITCH ${P.switchCd.toFixed(1)}s` : 'Q SWITCH'; L.classList.toggle('ready', !cd); L.classList.toggle('cd', cd); F.style.width = cd ? `${Math.max(0, Math.min(100, (1 - P.switchCd / CFG.switchCd) * 100)).toFixed(1)}%` : '100%';
      partner.disabled = cd; partner.textContent = cd ? Math.ceil(P.switchCd) + 's' : T('ta.switch'); }
    const lk = !!(G.lock && G.lock.alive); if (HUD.lock !== lk) { HUD.lock = lk; $('hud-lock').textContent = lk ? 'LOCK ON' : 'LOCK OFF'; $('hud-lock').style.opacity = lk ? '0.92' : '0.38'; }
    setText($('ccol'), `${P.col}`);
    setText($('pois'), P.poison > 0 ? T('hud.poison', { s: Math.ceil(P.poison) }) : '');
    $('poisonfx').style.opacity = P.poison > 0 ? 1 : 0; $('damage').style.opacity = clamp(G.hurtFlash, 0, 1);
    // low-HP heartbeat vignette (§3.12)
    const low = P.hp > 0 && k < 0.2 && G.playing && !G.ended && !G.paused;
    if (low) { G.hpLowT -= 1 / 60; const beat = G.now % 0.95; $('vignette').style.opacity = 0.55 + (beat < 0.12 || (beat > 0.22 && beat < 0.32) ? 0.35 : 0); if (G.hpLowT <= 0) { G.hpLowT = 0.95; sfx.heartbeat(); rumble(0.25, 0.1, 60); } }
    else $('vignette').style.opacity = 0;
    if (lowpass) lowpass.frequency.setTargetAtTime(low ? 950 : 20000, ac.currentTime, 0.3);
  }
  const mini = $('mini').getContext('2d'); let miniT = 0;
  function drawMini() {
    const W = 264, R = W / 2, scale = zone === 'hall' ? 4.2 : zone === 'nest' ? 3.4 : zone === 'pass' ? 2.2 : 1.6; mini.clearRect(0, 0, W, W);
    mini.save(); mini.beginPath(); mini.arc(R, R, R - 2, 0, 6.283); mini.clip();
    mini.fillStyle = { hall: 'rgba(30,24,20,.78)', nest: 'rgba(14,18,18,.86)', pass: 'rgba(52,56,58,.78)' }[zone] || 'rgba(26,34,28,.72)'; mini.fillRect(0, 0, W, W);
    const c = Math.cos(G.camYaw), s = Math.sin(G.camYaw);
    const toMini = (x, z) => { const dx = x - P.pos.x, dz = z - P.pos.z; return [R - (dx * c - dz * s) * scale, R - (dx * s + dz * c) * scale]; };
    const dot = (x, z, r, col) => { const [a, b] = toMini(x, z); mini.fillStyle = col; mini.beginPath(); mini.arc(a, b, r, 0, 6.283); mini.fill(); };
    if (zone === 'hall') { const [cx, cz] = toMini(HALL.x, HALL.z); mini.strokeStyle = 'rgba(235,231,223,.5)'; mini.lineWidth = 2; mini.beginPath(); mini.arc(cx, cz, CFG.boss.arena * scale, 0, 6.283); mini.stroke(); }
    else if (ZN[zone]) { // 洞窟與峽谷：直接畫可走範圍
      const O = ORIGIN[zone]; mini.lineCap = 'round'; for (const [w, col] of [[1.2, 'rgba(235,231,223,.45)'], [0, zone === 'nest' ? 'rgba(62,70,68,.95)' : 'rgba(126,128,120,.95)']]) for (const k of ZN[zone].region.caps) { const [a, b] = toMini(O.x + k.a[0], O.z + k.a[1]), [d, e] = toMini(O.x + k.b[0], O.z + k.b[1]); mini.strokeStyle = col; mini.lineWidth = (k.r + w) * 2 * scale; mini.beginPath(); mini.moveTo(a, b); mini.lineTo(d + 0.01, e); mini.stroke(); }
      if (zone === 'pass') { dot(O.x, -166, 6, '#8ee8ff'); dot(O.x + ZN.pass.matilda.x, ZN.pass.matilda.z, 5, '#42b7aa'); }
    } else {
      mini.strokeStyle = 'rgba(217,194,127,.25)'; mini.lineWidth = 6; mini.beginPath();
      for (let z = -60; z <= 380; z += 10) { const [a, b] = toMini(pathX(z), z); z === -60 ? mini.moveTo(a, b) : mini.lineTo(a, b); } mini.stroke();
      for (const b of baobabs) dot(b.x, b.z, 16 * scale, 'rgba(160,130,100,.7)');
      for (const b of bells) dot(b.x, b.z, 5, b.hung ? '#7FD3E6' : 'rgba(217,194,127,.9)');
      dot(GATE.x, GATE.z, 5, '#8ee8ff'); for (const [x, z, col] of town?.markers() || []) dot(x, z, 4.5, col);
    }
    for (const e of enemies) if (e.alive && e.pos.distanceTo(P.pos) < 70) dot(e.pos.x, e.pos.z, e.big ? 8 : 4, '#E0574C');
    if (G.ally && G.ally.h.g.visible) dot(G.ally.pos.x, G.ally.pos.z, 4.5, '#9BD67A');
    if (G.objective && G.objective.zone === zone) { const [a, b] = toMini(G.objective.pos.x, G.objective.pos.z); const dx = a - R, dy = b - R, d = Math.hypot(dx, dy), lim = R - 20; mini.strokeStyle = mini.fillStyle = '#FFD982';
      if (d <= lim) { mini.lineWidth = 3.5; mini.beginPath(); mini.arc(a, b, 8 + Math.sin(G.now * 5) * 2, 0, 6.283); mini.stroke(); }
      else { mini.save(); mini.translate(R + dx / d * lim, R + dy / d * lim); mini.rotate(Math.atan2(dy, dx)); const k = 1 + Math.sin(G.now * 5) * 0.12; mini.scale(k, k); mini.beginPath(); mini.moveTo(16, 0); mini.lineTo(-8, 11); mini.lineTo(-3, 0); mini.lineTo(-8, -11); mini.closePath(); mini.lineWidth = 5; mini.strokeStyle = '#10151ae6'; mini.stroke(); mini.fill(); mini.restore(); } }
    { const [a, b] = toMini(P.pos.x, P.pos.z - 1), l = Math.hypot(a - R, b - R) || 1, near = G.objective?.zone === zone && Math.abs(angDiff(Math.atan2(b - R, a - R), Math.atan2(...toMini(G.objective.pos.x, G.objective.pos.z).reverse().map(v => v - R)))) < 0.4, nr = near ? R - 46 : R - 15, x = R + (a - R) / l * nr, y = R + (b - R) / l * nr; mini.font = '700 21px system-ui, sans-serif'; mini.textAlign = 'center'; mini.textBaseline = 'middle'; mini.lineWidth = 5; mini.strokeStyle = '#10151ae6'; mini.strokeText('N', x, y); mini.fillStyle = '#dfe9ea'; mini.fillText('N', x, y); }
    mini.restore();
    mini.save(); mini.translate(R, R); mini.rotate(-(P.yaw - G.camYaw)); mini.fillStyle = '#fff'; mini.beginPath(); mini.moveTo(0, -9); mini.lineTo(6, 6); mini.lineTo(-6, 6); mini.closePath(); mini.fill(); mini.restore();
    mini.strokeStyle = 'rgba(235,231,223,.35)'; mini.lineWidth = 2; mini.beginPath(); mini.arc(R, R, R - 2, 0, 6.283); mini.stroke();
    const left = zone === 'forest' ? 1 - (G.now - G.stirredAt) / (CFG.regroupDelay + CFG.regroupDur) : 0; if (left > 0) { mini.strokeStyle = '#8fe6ff'; mini.lineWidth = 5; mini.beginPath(); mini.arc(R, R, R - 3, -Math.PI / 2, -Math.PI / 2 + left * 6.283); mini.stroke(); } // 外圈藍線：霧散開還剩多久
  }
  const touchUi = matchMedia('(any-pointer:coarse)').matches;
  let ringN = 0, ringY = 0, ringR = 0; // 手機的指引箭頭繞著畫面中央走，避開目標框、小地圖與技能列
  let VW = innerWidth, VH = innerHeight; // 視窗尺寸只在改變時讀，避免每幀強制重排
  const setText = (el, s) => { if (el._t !== s) { el._t = s; el.textContent = s; } }, show = (el, on) => { const d = on ? 'block' : 'none'; if (el._d !== d) { el._d = d; el.style.display = d; } };
  const project = (p, y = 0) => { v3.set(p.x, p.y + y, p.z).project(camera); return { x: (v3.x * 0.5 + 0.5) * VW, y: (-v3.y * 0.5 + 0.5) * VH, behind: v3.z > 1 }; };
  function updateMarkers() {
    const w = $('arrowWrap'), o = G.objective;
    if (!o || o.zone !== zone || G.paused || G.hero > 0 || P.ride || P.deck) show(w, false);
    else {
      const dist = Math.hypot(o.pos.x - P.pos.x, o.pos.z - P.pos.z);
      const faint = o.hideFar && dist > 40; {
        let { x, y, behind } = project(o.pos, 2.5); const m = 60, on = !behind && x > m && x < VW - m && y > m && y < VH - m; let ang = 0;
        if (!on) { const cx = VW / 2, cy = VH / 2; let dx = x - cx, dy = y - cy; if (behind) { dx = -dx; dy = -dy; } ang = Math.atan2(dy, dx) + Math.PI / 2; if (touchUi) { const l = Math.hypot(dx, dy) || 1, port = VH > VW; if (--ringN < 0) { ringN = 30; const b = (id) => $(id).getBoundingClientRect(), t = Math.max(b('obj').bottom, port ? b('mini').bottom : 0) + 28, u = b('skill-bar').top - 46; ringY = port ? (t + u) / 2 : cy; ringR = port ? clamp((u - t) / 2, 10, VH * 0.12) : VH * 0.24; } x = port ? cx + dx / l * VW * 0.36 : VW * 0.42 + dx / l * VW * 0.27; y = ringY + dy / l * ringR; } else { const s = Math.min((cx - m) / Math.abs(dx || 1e-3), (cy - m) / Math.abs(dy || 1e-3)); x = cx + dx * s; y = cy + dy * s; } }
        show(w, true); w.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)`; $('arrow').style.transform = `rotate(${(on ? Math.PI : ang).toFixed(2)}rad)`; setText($('arrowd'), faint ? '? m' : `${Math.round(dist)} m`); w.classList.toggle('faint', !!faint);
      }
    }
    const L = G.lock && G.lock.alive ? G.lock : null, lk = $('lock');
    if (L) { const p = project(L.pos, L.lockY ?? (L.kind === 'spider' ? 3.2 : 2.4)); show(lk, !p.behind); lk.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) rotate(45deg)`; } else show(lk, false);
    const foe = currentFoe(), ag = $('aggro');
    if (foe && foe.aggro && G.ally && !P.dead) { const tgt = foe.targetWho === 'ally' ? G.ally.pos : P.pos; const p = project(tgt, 2.6); show(ag, !p.behind); ag.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,-100%)`; setText($('btarget'), T('hud.target', { t: T(foe.targetWho === 'ally' ? 'name.ally' : 'name.you') })); }
    else { show(ag, false); setText($('btarget'), ''); }
  }
  const dmgPool = [];
  function dmgNumber(pos, text, color = '#fff') { const el = document.createElement('div'); el.className = 'dmg'; el.style.color = color; el.textContent = text; document.body.appendChild(el); dmgPool.push({ el, p: pos.clone().setY(pos.y + 2.2), life: 0.9 }); }
  function updateDmg(dt) { for (let i = dmgPool.length - 1; i >= 0; i--) { const d = dmgPool[i]; d.life -= dt; d.p.y += dt * 1.2; const p = project(d.p); d.el.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,-50%)`; d.el.style.opacity = clamp(d.life * 2, 0, 1); if (d.life <= 0 || p.behind) { d.el.remove(); dmgPool.splice(i, 1); } } }

  // ------------------------------------------------------------------ input: keyboard / mouse / touch / gamepad, 120 ms buffer, hold-to-charge
  const keys = new Set(); let move = { x: 0, y: 0 }, padMove = { x: 0, y: 0 };
  const queue = (a, lesson = null) => { G.buf = { a, lesson, t: realNow() }; };
  const atk = { down: false, t0: 0, cancelled: false };
  const atkDown = () => { if (atk.down) return; atk.down = true; atk.t0 = realNow(); atk.cancelled = false; P.chargeReady = false; if (G.hero > 0) G.hero = 0; };
  const atkUp = () => { if (!atk.down) return; atk.down = false; const held = realNow() - atk.t0; P.charging = false; P.h.setGlow(0); if (atk.cancelled) return; queue(held >= chargeT() ? 'skill' : 'attack'); };
  const chargeT = () => CFG.chargeTime * (town.n('gloves') ? 0.85 : 1); // 拉繩人手套：握力好，蓄力快 15%
  const instant = (code) => { ensureAudio(); if (G.hero > 0) G.hero = 0; switch (code) {
    case 'skill': if (!town.interact()) queue('skill'); break; case 'dodge': queue('dodge'); break; case 'parry': queue('parry'); break;
    case 'switch': trySwitch(); break; case 'potion': usePotion(); break; case 'crystal': useCrystal(); break; case 'anti': useAntidote(); break; case 'lock': toggleLock(); break; case 'pause': togglePause(); break;
    case 'w1': case 'w2': case 'w3': if (P.state === 'idle' && !P.dead) setWeapon(+code[1] - 1); break; case 'wnext': if (P.state === 'idle' && !P.dead) setWeapon((P.weapon + 1) % 3); break; case 'view': toggleView(); break; } };
  addEventListener('keydown', (e) => {
    if (e.repeat) { if (['Space', 'Tab'].includes(e.code)) e.preventDefault(); return; }
    if (G.loadoutOpen || /^(INPUT|TEXTAREA)$/.test(e.target?.tagName || '') && e.target.type === 'text') return;
    if (sheet.open) { if (['KeyM', 'KeyP'].includes(e.code)) togglePause(false); else if (MENU_KEYS[e.code]) openMenu(MENU_KEYS[e.code]); return; }
    keys.add(e.code); ensureAudio();
    if (MENU_KEYS[e.code] || e.code === 'KeyM' || e.code === 'KeyP' || e.code === 'Escape') { if (G.playing && !G.ended) openMenu(MENU_KEYS[e.code] || null); return; }
    const slot = readSlot(e.code); if (slot !== null) { if (G.hero > 0) G.hero = 0; queue('skill', slot); return; }
    const map = { KeyE: 'skill', Space: 'dodge', KeyQ: 'switch', KeyF: 'crystal', KeyT: 'anti', Tab: 'lock', KeyV: 'view', KeyC: 'parry' };
    if (map[e.code]) instant(map[e.code]);
    if (['Space', 'Tab', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
    if (/Key[WASD]|Arrow/.test(e.code)) G.hero = 0;
  });
  addEventListener('keyup', (e) => { keys.delete(e.code); });
  const stickEl = $('stick'), knob = stickEl.firstElementChild; let moveId = null, lookId = null, origin = null; const last = {};
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    ensureAudio(); const touch = e.pointerType === 'touch';
    if (!touch && e.button === 2) { instant('parry'); return; }
    if (touch && e.clientX < innerWidth * 0.45 && moveId === null) { moveId = e.pointerId; origin = { x: e.clientX, y: e.clientY }; stickEl.style.display = 'block'; stickEl.style.left = `${e.clientX - 60}px`; stickEl.style.top = `${e.clientY - 60}px`; G.hero = 0; }
    else if (lookId === null) { lookId = e.pointerId; last.start = { x: e.clientX, y: e.clientY }; if (!touch && e.button === 0) atkDown(); }
    last[e.pointerId] = { x: e.clientX, y: e.clientY }; try { canvas.setPointerCapture(e.pointerId); } catch { }
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = last[e.pointerId]; if (!p) return;
    if (e.pointerId === moveId) { const dx = clamp(e.clientX - origin.x, -50, 50), dy = clamp(e.clientY - origin.y, -50, 50); move = { x: dx / 50, y: dy / 50 }; knob.style.transform = `translate(${dx}px,${dy}px)`; }
    else if (e.pointerId === lookId) { G.camYaw -= (e.clientX - p.x) * 0.005; if (G.view === 'fp') G.fpPitch = clamp(G.fpPitch - (e.clientY - p.y) * 0.003, -0.7, 0.85); else G.camPitch = clamp(G.camPitch + (e.clientY - p.y) * 0.003, -0.15, 1.05); if (last.start && Math.hypot(e.clientX - last.start.x, e.clientY - last.start.y) > 6) { atk.cancelled = true; G.hero = 0; } }
    last[e.pointerId] = { x: e.clientX, y: e.clientY };
  });
  const release = (e) => {
    if (e.pointerId === moveId) { moveId = null; move = { x: 0, y: 0 }; stickEl.style.display = 'none'; knob.style.transform = ''; }
    if (e.pointerId === lookId) { lookId = null; if (e.pointerType !== 'touch') atkUp(); }
    delete last[e.pointerId];
  };
  canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('wheel', (e) => { G.camDist = clamp(G.camDist + e.deltaY * 0.004, 4.5, 11); }, { passive: true });
  const bindPad = (id, code) => { const b = $(id); b.addEventListener('pointerdown', (e) => { e.preventDefault(); ensureAudio(); b.classList.add('on'); if (code === 'attack') atkDown(); else instant(code); });
    const upF = () => { b.classList.remove('on'); if (code === 'attack') atkUp(); }; b.addEventListener('pointerup', upF); b.addEventListener('pointercancel', upF); b.addEventListener('pointerleave', upF); };
  const TA = { KeyQ: 'switch', KeyF: 'crystal', Tab: 'lock', KeyT: 'anti', Space: 'dodge', guard: 'parry', KeyE: 'skill', strike: 'attack' };
  document.querySelectorAll('.touch-actions [data-key]').forEach(b => { b.id = b.id || 'ta-' + b.dataset.key; bindPad(b.id, TA[b.dataset.key]); });
  mountBar((id) => { if (G.playing && !G.ended && !P.dead) queue('skill', id); }, () => openMenu('skills')); // 與第一層同一條技能快捷欄
  let gpPrev = [];
  function pollGamepad(dt) {
    const pads = navigator.getGamepads ? [...navigator.getGamepads()] : []; const gp = pads.find(p => p && p.connected); gamepad = gp || null; padMove = { x: 0, y: 0 }; if (!gp) return;
    const dz = (v) => Math.abs(v) < 0.18 ? 0 : v, ax = gp.axes;
    padMove = { x: dz(ax[0] || 0), y: dz(ax[1] || 0) }; if (padMove.x || padMove.y) G.hero = 0;
    G.camYaw -= dz(ax[2] || 0) * 2.6 * dt; if (G.view === 'fp') G.fpPitch = clamp(G.fpPitch - dz(ax[3] || 0) * 1.6 * dt, -0.7, 0.85); else G.camPitch = clamp(G.camPitch + dz(ax[3] || 0) * 1.6 * dt, -0.15, 1.05);
    const b = (i) => !!gp.buttons[i]?.pressed, edge = (i) => b(i) && !gpPrev[i], rel = (i) => !b(i) && gpPrev[i];
    if (edge(2) || edge(7)) atkDown(); if ((rel(2) && !b(7)) || (rel(7) && !b(2))) atkUp();
    if (edge(3)) instant('skill'); if (edge(0)) instant('dodge'); if (edge(1)) instant('parry'); if (edge(4)) instant('switch'); if (edge(5)) instant('lock'); if (edge(6)) instant('crystal'); if (edge(12)) instant('wnext'); if (edge(13)) instant('anti'); if (edge(11)) instant('view'); if (edge(9)) instant('pause');
    gpPrev = gp.buttons.map(x => x.pressed);
  }

  // ------------------------------------------------------------------ overlays & buttons
  const on = (id, fn) => $(id).addEventListener('click', fn);
  on('b-pause', () => togglePause());
  on('b-mute', () => { ensureAudio(); prefs.muted = !prefs.muted; savePrefs(); applyPrefs(); refreshDom(); });
  on('b-lang', () => { settings.lang = settings.lang === 'zh' ? 'en' : 'zh'; saveSettings(); refreshDom(); });
  on('b-view', () => toggleView());
  function toggleView() { G.view = G.view === 'fp' ? 'tp' : 'fp'; FX.trailStart(); refreshDom(); toast(T(G.view === 'fp' ? 'p.viewFp' : 'p.viewTp'), 1.2); }
  on('b-again', () => location.reload());
  document.querySelectorAll('#modepick button').forEach(b => b.addEventListener('click', () => { G.mode = b.dataset.mode; document.querySelectorAll('#modepick button').forEach(x => x.classList.toggle('sel', x === b)); }));
  on('b-start', () => { ensureAudio(); $('intro').classList.remove('on'); newRun(); });
  on('b-continue', () => { ensureAudio(); $('intro').classList.remove('on'); if (loadedSave) applySave(loadedSave); });
  on('b-dark', () => chooseFaction('dark'));
  on('b-forest', () => chooseFaction('forest'));
  $('f-import').addEventListener('change', async (e) => { const f = e.target.files?.[0]; if (!f) return; try { const s = JSON.parse(await f.text()); if (!validSave(s)) throw new Error('schema'); await dbPut('saves', s, SAVE_KEY); togglePause(false); applySave(s); prompt(T('p.imported', { n: RANK[s.demo_f003?.stage || 1] || 1 })); } catch { prompt(T('p.importBad')); } e.target.value = ''; });
  on('b-revive', () => { $('death').classList.remove('on'); respawnAtGate(); });
  on('b-newgame', async () => { await dbDelete('saves', SAVE_KEY); location.reload(); });
  function refreshDom() { applyDom(settings.lang); skin.setLang(settings.lang); sharedText(); HUD.bossHp = undefined; town?.relang(); HUD.sw = undefined; updateBossBars(); $('b-mute').textContent = T(prefs.muted ? 'btn.soundOff' : 'btn.soundOn'); $('b-mute').dataset.off = !!prefs.muted; $('b-pause').dataset.t = T('btn.pause'); $('b-view').dataset.v = G.view; for (const id of ['b-pause', 'b-mute', 'b-view', 'b-lang']) $(id).title = id === 'b-view' ? T(G.view === 'fp' ? 'btn.toTp' : 'btn.toFp') : $(id).textContent; $('b-view').textContent = T(G.view === 'fp' ? 'btn.toTp' : 'btn.toFp'); renderWeaponHud(); renderObjective(); if (loadedSave && $('b-continue').style.display !== 'none') $('b-continue').textContent = T('intro.continue', { n: RANK[loadedSave.demo_f003?.stage || 1] || 1 }); }
  // ---- 系統選單：共用 docs/shared/aincrad-ui，頁面版型、分頁名稱、快捷鍵與選單音沿用第一層（floor-001/town-ui.js）
  const sheet = $('window');
  const TABS = { profile: ['角色', 'STATUS'], storage: ['裝備', 'EQUIPMENT'], skills: ['技能', 'SKILLS'], journal: ['日誌', 'JOURNAL'], map: ['地圖', 'MAP'], settings: ['設定', 'SYSTEM'] };
  const EXTRAS = { help: ['操作手冊', 'CONTROLS'], tools: ['觀測工具', 'OBSERVATORY'] };
  const HEAD_EN = { profile: 'Status', storage: 'Equipment', skills: 'Skills', journal: 'Journal', map: 'Map', settings: 'System', help: 'Controls', tools: 'Observatory' };
  const GEAR = { sword: ['新手單手直劍', 'STRAIGHT SWORD'], rapier: ['精鋼細劍', 'TEMPERED RAPIER'], curved: ['單手曲刀', 'CURVED SABRE'] };
  const MENU_KEYS = { KeyI: 'storage', KeyK: 'skills', KeyJ: 'journal' }; // 第一層：M 選單、I 裝備、K 技能、J 日誌
  const menu = createMenu(sheet, TABS, '03'); let menuPage = null, lastTab = 'profile', skillPick = 0; const stack = [];
  const skin = createUiSkin({ accent: '#f7a51c', lang: settings.lang, lean: false, onChange: () => { if (sheet.open) menuChime('select'); } }); // 預設白色，設定頁可換；技能頁有下拉選單，面板不側傾
  const esc = (v) => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ICON = { next: 'm9 5 7 7-7 7', check: 'M4 12l5 5L20 6', close: 'M6 6l12 12M18 6 6 18', tower: 'M3 20h18M5 16h14L16 6H8zM12 2v4M4 11h16M9 20v-4m6 4v-4' };
  const icon = (k) => ICON[k] ? `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${ICON[k]}"/></svg>` : symbol(k);
  const rowB = (action, name, sub = '', mark = 'next', selected = false) => `<button type="button" class="row" data-action="${action}" ${selected ? 'aria-current="true"' : ''}><span>${name}${sub ? `<small>${sub}</small>` : ''}</span>${icon(mark)}</button>`;
  const caption = (t) => `<div class="label">${t}</div>`;
  let menuBus = null;
  function menuChime(kind) { if (!ac || prefs.muted) return; if (!menuBus) { menuBus = ac.createGain(); menuBus.connect(ac.destination); } menuBus.gain.value = prefs.effects / 100; chime({ ctx: ac, muted: prefs.muted, effects: menuBus }, kind); }
  function applyPrefs() {
    if (master) master.gain.value = prefs.muted || G.paused ? 0 : 0.9; if (sfxBus) sfxBus.gain.value = 0.8 * prefs.effects / 100;
    if (ac && music[curTrack]) music[curTrack].g.gain.setTargetAtTime(0.32 * prefs.ambient / 100, ac.currentTime, 0.2);
    if (ambBus) ambBus.gain.setTargetAtTime(0.55 * prefs.ambient / 100, ac.currentTime, 0.2);
    $('mini').style.display = prefs.radar ? '' : 'none'; document.body.classList.toggle('still', !!prefs.quiet);
    grainEl.style.opacity = prefs.quiet ? 0 : TIERS[tierName].grain;
  }
  const silhouette = () => `<svg class="figure" viewBox="0 0 160 214" aria-hidden="true"><g fill="none" stroke="currentColor" opacity=".28"><circle cx="80" cy="106" r="70"/><circle cx="80" cy="106" r="61" stroke-dasharray="2 5"/><path d="M0 106h160M80 0v214M17 25l126 162M17 187 143 25"/></g>
    <g fill="currentColor"><path d="M68 23l4-9 9-3 10 6 1 10-4 12-8 4-9-6Z"/><path d="M68 42l12 6 12-6 12 9-9 31-3 13H68l-3-13-9-31Z"/><path d="M53 53l9 22-13 26-7 26-8 2-1-10 9-30ZM107 53l-9 22 13 26 7 26 8 2 1-10-9-30Z"/><path d="M68 99h24l7 35 3 56 7 11H91l-11-78-11 78H51l7-11 3-56Z"/></g>
    <g stroke="#ca8721" stroke-width="1.5" fill="white"><path d="M28 124h-14V98M96 64h42V46" fill="none"/><circle cx="34" cy="124" r="5"/><circle cx="94" cy="64" r="5"/></g></svg>`;
  function pageHtml(id) {
    const hp = `${Math.ceil(P.hp).toLocaleString('en-US')} / ${CFG.maxHp.toLocaleString('en-US')}`, wk = W().id;
    switch (id) {
      case 'profile': return `<div class="character"><button type="button" data-action="storage" aria-label="${bi('檢視隨身裝備', 'View your equipment')}" class="figure-slot">${silhouette()}</button><div>
          ${caption('LEVEL　' + CFG.level)}<strong>${esc(String(playerId))}</strong>
          <div class="meter"><b style="width:${(P.hp / CFG.maxHp * 100).toFixed(1)}%"></b></div>HP　${hp}
          <div class="meter st"><b style="width:${(P.st / CFG.staminaMax * 100).toFixed(0)}%"></b></div>${T('ks.dodge')}　${Math.round(P.st / CFG.staminaMax * 100)}%
          <p>${placeName()}　·　Col ${P.col}${G.faction ? '　·　' + esc(T(G.faction === 'dark' ? 'fac.dark' : 'fac.forest')) : ''}</p></div></div>
          ${rowB('storage', bi(GEAR[wk][0], T(W().nameKey)), bi('目前裝備', 'Equipped'))}${rowB('skills', bi('技能快捷欄', 'Skill slots'), `<span class="slots">${slotSummary()}</span>`, 'skills')}${rowB('journal', bi('攻略記錄', 'Quest log'), G.objSpec ? T(G.objSpec.stageKey) : '')}`;
      case 'storage': return caption(bi('隨身物品　/　3', 'WEAPONS　/　3')) + Object.entries(GEAR).map(([k, [name, en]], i) => rowB('equip-' + i, bi(name, T(WEAPONS[i].nameKey)), (wk === k ? bi('已裝備　', 'Equipped　') : '') + (town.enh(i) ? '+' + town.enh(i) + '　' : '') + bi(en + '　·　', '') + T(WEAPONS[i].skillKey), wk === k ? 'check' : 'next', wk === k)).join('')
          + caption(bi('結晶　/　CRYSTALS', 'CRYSTALS')) + `<p>${T('hud.heal')} ×${P.heals}　·　${T('hud.anti')} ×${P.antidotes}　·　${bi('回復藥水', 'Healing potion')} ×${P.potions}　·　Col ${P.col}</p>` + town.itemsHtml() + `<p>${bi('選擇武器即換裝，裝備會保留到下一次換裝。', 'Pick a weapon to equip it. It stays equipped until you change it.')}</p>`;
      case 'skills': return caption(bi('技能快捷欄　/　與第一層共用', 'SKILL SLOTS　/　shared with Floor 1')) + lessons.map(([en, zh, , ms, tempo, color], i) => `<button type="button" class="row" data-action="lesson-${i}" ${i === skillPick ? 'aria-current="true"' : ''} style="border-left-color:${color}"><span><b style="color:${color};text-shadow:0 0 1px #253241">◆</b> ${bi(zh, en)}<small>${bi(`${en}　·　${tempo}　·　`, '')}${(ms / 1000).toFixed(2)} s</small></span>${icon('next')}</button>`).join('')
          + `<div id="binding"></div><div id="slot-editor"></div><p id="assignment" role="status"></p>` + caption(bi('武器劍技　/　E', 'WEAPON SKILL　/　E')) + WEAPONS.map(w => `<p style="margin:4px 0"><b style="color:${w.css};text-shadow:0 0 1px #253241">◆</b> <b>${esc(T(w.skillKey))}</b>　${esc(T(w.nameKey))}</p>`).join('');
      case 'journal': { const o = G.objSpec, vars = o?.vars ? Object.fromEntries(Object.entries(o.vars).map(([k, v]) => [k, typeof v === 'string' && /^[a-z0-9]+\.[a-z0-9.]+$/i.test(v) ? T(v) : v])) : null;
        return `${caption(bi('第三層攻略　/　STAGE ', 'FLOOR 3　/　STAGE ') + (RANK[G.stage] || 1))}<h3>${o ? esc(T(o.stageKey)) : ''}</h3><p>${o ? T(o.key, vars) : ''}</p>${town.questHtml()}${caption(bi('攻略手冊　/　GUIDE', 'GUIDE'))}
          ${rowB('map', bi('地標記錄', 'Landmarks'), `${bi('指標鈴', 'Marker bells')} ${bells.filter(b => b.hung).length} / 3`, 'map')}${rowB('help', bi('操作手冊', 'Controls'), bi('移動、劍技、結晶與選單快捷鍵', 'Movement, sword skills, crystals and menu keys'), 'journal')}
          ${rowB('restart', T('pause.restart'), '', 'next')}${rowB('copy', T('pause.copy'), 'systems/save-schema.json v1.0', 'next')}${rowB('export', T('pause.export'), '.sao.json', 'next')}${rowB('import', T('pause.import'), '', 'next')}
          <p><small>${[...G.flags].map(f => `<code>${esc(f)}</code>`).join(' ') || ''}</small></p>`; }
      case 'map': return `<p style="text-align:center;margin:4px 0 8px"><img alt="" src="${$('mini').toDataURL()}" style="width:min(260px,64vw);border-radius:50%"></p>`
          + `<p>${placeName()}　·　${modeName()}　X ${P.pos.x.toFixed(1)}　Z ${P.pos.z.toFixed(1)}</p>` + town.stonesHtml() + caption(bi('地標　/　LANDMARKS', 'LANDMARKS'))
          + bells.map((b, i) => rowB('noop', `${bi('指標鈴', 'Marker bell')} ${i + 1}`, b.hung ? bi('已掛上', 'Hung') : zone === 'forest' ? Math.round(Math.hypot(P.pos.x - b.x, P.pos.z - b.z)) + ' m' : '', b.hung ? 'check' : 'seal')).join('')
          + rowB('noop', bi('女王蜘蛛巢穴', "Queen spider's nest"), town.data.nest.cleared ? bi('已攻略', 'Cleared') : town.data.nest.known ? bi('位置已標在小地圖上', 'Marked on the minimap') : bi('每天換地方，問斥候', 'It moves every day; ask the scout'), town.data.nest.cleared ? 'check' : town.data.nest.known ? 'next' : 'seal')
          + rowB('noop', bi('北部隘口', 'Northern pass'), town.data.treent ? bi('怠惰樹人已倒下', 'The Indolent Treent has fallen') : G.stage === 4 ? bi('野外 Boss 擋在窄口', 'A field boss blocks the gap') : bi('需先完成前兩段', 'Finish the first two stages'), town.data.treent ? 'check' : G.stage === 4 ? 'next' : 'seal')
          + rowB('noop', bi('枯根之廳', 'Hall of Withered Roots'), G.bossDefeated ? bi('已攻略', 'Cleared') : RANK[G.stage] >= 3 ? bi('守層 Boss', 'Floor boss') : bi('需先完成前面的關卡', 'Finish the earlier stages'), G.bossDefeated ? 'check' : RANK[G.stage] >= 3 ? 'tower' : 'seal', zone === 'hall');
      case 'settings': return skin.control() + settingsPanel(prefs) + rowB('lang', T('btn.lang') === 'EN' ? 'English' : '中文', 'LANGUAGE') + rowB('view', T(G.view === 'fp' ? 'btn.toTp' : 'btn.toFp'), 'V') + rowB('fps', bi('顯示 FPS', 'Show FPS'), `${prefs.fps ? bi('開', 'On') : bi('關', 'Off')}　·　${bi('在畫面左側顯示幀率，方便回報手機順不順', 'Frame rate on the left of the screen, for reporting how your phone runs')}`, prefs.fps ? 'check' : 'next')
          + rowB('roam', bi('自由漫遊', 'Free roam'), bi('不接任務，直接逛樹城、森林與隘口；不寫入進度', 'Skip the quests and look around the tree city, the forest and the pass; nothing is saved'), 'map') + `<a class="row" href="https://github.com/waterdolphinkiller/sao-100-floors/tree/main/floors/floor-003" target="_blank" rel="noopener"><span>${bi('第 3 層規格', 'Floor 3 spec')}<small>GitHub ↗</small></span></a>`;
      case 'tools': { const i = renderer.info; return `${caption(bi('RENDER　/　效能', 'RENDER'))}<p>${bi('畫質', 'Quality')} ${tierName}${lean && tierName === 'performance' ? ` ${stepNow + 1} / ${STEPS.length}` : ''}　·　${canvas.width}×${canvas.height}　·　FPS ${G.fpsShow || '—'}${beat.cap ? bi('（裝置鎖在 30）', ' (device capped at 30)') : ''}　·　Draw Calls ${G.calls || '—'}　·　${bi('三角面', 'Triangles')} ${(G.tris || 0).toLocaleString()}　·　${bi('幾何', 'Geometries')} ${i.memory.geometries}　·　${bi('貼圖', 'Textures')} ${i.memory.textures}</p>`
          + rowB('stage-2', bi('直接前往第二段', 'Jump to stage 2'), bi('兩名騎士', 'Two Knights'), 'next') + rowB('stage-4', bi('直接前往第三段', 'Jump to stage 3'), bi('山間隘口', 'The Mountain Pass'), 'next') + rowB('nest-test', bi('女王蜘蛛巢穴', "Queen spider's nest"), bi('測試用：直接進洞', 'For testing: go straight in'), 'next') + rowB('stage-3', bi('守層挑戰', 'Floor boss'), bi('直接前往枯根之廳', 'Go straight to the Hall of Withered Roots'), 'tower'); }
      case 'help': return [
        ['移動與視角', 'Moving and looking', 'WASD 移動，滑鼠拖曳轉動視角，滾輪縮放，V 切換第一／第三人稱。', 'WASD to move, drag to look, wheel to zoom, V to switch between first and third person.'],
        ['戰鬥', 'Combat', '左鍵連斬（長按蓄力放開＝劍技），E 發動目前武器的劍技（靠近人物或機關時改為互動），右鍵彈反，空白鍵翻滾，Q 與夥伴 Switch，Tab 鎖敵。', 'Left click for combos (hold and release for a sword skill), E for your weapon\'s sword skill (it interacts instead when you stand by a person or device), right click to parry, Space to dodge, Q to Switch with your partner, Tab to lock on.'],
        ['技能快捷欄', 'Skill slots', '預設 1、2、3 或點按圖示發動水平斬、斜斬、垂直斬。欄位與快捷鍵和第一層共用，在「技能」頁可登錄與改鍵。', 'Press 1, 2, 3 or tap an icon for Horizontal, Slant and Vertical. Slots and keys are shared with Floor 1; change them on the Skills page.'],
        ['互動', 'Interacting', '畫面下方出現提示條時按 E：交談、採集、升降籃、路石、寶箱都用同一個鍵。手機點提示條。', 'Press E when a prompt appears at the bottom: talking, gathering, the lift, waystones and chests all use the same key. On a phone, tap the prompt.'],
        ['結晶', 'Crystals', 'F 回復結晶，用完時改喝藥水；T 解毒結晶。在霧中喊出結晶名稱會被蜘蛛聽到。', 'F uses a healing crystal, or a potion once they run out; T uses an antidote. Spiders hear you when you call out a crystal in the mist.'],
        ['呼出選單', 'Menus', 'M 開啟選單。I 開啟裝備，K 管理技能，J 查看日誌，Esc 返回。', 'M opens the menu, I equipment, K skills, J the journal, Esc goes back.'],
        ['觸控操作', 'Touch', '左半邊拖動行走，推遠一點會跑；右半邊拖動轉視角。右下角的按鈕與第一層守層戰相同：連斬、劍技、彈反、翻滾、換手、鎖定、回復、解毒。圓圖示是三個技能。提示條出現時點它就能交談或採集。', 'Drag on the left half to walk (push further to run) and on the right half to look. The buttons match the Floor 1 boss fight: combo, sword skill, parry, dodge, Switch, lock-on, heal and antidote. The round icons are your three skills. When a prompt appears, tap it to talk or gather.'],
        ['找路', 'Finding your way', '畫面上的金色箭頭和小地圖的箭頭都指向目標，數字是距離；小地圖的 N 是北方，外圈藍線是霧散開還剩多久。霧裡揮劍可以把霧劈開，小徑兩旁有發光的菌類帶路。', 'The gold arrow on screen and on the minimap points to your goal, with the distance beside it. N marks north, and the blue rim shows how long the mist stays open. Swing your sword to part the mist; glowing fungi line the path.'],
        ['素材來源', 'Asset credits', '草木與森林地面貼圖：第 74 層（CC BY-SA 4.0）。泥地與岩壁：第 46 層（Poly Haven，CC0）。石材、木料、天空與兩把劍：第 1 層。人物與蜘蛛：全塔共用模型的減面版。', 'Foliage and forest-floor textures: Floor 74 (CC BY-SA 4.0). Mud and cliffs: Floor 46 (Poly Haven, CC0). Stone, wood, sky and two of the swords: Floor 1. People and spiders: reduced copies of the tower-wide shared models.'],
      ].sort((x, y) => (touchUi ? (y[1] === 'Touch') - (x[1] === 'Touch') || (y[1] === 'Finding your way') - (x[1] === 'Finding your way') : 0)).map(([h, he, t, te]) => `<h3>${bi(h, he)}</h3><p>${bi(t, te)}</p>`).join('');
    }
    return '';
  }
  const placeName = () => zone === 'hall' ? bi('枯根之廳', 'Hall of Withered Roots') : zone === 'nest' ? bi('女王蜘蛛巢穴', "Queen spider's nest") : zone === 'pass' ? (P.pos.z < -84 ? bi('代塞爾', 'Dessel') : bi('北部山脈隘口', 'Northern mountain pass')) : P.deck ? bi('旅人之樹・頂層平台', "Travelers' Tree, top deck") : P.pos.z < -15 ? bi('茲姆福特', 'Zumfut') : bi('迷霧森林', 'Forest of Wavering Mists');
  const modeName = () => (prefs.show ? bi('觀測模式', 'Observer mode') : bi('探索模式', 'Explorer mode'));
  function renderMenu(id, update = false) {
    if (!update && menuPage && menuPage !== id) { if (!TABS[id] || !TABS[menuPage]) stack.push(menuPage); else stack.length = 0; }
    menuPage = id; if (TABS[id]) lastTab = id;
    const [name, en] = id === 'npc' ? town.heading() : TABS[id] || EXTRAS[id];
    menu.render({ id, heading: HEAD_EN[id] ? bi([name, en], [HEAD_EN[id], '']) : [name, en], html: id === 'npc' ? town.npcHtml() : pageHtml(id), nav: !!TABS[id], hasBack: stack.length > 0, info: modeName(), animate: !update && !prefs.quiet });
    if (id === 'skills') bindEditor(sheet, () => skillPick, (title, sub, yes) => { yes(); menuChime('confirm'); toast(bi(title.replace('？', ''), 'Skill bar updated'), 1.4); }, () => { });
    sharedText();
  }
  // 共用模組的文字只有中文：英文模式時對照替換（只動共用模組畫的部分，不碰玩家自己取的名字）
  const SHARED_UI = '#window > nav, #window > .panel > header > button, .ac-settings, .slots, #binding, #slot-editor, #assignment, #skill-bar';
  function sharedText() { for (const el of document.querySelectorAll(SHARED_UI)) localize(el, settings.lang); }
  { const mo = new MutationObserver(() => { if (settings.lang === 'en') sharedText(); }); for (const el of [sheet.querySelector('#body-panel'), $('skill-bar')]) if (el) mo.observe(el, { childList: true, subtree: true }); }
  function openMenu(id = null) {
    if (!G.playing || G.ended) return;
    if (!sheet.open) { G.paused = true; applyPrefs(); stack.length = 0; menuPage = null; renderMenu(id || lastTab); sheet.showModal(); menuChime('open'); }
    else { renderMenu(id || lastTab); menuChime('select'); }
  }
  sheet.addEventListener('click', (e) => {
    const action = e.target.closest('[data-action]')?.dataset.action; if (!action) return;
    if (action === 'close') return togglePause(false);
    if (town.action(action)) return;
    if (action === 'nest-test') { togglePause(false); return testNest(); }
    if (action === 'home') return location.assign('https://waterdolphinkiller.github.io/sao-100-floors/');
    if (action === 'back') { menuChime('back'); const prev = stack.pop() || 'settings'; menuPage = null; return renderMenu(prev, true); }
    if (Object.hasOwn(TABS, action) || Object.hasOwn(EXTRAS, action)) { menuChime('select'); return renderMenu(action); }
    if (action.startsWith('equip-')) { setWeapon(+action.slice(6)); menuChime('confirm'); return renderMenu('storage', true); }
    if (action.startsWith('lesson-')) { skillPick = +action.slice(7); menuChime('note' + skillPick); return renderMenu('skills', true); }
    if (action.startsWith('stage-')) { togglePause(false); return beginStage(+action.slice(6)); }
    if (action === 'noop') return;
    if (action === 'restart') { togglePause(false); return restartStage(); }
    if (action === 'export') return exportSave(false); if (action === 'copy') return exportSave(true); if (action === 'import') return $('f-import').click();
    if (action === 'lang') { settings.lang = settings.lang === 'zh' ? 'en' : 'zh'; saveSettings(); refreshDom(); return renderMenu('settings', true); }
    if (action === 'view') { toggleView(); return renderMenu('settings', true); }
    if (action === 'roam') { location.href = './?skip=1&stage=5&travel=all'; return; }
    if (action === 'fps') { prefs.fps = !prefs.fps; savePrefs(); meter?.dispose(); meter = fpsMeter(prefs.fps); menuChime('select'); return renderMenu('settings', true); }
    const [type, k] = action.split('-');
    if (type === 'toggle') prefs[k] = !prefs[k];
    if (type === 'quality') { prefs.quality = k; settings.quality = prefQ[k]; saveSettings(); applyTier(k === 'auto' ? detectTier() : prefQ[k]); prompt(T('p.quality', { q: T('q.' + tierName) }), 1.2); }
    menuChime('select'); savePrefs(); applyPrefs(); syncSettings(sheet, prefs); refreshDom();
  });
  sheet.addEventListener('input', (e) => { const k = e.target.dataset.level; if (!k) return; prefs[k] = e.target.valueAsNumber; paintVolume(e.target); applyPrefs(); });
  sheet.addEventListener('change', (e) => { if (e.target.dataset.level) savePrefs(); });
  sheet.addEventListener('close', () => { if (G.paused) { G.paused = false; applyPrefs(); } menuPage = null; town.leaveTalk(); });
  function togglePause(force) {
    if (!G.playing || G.ended) return; const want = force ?? !G.paused;
    if (want && !sheet.open) openMenu(null);
    else if (!want) { G.paused = false; if (sheet.open) { menuChime('back'); sheet.close(); } applyPrefs(); }
  }

  // ------------------------------------------------------------------ save system (systems/save-schema.json v1.0 + IndexedDB + .sao.json)
  const SAVE_KEY = 'f003-slot1'; let dbp = null, loadedSave = null, saveOk = true;
  function db() { if (!dbp) dbp = new Promise((res, rej) => { try { const r = indexedDB.open('sao100floors', 1); r.onupgradeneeded = () => { const d = r.result; if (!d.objectStoreNames.contains('saves')) d.createObjectStore('saves'); if (!d.objectStoreNames.contains('memorial')) d.createObjectStore('memorial', { autoIncrement: true }); }; r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); } catch (e) { rej(e); } }); return dbp; }
  const tx = (store, mode, fn) => db().then(d => new Promise((res, rej) => { const t = d.transaction(store, mode), r = fn(t.objectStore(store)); t.oncomplete = () => res(r?.result); t.onerror = () => rej(t.error); }));
  const dbPut = (store, v, k) => tx(store, 'readwrite', s => k ? s.put(v, k) : s.add(v)).then(() => { saveOk = true; }).catch(() => { saveOk = false; });
  const dbGet = (store, k) => tx(store, 'readonly', s => s.get(k)).catch(() => null);
  const dbAll = (store) => tx(store, 'readonly', s => s.getAll()).catch(() => []);
  const dbDelete = (store, k) => tx(store, 'readwrite', s => s.delete(k)).catch(() => { });
  const validSave = (s) => !!(s && s.schema_version === '1.0' && s.player && s.progression && s.inventory && s.world_flags);
  function buildSave() {
    const cleared = G.bossDefeated, flags = Object.fromEntries([...G.flags].map(f => [f, true]));
    return { schema_version: '1.0', saved_at_iso: new Date().toISOString(),
      player: { handle: String(playerId), level: CFG.level, exp: cleared ? CFG.expYield : 0, hp: Math.ceil(P.hp), hp_max: CFG.maxHp, col: P.col, cursor_color: 'Green', guild_id: G.flags.has('flag_f003_guild_founded') ? town.data.guild || null : null, skill_slots: [{ skill_id: 'one_handed_sword', proficiency: 240 }, { skill_id: 'parry', proficiency: Math.min(1000, 60 + G.parries * 10) }] },
      progression: { current_floor: 3, unlocked_floors: cleared ? [1, 2, 3, 4] : [1, 2, 3], cleared_bosses: cleared ? [1, 2, 3] : [1, 2], last_attack_bonuses: [] },
      inventory: { equipped: { main_hand: ['starter_one_handed_sword', 'tempered_steel_rapier', 'one_handed_curved_sabre'][P.weapon], off_hand: null, coat_armor: 'slate_gambeson', boots: 'leather_boots', accessory: null }, items: town.saveItems(), crystals: { healing: P.heals, antidote: P.antidotes, teleport: 0, corridor: 0 } },
      world_flags: flags,
      demo_f003: { stage: G.stage, bells_hung: bells.filter(b => b.hung).length, bell_type: G.bellType, faction: G.faction, mode: G.mode, ironman_dead: false, cleared, weapon: P.weapon, town: town.save() } };
  }
  function autosave(quiet = false) { if (autostart) return; dbPut('saves', buildSave(), SAVE_KEY).then(() => { if (!quiet || !saveOk) toast(T(saveOk ? 'p.saved' : 'p.saveFail'), saveOk ? 1.2 : 2.4); }); }
  function exportSave(copy) {
    const text = JSON.stringify(buildSave(), null, 2);
    if (copy) { navigator.clipboard?.writeText(text).then(() => prompt(T('p.copied')), () => prompt(T('p.copyFail'))); return; }
    try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = `floor003-${String(playerId).toLowerCase()}.sao.json`; document.body.appendChild(a); a.click(); a.remove(); } catch { prompt(T('p.copyFail')); }
  }
  function applySave(s) {
    const d = s.demo_f003 || {}; G.bellType = d.bell_type || 'bronze'; G.mode = d.mode || 'explorer'; G.faction = d.faction || null;
    G.flags = new Set(Object.keys(s.world_flags || {}).filter(k => s.world_flags[k])); fixFlags();
    P.col = s.player?.col ?? CFG.col; P.heals = s.inventory?.crystals?.healing ?? CFG.healCrystals; P.antidotes = s.inventory?.crystals?.antidote ?? CFG.antidotes; P.potions = s.inventory?.items?.find(i => i.item_id === 'healing_potion')?.qty ?? 0;
    G.bossDefeated = !!d.cleared; dropAllies(); town.load(d.town || null); if (Number.isInteger(d.weapon)) setWeapon(clamp(d.weapon, 0, 2), true);
    const st = RANK[d.stage] ? d.stage : 1; if (!d.town) town.assume(st);
    beginStage(st, false, { load: true });
    if (st === 1) { bells.slice(0, d.bells_hung || 0).forEach(b => hangBell(b, true)); G.lastBell = Math.max(0, Math.min(2, (d.bells_hung || 1) - 1)); updateBellObjective(); town.syncProps(); }
    if (st === 2 && G.faction) chooseFaction(G.faction, true);
    snapshotCheckpoint();
  }

  // ------------------------------------------------------------------ combat core
  const hitstop = (t) => { G.hitstop = Math.max(G.hitstop, t); };
  const inSafeZone = () => (zone === 'forest' && P.pos.z < CFG.safeZ) || (zone === 'pass' && P.pos.z < -84);
  // 附近有敵人時 E 是劍技，沒有時才是互動
  const inCombat = () => enemies.some(e => e.alive && !e.dormant && (e.big || e.kind === 'knight' ? e.pos.distanceTo(P.pos) < 34 : e.state !== 'wander' && e.pos.distanceTo(P.pos) < 16));
  function hurt(amount) {
    if (G.ended || P.dead) return;
    P.hp = Math.max(0, P.hp - amount); G.dmgTaken += amount; G.hurtFlash = 0.8; G.shake = Math.min(0.5, G.shake + amount / CFG.maxHp * 2.2);
    P.h.U.uFlash.value = 0.35; sfx.hurt(); dmgNumber(P.pos, `-${Math.round(amount)}`, '#ff7a6a'); rumble(0.4 + amount / CFG.maxHp, 0.3, 90);
    if (P.hp <= 0) die();
  }
  const heal = (amount) => { P.hp = Math.min(CFG.maxHp, P.hp + amount); };
  const stir = () => { // 揮劍劈開霧：霧還沒回流就再揮，只延長時間，不會先關上再打開
    if (zone !== 'forest') return; if (G.now - G.stirredAt > CFG.regroupDelay + CFG.regroupDur) G.openedAt = G.now; G.stirredAt = G.now; G.stirAt.set(P.pos.x, P.pos.z);
    if (G.now - G.burstAt > 0.9) { G.burstAt = G.now; FW.burst.fire(P.pos.x, P.pos.z, P.yaw); } };
  const addAggro = (e, who, amt) => { if (e && e.aggro) e.aggro[who] += amt; };
  function currentFoe() { if (boss && boss.alive && boss.state !== 'rise') return boss; return zone === 'forest' && G.foeKnight && G.foeKnight.alive ? G.foeKnight : null; }
  function damageEnemy(e, base, isSkill, who = 'player') {
    let dmg = base * (0.9 + Math.random() * 0.2) * (who === 'player' && P.bonus > 0 ? CFG.switchBonus : 1);
    if (e.big && e.weak > 0) dmg *= 1.6;
    e.hp -= dmg; if (who === 'player') e.flash = 0.12; addAggro(e, who, dmg); e.onDamage?.(dmg, isSkill);
    if (who === 'player' && !(e.pois > 0) && town.venom(P.weapon) && Math.random() < 0.16) { e.pois = 5; e.poisT = 0.8; prompt(T('p.venom'), 1); }
    if (who === 'player') { sfx.hit(); dmgNumber(e.pos.clone().setY(e.big ? (e.hitY || 5) + 0.8 : 0.4), `${Math.round(dmg)}`, isSkill ? '#ffd76a' : e.weak > 0 ? '#ffb27a' : '#ffffff'); }
    if (e.kind === 'spider') { e.state = 'chase'; e.stagger = Math.max(e.stagger || 0, 0.25); }
    if (e.hp <= 0) killEnemy(e);
    if (e.big) updateBossBars();
  }
  function killEnemy(e) {
    if (!e.alive) return; e.alive = false; sfx.shatter();
    const body = e.T ? e.T.body : e.model ? e.model.body : e.h.body, tint = { boss: [1.3, 0.6, 0.45], queen: [1.1, 0.75, 0.3], treent: [0.12, 0.2, 0.08] }[e.kind]; // 疊加混色：白天的隘口底色亮，色值要低很多
    try { FX.shatterDissolve(ART.bakePose(body), tint ? new THREE.Color(...tint) : new THREE.Color(0.7, 1.3, 1.7), e.big ? 2.2 : 1.3); } catch { }
    FX.burstShards(e.pos.clone().setY(e.big ? (e.hitY || 5) : 1.2), undefined, e.big ? 160 : 36, e.big ? 4 : 1.2);
    scene.remove(e.g); e.dispose?.(); if (e.h) releaseModel(e.h); if (G.lock === e) G.lock = null;
    hitstop(e.big ? CFG.hitstop.kill : 0.03);
    if (e.kind === 'knight') onKnightDefeated();
    if (e.kind === 'boss') onBossDefeated(); if (e.kind === 'queen') onQueenDefeated(); if (e.kind === 'treent') onTreentDefeated();
  }
  function nearestEnemy(range) { let best = null, bd = range; for (const e of enemies) if (e.alive && (e.state !== 'rise' || (e.dormant && e.kind === 'treent'))) { const d = e.pos.distanceTo(P.pos) - e.r; if (d < bd) { bd = d; best = e; } } return best; }
  function playerAttack(isSkill) {
    const reach = W().range * (isSkill ? 1.08 : 0.86), arc = isSkill ? 2.4 : 1.9; let hits = 0;
    const tgt = G.lock && G.lock.alive ? G.lock : nearestEnemy(7); if (tgt) P.yaw = Math.atan2(tgt.pos.x - P.pos.x, tgt.pos.z - P.pos.z);
    for (const e of enemies) {
      if (!e.alive || (e.state === 'rise' && !(e.dormant && e.kind === 'treent')) || P.hit.has(e)) continue; // 打瞌睡的怠惰樹人可以先手，砍了就醒
      const dx = e.pos.x - P.pos.x, dz = e.pos.z - P.pos.z, d = Math.hypot(dx, dz) - e.r;
      if (d <= reach && Math.abs(angDiff(Math.atan2(dx, dz), P.yaw)) <= arc / 2) {
        P.hit.add(e); hits++;
        const hp = e.pos.clone().lerp(P.pos, 0.45).setY(e.big ? 2.4 : 1.2);
        damageEnemy(e, (isSkill ? W().skill : comboD(P.combo)) * town.enhK(P.weapon), isSkill);
        FX.flash(hp, isSkill ? W().pal[0] : new THREE.Color(2.6, 2.8, 3), isSkill ? 2.4 : 1.4);
        if (e.kind === 'knight') FX.burstSparks(hp, 26);
      }
    }
    if (boss) for (const n of boss.nets) if (!P.hit.has(n) && Math.hypot(P.pos.x - n.x, P.pos.z - n.z) < 3.2) { P.hit.add(n); if (--n.hp <= 0) prompt(T('p.netCut'), 1.2); }
    if (zone === 'nest') for (const w of ZN.nest.sticky) if (!w.cut && Math.hypot(P.pos.x - NEST.x - w.x, P.pos.z - w.z) < w.r + 1.4) cutWeb(w);
    if (hits) { hitstop(isSkill ? CFG.hitstop.skill : P.combo === 2 ? CFG.hitstop.combo : 0.02); if (isSkill) { G.shake = Math.max(G.shake, 0.3); rumble(0.5, 0.4, 90); } }
    stir();
  }
  function parrySuccess(owner) {
    G.parries++; sfx.clang(); hitstop(CFG.hitstop.parry); rumble(0.9, 0.7, 120); G.shake = Math.max(G.shake, 0.25);
    const tip = swordTipWorld(new THREE.Vector3());
    const dir = owner ? new THREE.Vector3(P.pos.x - owner.pos.x, 0.4, P.pos.z - owner.pos.z).normalize() : null;
    FX.burstSparks(tip, 220, dir); FX.flash(tip, new THREE.Color(3.2, 2.6, 1.4), 2.6); prompt(T('p.parry'), 0.9);
    P.parryT = 0; P.stateT = Math.min(P.stateT, 0.08);
    if (owner?.kind === 'spider') { owner.stagger = 1.2; owner.state = 'chase'; }
    if (owner?.kind === 'knight') { owner.act = null; owner.stagger = 1.4; }
    if (owner?.big) { owner.weak = Math.max(owner.weak, 1.8); prompt(T(owner.kind === 'queen' ? 'p.queenWeak' : 'p.weak'), 1.4); }
  }
  function toggleLock() {
    if (G.lock) { G.lock = null; prompt(T('p.lockOff'), 0.8); return; }
    const fwd = G.camYaw + Math.PI; let best = null, bs = 1e9;
    for (const e of enemies) { if (!e.alive || e.state === 'rise') continue; const d = e.pos.distanceTo(P.pos); if (d > 34) continue; const s = d + Math.abs(angDiff(Math.atan2(e.pos.x - P.pos.x, e.pos.z - P.pos.z), fwd)) * 12; if (s < bs) { bs = s; best = e; } }
    if (best) { G.lock = best; prompt(T('p.lockOn', { n: T(best.nameKey) }), 0.9); }
  }

  // ------------------------------------------------------------------ telegraphs（地面危區投影＋紅光前搖）
  // 圖形用 S43 共用預警（一個一次繪製，填色推到邊線就是命中），範圍直接取自 inTel：半徑、角度、長寬都已含角色體型的緩衝，看到的就是會打到的
  const tels = [], warns = [];
  function warnOn(area) { const calm = !!prefs.quiet; let q = warns.find(w => w.calm === calm && !w.w.area); if (!q) { q = { calm, w: createGroundWarn({ THREE, scene, calm }) }; warns.push(q); } q.w.show(area); return q.w; }
  function telegraph({ shape = 'circle', x, z, r = 3, yaw = 0, arc = Math.PI * 2 / 3, len = 7, width = 2, dur = 1, pct = 0.15, onHit = null, color = 0xff4030, owner = null, after = null, parryable = false, harmless = false }) {
    const warn = warnOn(shape === 'line' ? { x: x - Math.sin(yaw) * 0.4, z: z - Math.cos(yaw) * 0.4, facing: yaw, length: len + 0.8, width: width + 0.7, color } : { x, z, radius: r + 0.35, facing: yaw, halfAngle: shape === 'fan' ? arc / 2 + 0.1 : Math.PI, color });
    tels.push({ shape, x, z, r, yaw, arc, len, width, dur, t: 0, pct, warn, onHit, owner, after, parryable, harmless });
  }
  function inTel(Tl, px, pz) {
    const dx = px - Tl.x, dz = pz - Tl.z;
    if (Tl.shape === 'circle') return Math.hypot(dx, dz) <= Tl.r + 0.35;
    if (Tl.shape === 'fan') { if (Math.hypot(dx, dz) > Tl.r + 0.35) return false; return Math.abs(angDiff(Math.atan2(dx, dz), Tl.yaw)) <= Tl.arc / 2 + 0.1; }
    const fx = Math.sin(Tl.yaw), fz = Math.cos(Tl.yaw), along = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx);
    return along >= -0.4 && along <= Tl.len + 0.4 && side <= Tl.width / 2 + 0.35;
  }
  function updateTels(dt) {
    for (let i = tels.length - 1; i >= 0; i--) {
      const Tl = tels[i]; Tl.t += dt; const k = clamp(Tl.t / Tl.dur, 0, 1);
      Tl.warn.progress(k);
      if (Tl.t >= Tl.dur) {
        if (!Tl.harmless && !P.dead && inTel(Tl, P.pos.x, P.pos.z)) {
          if (P.iframe > 0) dmgNumber(P.pos, 'MISS', '#9fe6ff');
          else if (Tl.parryable && P.parryT > 0) parrySuccess(Tl.owner);
          else if (inSafeZone() && Tl.owner?.kind === 'spider') { FX.hexShield(P.pos); sfx.hex(); prompt(T('p.safe'), 1.6); }
          else { hurt(Tl.pct * CFG.maxHp); Tl.onHit?.(); }
        }
        Tl.after?.(); Tl.warn.land(); tels.splice(i, 1);
      }
    }
  }
  // 有預警的地方先把草壓低，讓紅圈看得清楚；結束後草再慢慢站起來
  FL.uFlat.value.slice(0, 3).forEach((v, i) => { const b = FW.bells[i]; v.set(b.x, b.z, 2.75, 1); });
  const flats = Array.from({ length: FL.FLAT - 3 }, () => ({ T: null, k: 0 }));
  function updateFlats(dt) {
    for (const f of flats) if (f.T && !tels.includes(f.T)) f.T = null;
    for (const Tl of tels) if (!flats.some(f => f.T === Tl)) { const f = flats.find(q => !q.T && q.k < 0.05) || flats.find(q => !q.T); if (f) { f.T = Tl; f.k = 0; } }
    flats.forEach((f, i) => { const v = FL.uFlat.value[i + 3]; if (f.T) { const q = f.T.shape === 'circle' || f.T.shape === 'fan' ? 0 : f.T.len / 2; f.k = Math.min(1, f.k + dt * 7); v.set(f.T.x + Math.sin(f.T.yaw) * q, f.T.z + Math.cos(f.T.yaw) * q, (q || f.T.r) + 0.3, f.k); } else if (f.k > 0) { f.k = Math.max(0, f.k - dt * 0.8); v.w = f.k; } });
  }
  const clearTels = () => { for (const q of warns) q.w.hide(); tels.length = 0; };

  // ------------------------------------------------------------------ enemies
  // 共用蜘蛛模型晚一步載好時，把場上的程序蜘蛛換成 GLB（同一個外層群組，位置與狀態不變）
  function upgradeSpiders() {
    for (const e of enemies) if (e.kind === 'spider' && e.alive !== false && !e.model.glb) { const m = ART.makeSpiderModel(); if (!m.glb) return;
      e.g.clear(); for (const c of [...m.g.children]) e.g.add(c); m.g = e.g; e.model = m; e.U = m.U; }
  }
  const cutWeb = (w) => { if (!ZN.nest.cutWeb(w.i)) return; BFX.dirt(NEST.x + w.x, w.z, 6, 2, 1.6); if (G.torch) { sfx.torch(); FX.burstSparks(new THREE.Vector3(NEST.x + w.x, 0.4, w.z), 40); } else noise(0.2, 2600, 900, 0.2); };
  // 精靈模型晚一步就緒時，把還沒開打的對決中的程序騎士換成 GLB
  function upgradeDuel() {
    const D = G.duel; if (!D || D.triggered) return;
    for (const k of ['dark', 'forest']) { if (D[k].glbRig) continue; const h = takeModel(k); if (!h) continue; h.g.position.copy(D[k].g.position); h.g.rotation.copy(D[k].g.rotation); h.g.visible = D[k].g.visible; scene.remove(D[k].g); scene.add(h.g); D[k] = h; }
  }
  function makeSpider(x, z) {
    const m = ART.makeSpiderModel(); m.g.position.set(x, 0, z); scene.add(m.g);
    const e = { id: `spider-${nextId++}`, kind: 'spider', nameKey: 'name.spider', g: m.g, model: m, U: m.U, pos: m.g.position, hp: CFG.spider.hp, maxHp: CFG.spider.hp, r: 1.6, state: 'wander', cd: 1 + Math.random(), lured: 0, target: new THREE.Vector3(x, 0, z), phase: Math.random() * 6, flash: 0, alive: true, stagger: 0 };
    enemies.push(e); return e;
  }
  // 兩名精靈騎士與解放隊隊員優先用共用 GLB（自動綁骨，池化重用），沒載到時回退程序模型
  const fighterPool = { forest: [], squad: [] };
  const takeModel = (kind) => (kind === 'dark' ? ART.takeElfKnight() : fighterPool[kind]?.pop()) || null;
  const releaseModel = (h) => { if (!h) return; if (h.person) { h.g.removeFromParent(); h.g.visible = true; if (!fighterPool[h.person].includes(h)) fighterPool[h.person].push(h); } else ART.releaseElfKnight(h); };
  const knightModel = (kind) => { const h = takeModel(kind) || ART.makeHumanoid(kind === 'dark' ? 'darkKnight' : 'forestKnight'); h.g.visible = true; scene.add(h.g); return h; };
  const dropModel = (h) => { if (!h) return; scene.remove(h.g); releaseModel(h); };
  preloadPeople(['knight']).then(() => Promise.all(['forest', 'squad'].map(id => createFighter(id).then(h => { if (h) fighterPool[id].push(h); }).catch(() => { })))).then(upgradeDuel);
  function makeBoss() {
    if (boss) { scene.remove(boss.g); const i = enemies.indexOf(boss); if (i >= 0) enemies.splice(i, 1); }
    const Tm = ART.makeTreant(); Tm.g.position.set(HALL.x, -0.9, HALL.z - 6); scene.add(Tm.g);
    const total = CFG.boss.barHp * CFG.boss.bars;
    boss = { id: 'boss-nerius', kind: 'boss', big: true, bars: CFG.boss.bars, barHp: CFG.boss.barHp, lockY: 11.5, hitY: 5.2, eyeY: 5, nameKey: 'name.boss', T: Tm, U: Tm.U, g: Tm.g, pos: Tm.g.position, hp: total, maxHp: total, r: CFG.boss.radius, state: 'rise', t: 0, cd: 2.2, act: null, actT: 0, weak: 0, flash: 0, alive: true, phase: 1,
      mistActive: 0, mistPos: new THREE.Vector3(), nets: [], introT: 2.4, aggro: { player: 0, ally: 0 }, targetWho: 'player', lastMist: -99, dormant: true, stride: 0, walking: false };
    enemies.push(boss); $('boss-hp-ghost').style.width = '100%';
    poseNerius(boss, 10, G.now); BFX.clear();
  }
  // 登場：枯樹等到有人走進 15 公尺才拔根（boss.md §1）
  function wakeBoss() {
    const B = boss; B.dormant = false; B.introT = 2.4; G.bossStartT = G.time; showBossHud();
    sfx.roar(); noise(1.6, 180, 700, 0.35); G.shake = 0.6; rumble(0.8, 0.5, 500); BFX.dirt(B.pos.x, B.pos.z, 40, 7, 3); FX.crack(B.pos, 6); promptT = Math.min(promptT, 0.01); banner(T('b.wake'), T('b.wakeSub'), 2.6);
  }
  const showBossHud = () => { $('boss').hidden = false; HUD.bossBars = boss.bars; HUD.bossHp = HUD.bossPh = undefined; updateBossBars(); };
  function updateBossBars() {
    if (!boss || (HUD.bossHp === boss.hp && HUD.bossPh === boss.phase)) return; HUD.bossHp = boss.hp; HUD.bossPh = boss.phase;
    const size = boss.barHp, left = boss.hp <= 0 ? 0 : Math.ceil(boss.hp / size), cur = boss.hp <= 0 ? 0 : ((boss.hp - 1) % size) + 1, pct = `${(boss.hp <= 0 ? 0 : cur / size * 100).toFixed(1)}%`;
    const F = $('boss-hp-fill'), Gh = $('boss-hp-ghost'); document.querySelector('.boss-name-zh').textContent = tr('zh', boss.nameKey); document.querySelector('.boss-name-en').textContent = tr('en', boss.nameKey);
    if (left !== HUD.bossBars) { Gh.style.transition = 'none'; Gh.style.width = '100%'; void Gh.offsetWidth; Gh.style.transition = ''; HUD.bossBars = left; }
    F.style.width = pct; Gh.style.width = pct; const hot = boss.phase >= 2; F.classList.toggle('p2', hot);
    const tag = $('boss-phase-tag'); tag.textContent = T({ boss: 'ph.', queen: 'phq.', treent: 'pht.' }[boss.kind] + Math.min(3, boss.phase || 1)); tag.classList.toggle('p2', hot);
    $('boss-pips').querySelectorAll('.bar-seg').forEach((seg, i) => { seg.hidden = i >= boss.bars; seg.classList.toggle('lit', i < left && !hot); seg.classList.toggle('ruby', i < left && hot); });
    $('boss-bars-label').textContent = `BARS ×${left}`; $('boss-hp-text').textContent = `${Math.ceil(boss.hp).toLocaleString('en-US')} / ${boss.maxHp.toLocaleString('en-US')}`;
  }
  // 巢穴女王與怠惰樹人（foes.js）共用的遊戲介面
  const foeCtx = { G, P, T, FX, BFX, sfx, noise, tone, telegraph, prompt: (...a) => prompt(...a), banner: (...a) => banner(...a), rumble, scene, zone: () => zone, makeSpider: (x, z) => makeSpider(x, z), rim: (U, k) => rimSet(U, k), aggroTick: (e, dt) => aggroTick(e, dt), updateBars: () => updateBossBars(),
    wake(B, title, sub) { B.dormant = false; boss = B; G.fightT0 = G.time; showBossHud(); sfx.roar(); G.shake = 0.5; rumble(0.8, 0.5, 400); promptT = Math.min(promptT, 0.01); banner(T(title), T(sub), 2.6); } };

  // ------------------------------------------------------------------ stages
  function placePlayer(x, z, yaw) { P.pos.set(x, 0, z); P.yaw = yaw; G.camYaw = yaw + Math.PI; P.h.g.position.copy(P.pos); P.lastStep.copy(P.pos); }
  // 每一區各自保管自己的敵人；離開時收起來，回來時照原樣放回
  const stash = { forest: [], hall: [], nest: [], pass: [] };
  const dropFoe = (e) => { scene.remove(e.g); e.dispose?.(); if (e.h) releaseModel(e.h); };
  function clearEnemies(all = false) {
    for (const e of enemies) if (e.alive) dropFoe(e); enemies.length = 0; clearTels(); G.lock = null; if (boss) { for (const n of boss.nets) BFX.dropNet(n.mesh); BFX.clear(); boss = null; } HW.poisonLight.intensity = 0;
    if (all) for (const l of Object.values(stash)) for (const e of l.splice(0)) dropFoe(e);
  }
  function setWorld(id) {
    zone = id; forest.visible = id === 'forest'; hall.visible = id === 'hall'; nestG.visible = id === 'nest'; passG.visible = id === 'pass';
    const L = lightBase = LIGHT[id], O = ORIGIN[id], R = id === 'hall' ? HW : ZN[id], bm = R?.beam; hemi.color.setHex(L.sky); hemi.groundColor.setHex(L.ground); sun.color.setHex(L.sunCol);
    sunDir.copy(bm ? bm.dir : ART.SUN_DIR).normalize(); LOOK.fogSun.value.set(sunDir.x, sunDir.y, sunDir.z, L.beam); LOOK.uSunK.value.set(L.leak ? L.leak[0] : 0, L.leak ? 1 / L.leak[1] : 1, L.leak ? L.leak[2] : 1, id === 'forest' ? 1 : 0); LOOK.uSunPool.value.set(O.x + (bm ? bm.pool[0] : 0), O.z + (bm ? bm.pool[1] : 0), 0, bm ? bm.pool[2] : 0); LOOK.uFieldK.value = 1;
    useField(id === 'forest' ? FIELD.forest : R?.field, { ox: O.x, oz: O.z, cool: id === 'nest' ? 0x8ff0de : 0x8fe6ff }); shadowAt.x = 1e9;
    if (id === 'hall' || id === 'nest') G.expo = 0.42; // 進入陰暗處：曝光 0.8 秒平滑拉升（§4 Auto-Exposure）
    if (id !== 'forest') ART.uWind.value.set(0, id === 'pass' ? 1.7 : 0); torchL.visible = id === 'nest' && G.torch; HUD.zone = undefined;
  }
  function enterZone(id) {
    if (id === zone) return; ensureZone(id); if (boss?.reset && boss.alive && !boss.dormant) boss.reset(); clearTels(); G.lock = null; $('boss').hidden = true; if (id !== 'nest') G.torch = false;
    for (const e of enemies.splice(0)) { if (!e.alive || e.brood) { if (e.alive) dropFoe(e); continue; } e.g.visible = false; stash[zone].push(e); } boss = null; P.ride = P.deck = null; P.webbed = 0; FX.setStatus(null);
    setWorld(id); for (const e of stash[id].splice(0)) { e.g.visible = true; enemies.push(e); if (e.big) boss = e; }
    if (id === 'forest' && G.playing && enemies.filter(e => e.kind === 'spider').length < 3) spawnForestSpiders(); // 離開一陣子，森林裡的蜘蛛會補回來
    if (G.duel && !G.duel.triggered) G.duel.dark.g.visible = G.duel.forest.g.visible = id === 'forest';
    for (const A of [G.elf, G.mate]) if (A) A.h.g.visible = false; G.ally = id === 'nest' ? G.mate : G.elf; if (G.ally) G.ally.away = true;
    G.vis = LIGHT[id].fog ? CFG.vis[id] : CFG.vis.edge;
  }
  function pickWeather() { if (weather) return weather; let r = Math.random(); for (const [s, p] of WEATHER) { if ((r -= p) <= 0) return s; } return WEATHER[0][0]; }
  function snapshotCheckpoint() { G.checkpoint = { hp: P.hp, potions: P.potions, heals: P.heals, antidotes: P.antidotes, col: P.col, flags: [...G.flags], bellType: G.bellType, town: town.save() }; }
  let stripTimer;
  function showHud(on) { // 第一層 hud.onStart：顯示 HUD、觸控鍵，8.5 秒後淡出按鍵提示
    $('hud-layer').classList.toggle('visible', on); document.querySelector('.touch-actions').hidden = !on;
    const strip = document.querySelector('.controls-strip'); strip.classList.remove('faded'); clearTimeout(stripTimer); if (on) stripTimer = setTimeout(() => strip.classList.add('faded'), 8500);
  }
  // ---- 守層戰前裝備卡（第一層 boss.html 同款）：選武器與攻略規則後才推開枯根之門
  let loadoutPick = 0;
  function showLoadout() {
    if (G.loadoutOpen || G.fading) return; G.loadoutOpen = true; G.paused = true; applyPrefs(); loadoutPick = P.weapon; syncLoadout(); $('loadout').classList.remove('hidden'); menuChime('open');
  }
  function syncLoadout() {
    document.querySelectorAll('#lo-weapons .weapon-btn').forEach(b => b.classList.toggle('selected', +b.dataset.weapon === loadoutPick));
    document.querySelectorAll('#lo-modes .mode-btn').forEach(b => b.classList.toggle('selected', b.dataset.mode === G.mode));
    $('lo-ally').textContent = G.faction ? T('lo.ally', { who: bi(T(G.faction === 'dark' ? 'fac.dark' : 'fac.forest'), G.faction === 'dark' ? 'Dark elf' : 'Forest elf') }) : T('lo.allyNone');
  }
  document.querySelectorAll('#lo-weapons .weapon-btn').forEach(b => b.addEventListener('click', () => { loadoutPick = +b.dataset.weapon; menuChime('note' + loadoutPick); syncLoadout(); }));
  document.querySelectorAll('#lo-modes .mode-btn').forEach(b => b.addEventListener('click', () => { G.mode = b.dataset.mode; menuChime('select'); syncLoadout(); }));
  const closeLoadout = () => { $('loadout').classList.add('hidden'); G.loadoutOpen = false; G.paused = false; applyPrefs(); keys.clear(); };
  on('lo-back', (e) => { e?.preventDefault?.(); menuChime('back'); closeLoadout(); });
  on('lo-start', () => { menuChime('confirm'); closeLoadout(); setWeapon(loadoutPick); FX.aura('teleport', P.pos.clone()); sfx.stomp(); fade(() => beginStage(3)); });
  function newRun() { G.time = 0; G.dmgTaken = 0; G.flags.clear(); town.reset(); beginStage(1, true); }
  const spawnForestSpiders = () => { for (let i = 0; i < 5; i++) { const z = 60 + i * 55 + rnd() * 20; makeSpider(pathX(z) + (rnd() < 0.5 ? -1 : 1) * (14 + rnd() * 16), z); } };
  // hero：開場英雄構圖；here：原地接續下一段（不傳送）；load：讀檔後由呼叫端補狀態
  function beginStage(n, hero = false, { here = false, load = false } = {}) {
    showHud(true);
    if (n === 3) G.bossStartT = G.time;
    G.stage = n; G.playing = true; G.ended = false; G.returnTo = 0; P.state = 'idle'; P.stun = 0; P.poison = 0; P.webbed = 0; P.dead = false; P.ride = P.deck = null; P.h.g.visible = true;
    if (!here) { clearEnemies(true); FX.clear(); } $('boss').hidden = true;
    if (n !== 3 && !here) { G.weather = pickWeather(); FW.setWeather(G.weather); G.visMul = G.weather === 'heavy_mist_surge' ? 0.75 : 1; }
    if (n >= 2) { bells.forEach(b => hangBell(b, true)); town.assume(n); }
    if (n === 1) {
      setWorld('forest'); dropAllies();
      if (hero) { placePlayer(0, -62, Math.PI); G.camYaw = 0; G.hero = 4.5; banner(T('floor.title'), T('floor.sub'), 4); setTimeout(() => { if (G.stage === 1) banner(T('s1.main'), T('s1.sub')); }, 4300); }
      else { placePlayer(0, -60, 0); banner(T('s1.main'), T('s1.sub')); }
      bells.forEach(b => { b.hung = false; b.hold = 0; b.bell.visible = false; }); spawnForestSpiders(); updateBellObjective(); G.mood = 'dawn';
      if (touchUi && !prefs.menuTip) setTimeout(() => { if (G.stage !== 1 || !G.playing || G.paused) return; prefs.menuTip = true; savePrefs(); prompt(T('p.menuTip'), 4.5); }, 10500); // 第一次用手機玩：告訴玩家任務、地圖、操作在哪
    }
    if (n === 2) {
      if (here) { for (const e of enemies.slice()) if (e.kind === 'spider' && e.pos.distanceTo(CLEARING) < 70) { dropFoe(e); enemies.splice(enemies.indexOf(e), 1); } }
      else { setWorld('forest'); spawnForestSpiders(); for (const e of enemies.slice()) if (e.pos.z > 240) { dropFoe(e); enemies.splice(enemies.indexOf(e), 1); } placePlayer(pathX(285), 285, 0); }
      banner(T('s2.main'), T('s2.sub')); G.mood = 'dusk'; dropAllies();
      G.duel = { dark: knightModel('dark'), forest: knightModel('forest'), t: 0, triggered: false };
      G.duel.dark.g.position.set(CLEARING.x - 1.6, 0, CLEARING.z); G.duel.forest.g.position.set(CLEARING.x + 1.6, 0, CLEARING.z);
      G.duel.dark.g.rotation.y = Math.PI / 2; G.duel.forest.g.rotation.y = -Math.PI / 2;
      spirit.visible = false; spiritLight.intensity = 0; G.foeKnight = null;
    }
    if (n === 4) {
      ensureZone('pass'); setWorld('pass'); ensureElf(); const Z = ZN.pass, at = town.data.treent ? { x: 0, z: -90 } : Z.start; placePlayer(PASS.x + at.x, at.z, Math.PI); G.vis = CFG.vis.pass; Z.setGate(town.data.treent, true);
      if (!town.data.treent) { boss = createTreent(foeCtx, Z, PASS); scene.add(boss.g); enemies.push(boss); }
      banner(T('s4.main'), T('s4.sub'), 3.2); G.mood = '';
    }
    if (n === 3) {
      setWorld('hall'); placePlayer(HALL.x, HALL.z + 18, Math.PI); makeBoss(); ensureElf();
      G.ally.pos.set(HALL.x + 3, 0, HALL.z + 17); G.ally.h.g.visible = true; G.ally.away = false;
      banner(T('s3.main'), T('s3.sub'), 3.2); G.mood = 'dusk'; prompt(T('p.dormant'), 4);
    }
    if (n === 5) { if (!here) { setWorld('forest'); spawnForestSpiders(); placePlayer(GATE.x, GATE.z + 7, 0); } ensureElf(); G.mood = 'dawn'; spirit.visible = true; }
    refreshObjective(); playTrack(zoneTrack()); if (!load) { snapshotCheckpoint(); autosave(); }
  }
  const dropAllies = () => { if (G.duel) { for (const k of ['dark', 'forest']) if (G.duel[k] && G.duel[k] !== G.elf?.h) dropModel(G.duel[k]); G.duel = null; } if (G.elf) dropModel(G.elf.h); if (G.mate) dropModel(G.mate.h); G.elf = G.mate = G.ally = null; };
  const ensureElf = () => { if (!G.elf) { const kind = G.faction || 'dark'; G.elf = makeAlly(kind, knightModel(kind)); } G.ally = G.elf; G.ally.away = true; G.ally.h.g.visible = false; };
  // 主線目標：依關卡與所在區域重新計算
  function refreshObjective() {
    const D = town.data, at = (id) => town.stone(id);
    if (zone === 'nest') { const Z = ZN.nest; return D.nest.cleared ? setObjective('obj.nest.stage', 'obj.nest.out', null, new THREE.Vector3(NEST.x + (D.nest.chest ? Z.exit.x : Z.chest.x), 0, D.nest.chest ? Z.exit.z : Z.chest.z)) : setObjective('obj.nest.stage', 'obj.nest.queen'); }
    if (G.stage === 1) return updateBellObjective();
    if (G.stage === 2) {
      if (!G.faction || (G.duel && !G.duel.triggered)) return setObjective('obj.s2.stage', 'obj.s2.find', null, zone === 'forest' ? CLEARING : null);
      if (G.foeKnight?.alive) return setObjective('obj.s2.stage', 'obj.s2.fight', { ally: G.faction === 'dark' ? 'name.dark' : 'name.forest', foe: G.faction === 'dark' ? 'name.forest' : 'name.dark' });
      return setObjective('obj.s2.stage', 'obj.s2.portal', null, zone === 'forest' ? spirit.position.clone().add(new THREE.Vector3(0, 0, -3.2)) : null);
    }
    if (G.stage === 4) {
      if (zone !== 'pass') return setObjective('obj.s4.stage', 'obj.s4.back', { where: D.treent ? 'where.dessel' : 'where.4' }, zone === 'forest' ? at('town') : null);
      if (!D.treent) return setObjective('obj.s4.stage', 'obj.s4.pass', null, new THREE.Vector3(PASS.x + ZN.pass.boss.x, 0, ZN.pass.boss.z));
      return P.pos.z > -84 ? setObjective('obj.s4.stage', 'obj.s4.dessel', null, new THREE.Vector3(PASS.x, 0, -96)) : setObjective('obj.s4.stage', 'obj.s4.door', null, new THREE.Vector3(PASS.x, 0, -167));
    }
    if (G.stage === 3) return setObjective('obj.s3.stage', 'obj.s3');
    if (G.stage === 5) return setObjective('obj.s5.stage', 'obj.s5');
  }
  const lastTree = () => { const i = G.lastBell, b = bells[i], dir = i % 2 ? -1 : 1; return { x: b.x - dir * 1.5, z: b.z + 0.5 }; };
  function updateBellObjective() {
    const n = bells.filter(b => b.hung).length, next = bells.find(b => !b.hung), step = town.step('mist-bells'), here = zone === 'forest', ready = town.st('mist-bells') === 'active' && step !== 'accept'; for (const b of bells) b.ring.visible = ready && !b.hung;
    if (step === 'return' || town.st('mist-bells') === 'done') return setObjective('obj.s2.stage', 'obj.s2.find', null, here ? CLEARING : null); // 掛完鈴、撿起背包後，下一段馬上接上
    if (!ready) return setObjective('obj.s1.stage', 'obj.s1.owen', null, here ? new THREE.Vector3(10.2, 0, -59.2) : null);
    if (n >= 3) { const t = lastTree(); return setObjective('obj.s1.stage', 'obj.s1.pack', null, here ? new THREE.Vector3(t.x, 0, t.z) : null); }
    setObjective('obj.s1.stage', 'obj.s1', { n, route: G.bellType === 'bronze' ? 'obj.s1.bronze' : 'obj.s1.muffled' }, next && here ? new THREE.Vector3(next.x, 0, next.z) : null, G.bellType === 'muffled');
  }
  function hangBell(b, silent = false) { b.hung = true; b.bell.visible = true; b.ring.visible = false; b.hold = 0; if (!silent) b.swing = 0.4; }
  function restartStage() {
    const c = G.checkpoint; if (c) { Object.assign(P, { hp: Math.max(c.hp, CFG.maxHp * 0.6), potions: c.potions, heals: c.heals, antidotes: c.antidotes, col: c.col }); G.flags = new Set(c.flags); G.bellType = c.bellType; town.load(c.town); }
    $('end').classList.remove('on'); $('death').classList.remove('on');
    const keepFaction = G.stage === 2 && G.faction; beginStage(G.stage); if (keepFaction) chooseFaction(G.faction, true);
  }
  // death: polygon shatter → Explorer (respawn at gate, −10% Col) or Ironman (sealed save + memorial)
  function die() {
    P.dead = true; G.deaths++; clearTels(); P.state = 'dead'; FX.setStatus(null); G.lock = null;
    try { FX.shatterDissolve(ART.bakePose(P.h.body), new THREE.Color(0.7, 1.3, 1.7), 1.5); } catch { }
    FX.burstShards(P.pos.clone().setY(1), undefined, 50, 1); P.h.g.visible = false; sfx.shatter(); rumble(1, 0.8, 500);
    setTimeout(async () => {
      G.ended = true;
      if (G.mode === 'ironman') {
        if (!autostart) await dbPut('memorial', { handle: String(playerId), floor: 3, stage: G.stage, at: new Date().toISOString() });
        const s = buildSave(); s.demo_f003.ironman_dead = true; if (!autostart) await dbPut('saves', s, SAVE_KEY);
        const names = (await dbAll('memorial')).slice(-8).reverse().map(m => `<li>${String(m.handle).replace(/[<>&"']/g, '')}<small>　F00${m.floor}・${(m.at || '').slice(0, 10)}</small></li>`).join('');
        $('dtitle').textContent = T('death.ironTitle'); $('dbody').innerHTML = `${T('death.ironman')}<h2>${T('death.memorial')}</h2><ul class="memorial">${names}</ul>`;
        $('b-revive').style.display = 'none'; $('b-newgame').style.display = '';
      } else {
        const loss = Math.floor(P.col * 0.1); P.col -= loss;
        $('dtitle').textContent = T('death.title'); $('dbody').innerHTML = T('death.explorer', { col: loss });
        $('b-revive').style.display = ''; $('b-newgame').style.display = 'none';
      }
      $('death').classList.add('on'); showHud(false);
    }, 1500);
  }
  function respawnAtGate() {
    const st = G.stage, from = zone; G.ended = false; P.dead = false; P.state = 'idle'; P.hp = CFG.maxHp; P.poison = 0; P.stun = 0; P.webbed = 0; P.ride = P.deck = null; P.h.g.visible = true; clearTels(); FX.clear(); showHud(true);
    if (st === 3) clearEnemies(); // 守層 Boss 重新來過
    if (st === 2 && G.foeKnight && G.foeKnight.alive) { G.foeKnight.hp = CFG.knight.hp; G.foeKnight.pos.set(CLEARING.x + 1.6, 0, CLEARING.z); G.foeKnight.act = null; G.foeKnight.aggro = { player: 0, ally: 0 }; }
    if (zone === 'forest') $('boss').hidden = true; else enterZone('forest'); placePlayer(GATE.x, GATE.z + 7, 0); FX.aura('teleport', P.pos.clone()); sfx.teleport();
    if ((st === 2 && from === 'forest') || st === 3 || st === 4) { G.returnTo = st; setObjective({ 2: 'obj.s2.stage', 3: 'obj.s3.stage', 4: 'obj.s4.stage' }[st], 'obj.return', { where: st === 4 && town.data.treent ? 'where.dessel' : 'where.' + st }, GATE); } else refreshObjective();
    playTrack('town'); autosave();
  }
  function teleportBack() {
    const st = G.returnTo; G.returnTo = 0; FX.aura('teleport', P.pos.clone()); sfx.teleport(); prompt(T('p.teleport'), 1);
    fade(() => {
      if (st >= 3) { beginStage(st); return; }
      placePlayer(CLEARING.x + 2, CLEARING.z - 20, 0); if (G.ally) G.ally.away = true; refreshObjective();
    });
  }
  // 旗標照任務規格寫：消音鈴那條路兩個旗標都成立；黑暗精靈營地只對選黑暗精靈的人開放
  function bellFlags() { if (!bells.every(b => b.hung)) return; G.flags.add('flag_f003_mist_bells_hung'); if (G.bellType === 'muffled') G.flags.add('flag_f003_mist_bells_muffled'); }
  function fixFlags() { const F = G.flags; if (F.has('flag_f003_mist_bells_muffled')) F.add('flag_f003_mist_bells_hung'); if (F.has('flag_f003_elfwar_side_forest')) F.delete('flag_f003_dark_camp_access'); } // 舊存檔漏寫或多寫的旗標
  // stage 2: duel, side choice, ally
  function makeAlly(kind, h) { return { kind, h, pos: h.g.position, away: false, atkT: 0, swing: 0, switchCd: 4, throwCd: 6, antidotes: 2, heals: 2, dashT: 0, ghostT: 0, ghostN: 0, speed: 0 }; }
  function chooseFaction(kind, silent = false) {
    $('choose').classList.remove('on'); G.paused = false; G.faction = kind; G.flags.add(kind === 'dark' ? 'flag_f003_elfwar_side_dark' : 'flag_f003_elfwar_side_forest');
    if (!G.duel) { G.duel = { dark: knightModel('dark'), forest: knightModel('forest'), t: 0, triggered: true }; G.duel.dark.g.position.set(CLEARING.x - 1.6, 0, CLEARING.z); G.duel.forest.g.position.set(CLEARING.x + 1.6, 0, CLEARING.z); }
    const foeKind = kind === 'dark' ? 'forest' : 'dark', foeH = G.duel[foeKind];
    G.elf = G.ally = makeAlly(kind, G.duel[kind]);
    const foe = { id: `knight-${foeKind}`, kind: 'knight', nameKey: foeKind === 'dark' ? 'name.dark' : 'name.forest', h: foeH, U: foeH.U, g: foeH.g, pos: foeH.g.position, hp: CFG.knight.hp, maxHp: CFG.knight.hp, r: 0.7, cd: 1.2, act: null, actT: 0, flash: 0, alive: true, stagger: 0, aggro: { player: 0, ally: 0 }, targetWho: 'player' };
    enemies.push(foe); G.foeKnight = foe; G.duel = null;
    town.keyTo('side'); if (!silent) banner(T(kind === 'dark' ? 'b.chosenDark' : 'b.chosenForest'), T('b.chosenSub'), 2.6);
    refreshObjective(); snapshotCheckpoint(); autosave();
  }
  function onKnightDefeated() {
    if (G.faction === 'dark') G.flags.add('flag_f003_kizmel_survived'); town.keyTo('fight');
    banner(T('b.win'), T(G.faction === 'dark' ? 'b.winDark' : 'b.winForest'), 3.2);
    spirit.visible = true; spiritLight.intensity = 40; G.foeKnight = null; refreshObjective(); autosave();
  }
  function onQueenDefeated() {
    $('boss').hidden = true; clearTels(); sfx.victory(); rumble(1, 1, 500); boss = null; for (const e of enemies) if (e.alive && e.brood) setTimeout(() => killEnemy(e), 200 + Math.random() * 500);
    const D = town.data; D.nest.cleared = true; D.mud = 'nest'; town.add('fang'); town.add('proof'); P.col += 200; town.advance('guild-charter', 'queen'); showChest(); refreshObjective(); banner(T('b.queenWin'), T('b.queenWinSub'), 4); autosave(true); town.mirror();
  }
  function onTreentDefeated() {
    $('boss').hidden = true; clearTels(); sfx.victory(); rumble(1, 1, 500); boss = null; const D = town.data; D.treent = D.passOpen = true; D.mud = 'rock'; town.add('wood'); P.col += 350; ZN.pass.setGate(true); tone(52, 2.6, 'sine', 0.3); noise(2.4, 160, 60, 0.4, 'lowpass');
    banner(T('b.treentWin'), T('b.treentWinSub'), 4); refreshObjective(); snapshotCheckpoint(); autosave(true); town.mirror();
  }
  // ---- 女王蜘蛛巢穴：正門或裂縫進入；同一輪可以重複進出
  let chestGlow = null;
  function showChest() { const Z = ZN.nest; if (Z.chestShown) return; Z.chestShown = true; Z.putChest(); Z.obstacles.push({ x: Z.chest.x, z: Z.chest.z, r: 0.8, h: 1 }); }
  function enterNest(via, choice) {
    if (town.n('torch') > 0) { town.add('torch', -1); G.torch = true; sfx.torch(); } enterZone('nest'); const Z = ZN.nest, s = via === 'crack' ? Z.crackStart : Z.start; placePlayer(NEST.x + s.x, s.z, s.yaw); G.camPitch = 0.2; torchL.visible = G.torch;
    for (const e of enemies.slice()) if (e.kind === 'spider') { dropFoe(e); enemies.splice(enemies.indexOf(e), 1); }
    if (!town.data.nest.cleared) { for (const [x, z] of via === 'crack' ? Z.spawnB : Z.spawnA) { const e = makeSpider(NEST.x + x, z); e.hp = e.maxHp = 340; e.home = [x, z]; } if (!boss) { boss = createQueen(foeCtx, Z, NEST); scene.add(boss.g); enemies.push(boss); } } else showChest();
    if (choice === 'share' && !town.data.nest.cleared) { if (!G.mate) { const h = takeModel('squad'); if (h) { h.g.visible = false; scene.add(h.g); G.mate = makeAlly('squad', h); } } G.ally = G.mate; if (G.ally) G.ally.away = true; }
    banner(T('nest.main'), T(G.torch ? 'nest.torch' : 'nest.sub'), 3.2); refreshObjective(); autosave(true);
  }
  function leaveNest(via) { const m = town.mouth || town.ensureMouth(); enterZone('forest'); const p = via === 'crack' ? m.out(16.5, 4.4) : m.out(0, 6.5); placePlayer(p.x, p.z, m.yaw); refreshObjective(); autosave(true); }
  function testNest() { (async () => { if (town.st('guild-charter') === 'unknown') { await town.quick('guild-charter', ['charter']); } town.data.nest.known = true; town.data.nest.choice ||= 'share'; await town.advance('guild-charter', 'nest'); town.ensureMouth(); fade(() => enterNest('mouth', town.data.nest.choice)); })(); }
  function openChest() { const D = town.data; if (D.nest.chest) return; D.nest.chest = true; const got = []; if (P.heals < town.cap()) { P.heals++; got.push(T('hud.heal')); } P.antidotes < town.cap() && (P.antidotes++, got.push(T('hud.anti'))); town.add('rope'); got.push(T('item.rope')); P.col += 150; sfx.crystal(); FX.aura('heal', new THREE.Vector3(NEST.x + ZN.nest.chest.x, 0, ZN.nest.chest.z)); prompt(T('p.chest', { l: got.join('、') }), 3.4); refreshObjective(); autosave(true); }
  function onBossDefeated() {
    $('boss').hidden = true; G.ended = true; G.bossDefeated = true; town.add('wood'); clearTels(); sfx.victory(); G.mood = ''; rumble(1, 1, 700);
    banner(T('b.clear'), T('b.clearSub'), 4);
    bellFlags(); G.flags.add('flag_f003_boss_cleared');
    const mm = Math.floor(G.time / 60), ss = Math.floor(G.time % 60), dmgPct = G.dmgTaken / CFG.maxHp;
    const title = G.potionsUsed + G.crystalsUsed === 0 && dmgPct < 0.6 ? 'title.dancer' : G.parries >= 5 ? 'title.parry' : G.bellType === 'muffled' ? 'title.quiet' : G.switches >= 4 ? 'title.switch' : 'title.survivor';
    $('endtitle').textContent = T('end.title');
    const fightT = G.time - (G.bossStartT ?? 0), rank = fightT < 150 && G.parries >= 2 && dmgPct < 0.6 ? 'S' : fightT < 240 ? 'A' : 'B';
    $('vic-rank').textContent = rank; $('vic-time').textContent = `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`; $('vic-parries').textContent = G.parries; $('vic-switches').textContent = G.switches; $('end-title-name').textContent = T(title);
    $('endbody').innerHTML = T('end.body', { t: T('end.time', { m: mm, s: String(ss).padStart(2, '0') }), d: Math.round(G.dmgTaken), p: Math.round(dmgPct * 100), pot: G.potionsUsed, cry: G.crystalsUsed, sw: G.switches, par: G.parries,
      fac: T(G.faction === 'forest' ? 'fac.forest' : 'fac.dark'), bell: T('bell.' + G.bellType), exp: CFG.expYield.toLocaleString(), title: T(title), flags: [...G.flags].map(f => `<code>${f}</code>`).join('、') });
    autosave(); town.mirror(true); setTimeout(() => { $('end').classList.add('on'); showHud(false); }, 2600);
  }
  // 攻略後留在第 3 層，把還沒做完的支線走完
  function stayOnFloor() { $('end').classList.remove('on'); G.ended = false; fade(() => { P.hp = CFG.maxHp; boss = null; beginStage(5); banner(T('s5.main'), T('s5.sub'), 3); }); }
  on('b-stay', stayOnFloor);

  // ------------------------------------------------------------------ items & switch
  const alertSpidersByVoice = () => { if (zone === 'forest' || zone === 'nest') for (const e of enemies) if (e.alive && e.kind === 'spider' && e.pos.distanceTo(P.pos) < 30) { e.lured = 6; e.state = 'chase'; } };
  const healAggro = () => { for (const e of enemies) addAggro(e, 'player', 120); };
  function usePotion() { if (P.dead || !G.playing) return; if (P.potions > 0 && P.hp < CFG.maxHp && P.regen <= 0) { P.potions--; G.potionsUsed++; P.regen = 3; sfx.crystal(); FX.aura('heal', P.h.g); prompt(T('p.potion')); healAggro(); } else prompt(T('p.noItem'), 0.8); }
  function useAntidote() { if (P.dead || !G.playing) return; if (P.antidotes > 0 && P.poison > 0) { P.antidotes--; G.crystalsUsed++; P.poison = 0; sfx.crystal(); FX.aura('anti', P.h.g); prompt(T('p.anti')); dmgNumber(P.pos, 'CURE', '#c9a6ff'); alertSpidersByVoice(); } else prompt(T(P.antidotes > 0 ? 'p.notPoisoned' : 'p.noItem'), 0.8); }
  function useCrystal() { if (P.dead || !G.playing) return; if (P.poison > 0 && P.antidotes > 0) return useAntidote(); if (P.heals <= 0 && P.potions > 0) return usePotion(); if (P.heals > 0 && P.hp < CFG.maxHp) { P.heals--; G.crystalsUsed++; heal(CFG.maxHp * CFG.healCrystalPct); sfx.crystal(); FX.aura('heal', P.h.g); prompt(T('p.heal')); dmgNumber(P.pos, `+${Math.round(CFG.maxHp * CFG.healCrystalPct)}`, '#9BD67A'); alertSpidersByVoice(); healAggro(); } else prompt(T('p.noItem'), 0.8); }
  function trySwitch() { if (!G.ally) return prompt(T('p.noAlly'), 0.9); if (P.switchCd > 0) return prompt(T('p.switchCd', { s: Math.ceil(P.switchCd) }), 0.9); if (!doSwitch('player')) prompt(T('p.noFoe'), 0.9); }
  function doSwitch(src) {
    const foe = currentFoe(), A = G.ally; if (!A || !foe) return false;
    if (!A.h.g.visible) return false; foe.aggro.ally = Math.max(foe.aggro.player, foe.aggro.ally) + 600; foe.targetWho = 'ally';
    P.bonus = 1.6; P.switchCd = CFG.switchCd; A.switchCd = 10; G.switches++; sfx.switch(); rumble(0.3, 0.3, 80);
    banner(T('b.switch'), T('b.switchSub'), 1.4); if (src === 'ally') prompt(T('p.allySwitch'), 1.2);
    A.dashT = 0.3; A.ghostT = 0; A.ghostN = 0; FX.speedLines(A.pos.clone(), new THREE.Vector3(foe.pos.x - A.pos.x, 0, foe.pos.z - A.pos.z).normalize());
    return true;
  }

  // ------------------------------------------------------------------ AI
  const rimSet = (U, k) => { if (U) U.uRim.value.setRGB(1.4 * k, 0.12 * k, 0.06 * k); };
  function updateSpider(e, dt) {
    e.cd -= dt; e.lured = Math.max(0, e.lured - dt); e.stagger = Math.max(0, e.stagger - dt);
    const R = zone === 'nest' ? ZN.nest.region : null, d = e.pos.distanceTo(P.pos), sense = R ? (G.torch ? 9 : 13) : CFG.spider.sense * (G.vis > 40 ? 1.6 : 1), tel = CFG.spider.biteTel * (G.torch ? 1.2 : 1);
    if (e.state === 'wander' && (d < sense || e.lured > 0) && !P.dead) { e.state = 'chase'; sfx.hiss(); }
    let tx = e.target.x, tz = e.target.z, speed = 1.3;
    if (e.state === 'wander') { if (Math.hypot(e.pos.x - tx, e.pos.z - tz) < 1.5) { if (R) e.target.set(NEST.x + (e.home?.[0] ?? 0) + (Math.random() - 0.5) * 9, 0, (e.home?.[1] ?? 0) + (Math.random() - 0.5) * 9); else e.target.set(e.pos.x + (Math.random() - 0.5) * 30, 0, clamp(e.pos.z + (Math.random() - 0.5) * 30, 30, 380)); } }
    else if (e.state === 'chase') {
      tx = P.pos.x; tz = P.pos.z; speed = CFG.spider.speed * (G.torch ? 0.88 : 1);
      if (d < 2.6 && e.cd <= 0 && !P.dead && e.stagger <= 0) { e.state = 'bite'; e.actT = tel; const yaw = Math.atan2(P.pos.x - e.pos.x, P.pos.z - e.pos.z); e.g.rotation.y = yaw;
        telegraph({ shape: 'fan', x: e.pos.x, z: e.pos.z, r: 3.0, yaw, arc: 1.4, dur: tel, pct: CFG.spider.bitePct, owner: e, parryable: true }); }
      if ((d > 45 && e.lured <= 0) || P.dead) e.state = 'wander';
    }
    if (e.state === 'bite') { e.actT -= dt; speed = 0; rimSet(e.U, 0.6 + 0.4 * Math.sin(G.now * 30)); if (e.actT <= 0) { e.state = 'chase'; e.cd = 1.4 + Math.random(); } } else rimSet(e.U, 0);
    if (e.stagger > 0) speed = 0;
    const dx = tx - e.pos.x, dz = tz - e.pos.z, len = Math.hypot(dx, dz);
    if (len > 0.1 && speed > 0 && (e.state !== 'chase' || d > 2.0)) { e.pos.x += dx / len * speed * dt; e.pos.z += dz / len * speed * dt; e.g.rotation.y = Math.atan2(dx, dz); }
    if (R) { const q = R.collide(e.pos.x - NEST.x, e.pos.z, 1.1); e.pos.x = q[0] + NEST.x; e.pos.z = q[1]; for (const o of enemies) if (o !== e && o.kind === 'spider' && o.alive) { const a = e.pos.x - o.pos.x, b = e.pos.z - o.pos.z, l = Math.hypot(a, b); if (l < 2.2 && l > 1e-3) { e.pos.x += a / l * (2.2 - l) * 0.5; e.pos.z += b / l * (2.2 - l) * 0.5; } } }
    else { e.pos.z = Math.max(e.pos.z, CFG.safeZ + 2); // 安全圈：怪物無法進入茲姆福特
      const keep = (c, r) => { const a = e.pos.x - c.x, b = e.pos.z - c.z, l = Math.hypot(a, b); if (l < r && l > 1e-3) { e.pos.x = c.x + a / l * r; e.pos.z = c.z + b / l * r; if (e.state === 'chase' && e.lured <= 0) e.state = 'wander'; } };
      if (G.stage === 2) keep(CLEARING, 30); if (town.squadHere) keep(town.mouth.front, 26); } // 騎士交戰的空地、解放隊守著的洞口，蜘蛛不敢靠近
    e.phase += dt * (speed > 2 ? 14 : 6); e.model.animate(e.phase, speed);
    e.U.uFlash.value = e.flash > 0 ? 0.5 : 0;
    e.g.visible = d < Math.max(45, G.vis * 2.4 + 15);
  }
  function aggroTick(e, dt) {
    if (!e.aggro) return; e.aggroT = (e.aggroT || 0) - dt; if (e.aggroT > 0) return; e.aggroT = 0.25;
    const dP = e.pos.distanceTo(P.pos), dA = G.ally ? e.pos.distanceTo(G.ally.pos) : 99;
    e.aggro.player = e.aggro.player * 0.985 + (P.dead ? 0 : 8 * clamp(1 - dP / 18, 0, 1)); e.aggro.ally = e.aggro.ally * 0.985 + (G.ally ? 8 * clamp(1 - dA / 18, 0, 1) : 0);
    e.targetWho = G.ally && (e.aggro.ally > e.aggro.player || P.dead) ? 'ally' : 'player';
  }
  function updateKnightFoe(e, dt) {
    aggroTick(e, dt); e.stagger = Math.max(0, e.stagger - dt);
    const tp = e.targetWho === 'ally' && G.ally ? G.ally.pos : P.pos;
    const dx = tp.x - e.pos.x, dz = tp.z - e.pos.z, d = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz);
    e.cd -= dt; let speed = 0;
    if (e.stagger > 0) { ART.animateHumanoid(e.h, 0, G.now, 0.5, 3); rimSet(e.U, 0); }
    else if (e.act) {
      e.actT -= dt; const k = 1 - e.actT / e.act.dur;
      if (e.act.kind === 'lunge' && e.actT < 0.15 && !e.act.moved) { e.act.moved = true; e.pos.x += Math.sin(e.act.yaw) * 5; e.pos.z += Math.cos(e.act.yaw) * 5; }
      ART.animateHumanoid(e.h, 0, G.now, clamp(k, 0, 1), e.act.kind === 'lunge' ? 1 : 2);
      rimSet(e.U, e.actT > 0 ? 0.6 + 0.4 * Math.sin(G.now * 30) : 0);
      if (e.actT <= -0.35) { e.act = null; e.cd = 1.1 + Math.random() * 0.8; }
    } else {
      rimSet(e.U, 0); e.g.rotation.y = yaw;
      if (d > 2.4) speed = CFG.knight.speed;
      if (e.cd <= 0 && d < 7 && !P.dead) {
        if (d > 3.2 || Math.random() < 0.4) { e.act = { kind: 'lunge', dur: 0.9, yaw }; telegraph({ shape: 'line', x: e.pos.x, z: e.pos.z, yaw, len: 6.5, width: 1.8, dur: 0.9, pct: 0.14, owner: e, parryable: true }); }
        else { e.act = { kind: 'sweep', dur: 0.85, yaw }; telegraph({ shape: 'fan', x: e.pos.x, z: e.pos.z, r: 3.6, yaw, arc: 2.1, dur: 0.85, pct: 0.12, owner: e, parryable: true }); }
        e.actT = e.act.dur; e.g.rotation.y = yaw;
      }
      if (speed) { e.pos.x += dx / d * speed * dt; e.pos.z += dz / d * speed * dt; }
      ART.animateHumanoid(e.h, speed, G.now);
    }
    e.U.uFlash.value = e.flash > 0 ? 0.45 : 0;
  }
  // AI 攻略夥伴行為樹（§7）：自動 Switch → 丟解毒結晶 → 丟回復結晶 → 坦／側翼輸出 → 跟隨
  // 精靈進不了人族的安全圈：玩家進城、搭升降籃時在外面等，出來再跟上
  function updateAlly(dt) {
    const A = G.ally; if (!A) return; if (inSafeZone() || P.ride || P.deck) { A.away = true; const far = A.pos.distanceTo(P.pos) > 70; A.h.g.visible = !far && zone !== 'pass' && A.h.g.visible; if (A.h.g.visible) ART.animateHumanoid(A.h, 0, G.now + 1.3); return; }
    if (A.away) { A.away = false; if (!A.h.g.visible || A.pos.distanceTo(P.pos) > 16) { const f = P.yaw, q = walkable(P.pos.x - Math.sin(f) * 3.4 + 1.2, P.pos.z - Math.cos(f) * 3.4); A.pos.set(q[0], 0, q[1]); if (zone === 'forest') A.pos.z = Math.max(A.pos.z, CFG.safeZ + 1); A.h.g.visible = true; } }
    A.switchCd -= dt; A.throwCd -= dt; A.atkT -= dt; A.swing = Math.max(0, A.swing - dt);
    const main = currentFoe(); let foe = main; if (!foe && !P.dead) { let bd = 13; for (const e of enemies) if (e.alive && e.kind === 'spider' && e.state !== 'wander') { const d = e.pos.distanceTo(A.pos); if (d < bd) { bd = d; foe = e; } } }
    if (main && !P.dead) {
      const playerInDelay = P.state === 'skill' && P.stateT < CFG.skill.stiff;
      if (A.switchCd <= 0 && foe.targetWho === 'player' && (playerInDelay || P.hp < CFG.maxHp * 0.5)) doSwitch('ally');
      else if (A.throwCd <= 0 && P.poison > 0 && A.antidotes > 0) { A.antidotes--; A.throwCd = 8; P.poison = 0; FX.aura('anti', P.h.g); sfx.crystal(); prompt(T('p.allyAnti'), 1.4); }
      else if (A.throwCd <= 0 && P.hp < CFG.maxHp * 0.3 && A.heals > 0) { A.heals--; A.throwCd = 10; heal(CFG.maxHp * 0.25); FX.aura('heal', P.h.g); sfx.crystal(); prompt(T('p.allyHeal'), 1.4); }
    }
    let tx, tz;
    if (foe) {
      const small = foe !== main, tank = foe.targetWho === 'ally', want = small ? foe.r + 0.9 : tank ? foe.r + 1.6 : foe.r + 3.2;
      const at = Math.atan2(A.pos.x - foe.pos.x, A.pos.z - foe.pos.z), pa = Math.atan2(P.pos.x - foe.pos.x, P.pos.z - foe.pos.z), off = Math.sin(at - pa); if (!A.side || Math.abs(off) > 0.5) A.side = off < 0 ? -1 : 1;
      const ang = small ? at : pa + A.side * (tank ? 0.85 : 1.2); // 夥伴站在玩家側邊，擋刀時也不會用背影蓋住第一人稱畫面
      tx = foe.pos.x + Math.sin(ang) * want; tz = foe.pos.z + Math.cos(ang) * want;
      if (A.atkT <= 0 && A.pos.distanceTo(foe.pos) < foe.r + 4) { A.atkT = 0.9; A.swing = 0.35; damageEnemy(foe, 34 + Math.random() * 16, false, 'ally'); }
    } else { tx = P.pos.x - Math.sin(P.yaw) * 2.5 + 1.5; tz = P.pos.z - Math.cos(P.yaw) * 2.5; }
    const dx = tx - A.pos.x, dz = tz - A.pos.z, d = Math.hypot(dx, dz);
    A.speed = 0;
    if (A.dashT > 0) { A.dashT -= dt; A.ghostT -= dt; if (A.ghostT <= 0 && A.ghostN < 3) { A.ghostT = 0.09; A.ghostN++; try { FX.ghost(ART.bakePose(A.h.body)); } catch { } } if (d > 0.4) { const s = Math.min(d, 24 * dt); A.pos.x += dx / d * s; A.pos.z += dz / d * s; A.speed = 9; } }
    else if (d > 0.6) { A.speed = Math.min(d * 2.5, 7.5); A.pos.x += dx / d * A.speed * dt; A.pos.z += dz / d * A.speed * dt; }
    { const sx = A.pos.x - P.pos.x, sz = A.pos.z - P.pos.z, sd = Math.hypot(sx, sz); if (sd < 1.8 && !P.dead) { const v = angDiff(sd > 0.05 ? Math.atan2(sx, sz) : P.yaw + 1.6, P.yaw), a = P.yaw + (v < 0 ? -1 : 1) * Math.max(1.4, Math.abs(v)), k = Math.min(1.8 - sd + 0.2, 7 * dt); A.pos.x += Math.sin(a) * k; A.pos.z += Math.cos(a) * k; } } // 靠太近時往側邊讓開
    if (zone !== 'forest') { const q = walkable(A.pos.x, A.pos.z); A.pos.x = q[0]; A.pos.z = q[1]; }
    A.h.g.rotation.y = foe ? Math.atan2(foe.pos.x - A.pos.x, foe.pos.z - A.pos.z) : Math.atan2(dx, dz);
    ART.animateHumanoid(A.h, A.speed, G.now + 1.3, A.swing > 0 ? 1 - A.swing / 0.35 : 0, 2);
  }
  // 洞窟、峽谷與大廳的可走範圍（隊友與掉落點用）
  const walkable = (x, z, r = 0.6) => { const O = ORIGIN[zone], Z = ZN[zone]; if (Z) { const q = Z.region.collide(x - O.x, z - O.z, r); return [q[0] + O.x, q[1] + O.z]; } return [x, z]; };
  // Boss behaviour（boss.md）：Phase 1 枝臂橫掃／根刺突襲／拔根踏步；Phase 2 腐葉毒霧／根網；Phase 3 狂暴
  const bossPhase = () => { const k = boss.hp / boss.maxHp; return k > 0.5 ? 1 : k > 0.25 ? 2 : 3; };
  function updateBoss(dt) {
    const B = boss; B.t += dt; B.weak = Math.max(0, B.weak - dt); B.walking = false;
    const pulse = 0.5 + 0.5 * Math.sin(G.now * (B.phase === 3 ? 7 : 3.5)), inhale = B.act?.kind === 'mist' && B.actT > 0 ? 1 : 0, dim = B.dormant ? 0.25 : 1;
    B.T.coreMat.color.setRGB((1.25 + pulse * 0.9 + (B.weak > 0 ? 1.3 : 0) + inhale * 1.6) * dim, (0.12 + (B.weak > 0 ? 0.6 : 0)) * dim, 0.09 * dim);
    B.T.coreLight.intensity = (4 + pulse * 5 + (B.weak > 0 ? 10 : 0) + inhale * 16) * G.expo * dim;
    B.T.uPeel.value = lerp(B.T.uPeel.value, B.phase === 3 ? 0.75 + pulse * 0.25 : 0, 1 - Math.exp(-dt * 1.5));
    B.U.uFlash.value = B.flash > 0 ? 0.3 : 0;
    rimSet(B.U, B.act && B.actT > 0 ? 0.5 + 0.25 * Math.sin(G.now * 26) : 0);
    poseNerius(B, dt, G.now);
    if (B.state === 'rise') {
      if (B.dormant) { if (!P.dead && Math.hypot(P.pos.x - B.pos.x, P.pos.z - B.pos.z) < 15) wakeBoss(); return; }
      B.introT -= dt; B.pos.y = lerp(-0.9, 0, smooth(0, 1, 1 - B.introT / 2.4)); G.shake = Math.max(G.shake, 0.15); if (Math.random() < dt * 14) BFX.dirt(B.pos.x, B.pos.z, 3, 4, 3);
      if (B.introT <= 0) { B.state = 'fight'; B.pos.y = 0; B.cd = 1.2; if (!G.lock) G.lock = B; }
      return;
    }
    aggroTick(B, dt);
    const ph = bossPhase(); if (ph !== B.phase) { B.phase = ph; if (ph === 2) banner(T('b.mist'), T('b.mistSub'), 2.6);
      if (ph === 3) { banner(T('b.enrage'), T('b.enrageSub'), 2.8); G.mood = 'warning'; sfx.roar(); rumble(0.7, 0.5, 400); G.shake = 0.5; BFX.dirt(B.pos.x, B.pos.z, 50, 8, 2.4); FX.burstShards(B.pos.clone().setY(4.5), new THREE.Color(1.2, 0.4, 0.25), 60, 3); } }
    if (B.mistActive > 0) {
      B.mistActive = Math.max(0, B.mistActive - dt); const R = BFX.setMist(B.mistPos.x, B.mistPos.z, B.mistActive, G.now);
      HW.poisonLight.intensity = clamp(B.mistActive, 0, 1) * 34 * G.expo; HW.poisonLight.position.set(B.mistPos.x - HALL.x, 2, B.mistPos.z - HALL.z);
      if (!P.dead && R && Math.hypot(P.pos.x - B.mistPos.x, P.pos.z - B.mistPos.z) < R) { if (P.poison <= 0) prompt(T('p.poisoned')); P.poison = Math.max(P.poison, 6); }
    }
    for (let i = B.nets.length - 1; i >= 0; i--) { const n = B.nets[i]; n.life -= dt; n.mesh.scale.y = lerp(n.mesh.scale.y, n.life < 0.5 ? 0.01 : 0.35 + n.hp / 3 * 0.65, 1 - Math.exp(-dt * 10)); if (n.life <= 0 || n.hp <= 0) { BFX.dirt(n.x, n.z, 8, 3, 1.6); BFX.dropNet(n.mesh); B.nets.splice(i, 1); } }
    const target = B.targetWho === 'ally' && G.ally ? G.ally.pos : P.pos;
    const dx = target.x - B.pos.x, dz = target.z - B.pos.z, d = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz), rate = B.phase === 3 ? 0.7 : 1;
    if (B.act) {
      B.actT -= dt; if (B.actT > 0) B.g.rotation.y += angDiff(B.actYaw, B.g.rotation.y) * Math.min(1, dt * 7); // 前搖時轉向鎖定的攻擊方向
      if (B.actT <= -B.act.recover) { B.act = null; B.cd = (1.0 + Math.random() * 0.8) * rate; }
    } else {
      B.cd -= dt; if (B.weak <= 0) B.g.rotation.y += angDiff(yaw, B.g.rotation.y) * Math.min(1, dt * 2.2);
      if (d > 7 && B.weak <= 0) { const v = B.phase === 3 ? 2.7 : 2.1; B.walking = true; B.pos.x += dx / d * v * dt; B.pos.z += dz / d * v * dt;
        const st = Math.floor(B.stride / Math.PI + 0.5); B.stride += dt * v * 1.25; if (Math.floor(B.stride / Math.PI + 0.5) !== st) { tone(46, 0.35, 'sine', 0.22); noise(0.2, 240, 70, 0.25, 'lowpass'); G.shake = Math.max(G.shake, 0.12 * clamp(1.4 - d / 18, 0.2, 1)); BFX.dirt(B.pos.x, B.pos.z, 5, 2.5, 2.2); } }
      if (B.cd <= 0 && !P.dead) bossAct(d, yaw, target);
    }
    const ox = B.pos.x - HALL.x, oz = B.pos.z - HALL.z, od = Math.hypot(ox, oz); if (od > CFG.boss.arena - 4) { B.pos.x = HALL.x + ox / od * (CFG.boss.arena - 4); B.pos.z = HALL.z + oz / od * (CFG.boss.arena - 4); }
  }
  function bossAct(d, yaw, target) {
    const B = boss, ph = B.phase, options = []; B.actYaw = yaw;
    if (d < 9) options.push('sweep', 'stomp'); options.push('spike');
    if (ph >= 2 && G.now - B.lastMist > (ph === 3 ? 15 : 20)) options.push('mist', 'mist');
    if (ph >= 2 && Math.random() < 0.25) options.push('net');
    const pick = options[Math.floor(Math.random() * options.length)];
    if (pick === 'sweep') {
      const side = Math.random() < 0.5 ? 0 : 1; B.act = { kind: 'sweep', dur: 1.0, recover: 1.1, side }; B.actT = 1.0; noise(1.0, 300, 900, 0.2);
      telegraph({ shape: 'fan', x: B.pos.x, z: B.pos.z, r: 7.5, yaw, arc: Math.PI * 2 / 3, dur: 1.0, pct: 0.18, owner: B, parryable: true, after: () => { G.shake = 0.3; noise(0.35, 900, 160, 0.6); for (let i = -2; i <= 2; i++) BFX.dirt(B.pos.x + Math.sin(yaw + i * 0.4) * 5.5, B.pos.z + Math.cos(yaw + i * 0.4) * 5.5, 4, 3.5, 0.8); } });
    } else if (pick === 'stomp') {
      B.act = { kind: 'stomp', dur: 0.9, recover: 0.7, side: Math.random() < 0.5 ? 0 : 1 }; B.actT = 0.9;
      telegraph({ shape: 'circle', x: B.pos.x, z: B.pos.z, r: 5.2, dur: 0.9, pct: 0.15, owner: B, onHit: () => { P.stun = 1.0; prompt(T('p.knocked')); },
        after: () => { sfx.stomp(); G.shake = 0.6; rumble(1, 0.7, 260); if (!boss) return; B.weak = 2.0; FX.crack(B.pos, 5.5); BFX.dirt(B.pos.x, B.pos.z, 36, 6, 4.5); prompt(T('p.weak'), 1.6); } });
    } else if (pick === 'spike') {
      const n = ph === 3 ? 5 : 3; B.act = { kind: 'spike', dur: 1.2, recover: 0.8 }; B.actT = 1.2; noise(1.2, 80, 400, 0.25, 'lowpass');
      for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, r = i === 0 ? 0 : 2.5 + Math.random() * 5, x = target.x + Math.cos(a) * r, z = target.z + Math.sin(a) * r;
        BFX.erupt(x, z, 1.2);
        telegraph({ shape: 'circle', x, z, r: 2.0, dur: 1.2, pct: 0.22 / (i === 0 ? 1 : 2), owner: B, after: () => { tone(120, 0.2, 'sawtooth', 0.1); noise(0.25, 700, 140, 0.4); G.shake = Math.max(G.shake, 0.2); FX.crack({ x, z }, 1.6); } }); }
    } else if (pick === 'mist') {
      B.lastMist = G.now; B.act = { kind: 'mist', dur: 1.5, recover: ph === 3 ? 2.0 : 0.9 }; B.actT = 1.5; sfx.inhale(); duckMusic(0.02, 0.3);
      prompt(T('p.inhale'), 1.8);
      telegraph({ shape: 'circle', x: B.pos.x, z: B.pos.z, r: 18, dur: 1.5, color: 0x6fe04a, owner: B, harmless: true, after: () => { // 毒由擴散中的霧判定，圈內不直接扣血
        if (boss !== B) return; sfx.poison(); B.mistActive = 12; B.mistPos.copy(B.pos); G.shake = Math.max(G.shake, 0.25); duckMusic(0.32, 0.8);
        if (B.phase === 3) { B.weak = 2.0; prompt(T('p.stagger'), 1.8); }
      } });
    } else if (pick === 'net') {
      B.act = { kind: 'net', dur: 1.0, recover: 0.7 }; B.actT = 1.0; noise(0.9, 90, 320, 0.25, 'lowpass');
      telegraph({ shape: 'circle', x: B.pos.x, z: B.pos.z, r: 1.5, dur: 1.0, color: 0xa97a3c, owner: B, harmless: true, after: () => { if (boss !== B) return;
        const out = Math.atan2(P.pos.x - B.pos.x, P.pos.z - B.pos.z); // 專擋玩家往場邊撤的方向
        for (let i = 0; i < 4; i++) { const a = out + (i - 1.5) * 0.55 + (Math.random() - 0.5) * 0.3, r = 8 + Math.random() * 7; let x = B.pos.x + Math.sin(a) * r, z = B.pos.z + Math.cos(a) * r; const hx = x - HALL.x, hz = z - HALL.z, hd = Math.hypot(hx, hz), lim = CFG.boss.arena - 4; if (hd > lim) { x = HALL.x + hx / hd * lim; z = HALL.z + hz / hd * lim; }
          BFX.dirt(x, z, 8, 4, 1.8); B.nets.push({ x, z, mesh: BFX.makeNet(x, z), life: 14, hp: 3 }); } prompt(T('p.nets'), 1.8); } });
    }
  }

  // ------------------------------------------------------------------ player step (input buffer, states, ribbon, decals)
  let strayAt = -99; const warnStray = () => { if (G.now - strayAt < 6) return; strayAt = G.now; prompt(T('p.stray'), 3.2); };
  function collide(nx, nz, r = 0.45) {
    if (P.deck) { const D = P.deck, dx = nx - D.x, dz = nz - D.z, a = clamp(Math.atan2(dz, dx), D.a0, D.a1), d = clamp(Math.hypot(dx, dz), D.r0 + 0.1, D.r1 - 0.1); return [D.x + Math.cos(a) * d, D.z + Math.sin(a) * d]; } // 樹城頂層平台
    if (ZN[zone]) { const q = walkable(nx, nz, r); if (boss && boss.alive && boss.pos.y < 1.5) { const bx = q[0] - boss.pos.x, bz = q[1] - boss.pos.z, bd = Math.hypot(bx, bz), min = boss.r + r; if (bd < min && bd > min - 0.5) return walkable(boss.pos.x + bx / bd * min, boss.pos.z + bz / bd * min, r); } return q; }
    if (hall.visible) {
      const ox = nx - HALL.x, oz = nz - HALL.z, od = Math.hypot(ox, oz), lim = CFG.boss.arena - 0.8;
      if (od > lim) { nx = HALL.x + ox / od * lim; nz = HALL.z + oz / od * lim; }
      const px = nx - HALL.x, pz = nz - (HALL.z - 14), pd = Math.hypot(px, pz); if (pd < 2.6) { nx = HALL.x + px / pd * 2.6; nz = HALL.z - 14 + pz / pd * 2.6; }
      if (boss && boss.alive) { const bx = nx - boss.pos.x, bz = nz - boss.pos.z, bd = Math.hypot(bx, bz), min = boss.r + r; if (bd < min && bd > min - 0.5) { nx = boss.pos.x + bx / bd * min; nz = boss.pos.z + bz / bd * min; } }
      return [nx, nz];
    }
    const cx = Math.floor(nx / CELL), cz = Math.floor(nz / CELL);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const list = grid.get(`${cx + i},${cz + j}`); if (!list) continue; for (const c of list) { const dx = nx - c.x, dz = nz - c.z, d = Math.hypot(dx, dz), min = c.r + r; if (d < min && d > 1e-4) { nx = c.x + dx / d * min; nz = c.z + dz / d * min; } } }
    if (nz < -90 && liftRg.depth(nx, nz) < r) { if (P.pos.z >= -90.01) nz = -90; else [nx, nz] = liftRg.collide(nx, nz, r); }
    const mid = nz < -20 ? 0 : pathX(nz), off = nx - mid; // 樹城與小徑以外約 130 m 就沒有內容了：霧會擋住去路，提醒往回走
    if (Math.abs(off) > 130) { if (nx !== P.pos.x || nz !== P.pos.z) warnStray(); nx = mid + Math.sign(off) * 130; }
    return [nx, clamp(nz, -140, 396)];
  }
  // Boss 的身體會把人推開（#213 的同類問題）：跳躍落地或走近時，玩家不會留在模型裡，鎖敵鏡頭也不會鑽進去
  function shove(dt) {
    const B = boss; if (!B || !B.alive || B.pos.y > 1.5 || P.dead || P.ride || P.deck) return;
    const dx = P.pos.x - B.pos.x, dz = P.pos.z - B.pos.z, d = Math.hypot(dx, dz), over = B.r + 0.45 - d; if (over < 0.02) return;
    const a = d > 0.05 ? Math.atan2(dx, dz) : P.yaw + Math.PI, k = Math.min(over, 14 * dt);
    [P.pos.x, P.pos.z] = collide(P.pos.x + Math.sin(a) * k, P.pos.z + Math.cos(a) * k);
    const left = B.r + 0.45 - Math.hypot(P.pos.x - B.pos.x, P.pos.z - B.pos.z); if (left > over - k * 0.4 && B.act?.kind !== 'leap') { const m = Math.min(left, 5 * dt); B.pos.x -= Math.sin(a) * m; B.pos.z -= Math.cos(a) * m; } // 背後是牆推不動，換 Boss 退開
  }
  function moveVector() {
    let fx = 0, fz = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) fz += 1; if (keys.has('KeyS') || keys.has('ArrowDown')) fz -= 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) fx -= 1; if (keys.has('KeyD') || keys.has('ArrowRight')) fx += 1;
    fx += move.x + padMove.x; fz -= move.y + padMove.y; const mag = Math.min(1, Math.hypot(fx, fz));
    const camF = G.camYaw + Math.PI; let wx = 0, wz = 0;
    if (mag > 0.05) { const n = Math.hypot(fx, fz), lx = fx / n, lz = fz / n; wx = Math.sin(camF) * lz + Math.sin(camF - Math.PI / 2) * lx; wz = Math.cos(camF) * lz + Math.cos(camF - Math.PI / 2) * lx; }
    return { mag, wx, wz };
  }
  function tryAct(a, lesson = null) {
    const free = P.state === 'idle';
    if (a === 'attack' && (free || (P.state === 'attack' && P.stateT < CFG.inputBuffer))) {
      P.combo = P.comboWin > 0 ? (P.combo + 1) % 3 : 0; P.state = 'attack'; P.stateT = comboT(P.combo); P.comboWin = comboT(P.combo) + 0.35; P.hit.clear(); P.swingStyle = P.combo === 2 ? 1 : P.combo; P.swingHit = false; sfx.swing(); FX.trailStart(); return true;
    }
    if (a === 'skill' && free) { if (P.skillCd > 0) { prompt(T('p.skillCd'), 0.8); return true; } P.state = 'skill'; P.stateT = CFG.skill.t + CFG.skill.stiff; P.skillCd = CFG.skill.cd; P.hit.clear(); P.lesson = lesson; P.swingStyle = lesson === null ? W().skillStyle : LESSON_STYLE[lesson]; P.skillHit = false; sfx.skill(); FX.trailStart(); showSkillName(lesson); return true; }
    if (a === 'dodge' && P.st >= CFG.dodgeCost && (free || P.state === 'attack' || (P.state === 'parry' && P.parryT <= 0))) {
      P.state = 'dodge'; P.stateT = CFG.dodge.t; P.iframe = CFG.dodge.iframe; P.st -= CFG.dodgeCost; P.webbed = 0; sfx.dodge();
      const mv = moveVector(); P.dodgeDir = mv.mag > 0.05 ? Math.atan2(mv.wx, mv.wz) : P.yaw + Math.PI; if (mv.mag > 0.05) P.yaw = P.dodgeDir; return true;
    }
    if (a === 'parry' && P.parryCd <= 0 && (free || (P.state === 'attack' && P.stateT < CFG.inputBuffer))) { P.state = 'parry'; P.stateT = CFG.parry.window + CFG.parry.recover; P.parryT = CFG.parry.window; P.parryCd = CFG.parry.window + CFG.parry.recover + CFG.parry.cd; noise(0.12, 3000, 1500, 0.15); return true; }
    return false;
  }
  function stepPlayer(dt) {
    if (P.dead) return;
    if (P.state !== 'skill' && P.lesson != null) { P.lesson = null; highlight(null); }
    P.stateT -= dt; P.skillCd -= dt; P.iframe -= dt; P.stun -= dt; P.comboWin -= dt; P.switchCd -= dt; P.bonus -= dt; P.parryT -= dt; P.parryCd -= dt; P.webbed = Math.max(0, P.webbed - dt);
    if (P.poison > 0) { P.poison -= dt; P.poisonTick -= dt; if (P.poisonTick <= 0) { P.poisonTick = 2; hurt(CFG.maxHp * 0.03); } }
    if (P.regen > 0) { P.regen -= dt; heal(CFG.maxHp * CFG.potionHealPct / 3 * dt); }
    if (P.dead) return;
    // hold-to-charge sword skill（長按蓄力劍技）
    if (atk.down && !atk.cancelled) { const held = realNow() - atk.t0; if (held > CFG.tapMax) { P.charging = true; const k = clamp((held - CFG.tapMax) / (chargeT() - CFG.tapMax), 0, 1); P.h.setGlow(k * 0.7); if (k >= 1 && !P.chargeReady) { P.chargeReady = true; sfx.charge(); prompt(T('p.charged'), 0.8); } } }
    // 120 ms input buffer: always try the queued action on the next simulated frame, then expire it (frame-rate independent)
    if (G.buf) { if (P.stun <= 0 && tryAct(G.buf.a, G.buf.lesson)) G.buf = null; else if (realNow() - G.buf.t > CFG.inputBuffer && G.buf.tried) G.buf = null; else G.buf.tried = true; }
    if (P.stun > 0) P.state = 'stun'; else if (P.state === 'stun') P.state = 'idle';
    if (P.stateT <= 0 && ['attack', 'skill', 'dodge', 'parry'].includes(P.state)) P.state = 'idle';
    const mv = moveVector(); let speed = 0;
    if (P.ride) speed = 0;
    else if (P.state === 'dodge') { const k = CFG.dodge.dist / CFG.dodge.t; [P.pos.x, P.pos.z] = collide(P.pos.x + Math.sin(P.dodgeDir) * k * dt, P.pos.z + Math.cos(P.dodgeDir) * k * dt); speed = 9; }
    else if (P.state === 'attack') {
      const k = 1 - P.stateT / comboT(P.combo); if (!P.swingHit && k > 0.35) { P.swingHit = true; playerAttack(false); }
      [P.pos.x, P.pos.z] = collide(P.pos.x + Math.sin(P.yaw) * 1.2 * dt, P.pos.z + Math.cos(P.yaw) * 1.2 * dt);
    } else if (P.state === 'skill') {
      const k = 1 - (P.stateT - CFG.skill.stiff) / CFG.skill.t;
      if (!P.skillHit && k > 0.5) { P.skillHit = true; playerAttack(true); G.shake = Math.max(G.shake, 0.25); }
      if (P.stateT < CFG.skill.stiff && P.stateT > CFG.skill.stiff - 0.05) prompt(T('p.stiff'), 0.8);
    } else if (P.state === 'idle' && mv.mag > 0.05 && !P.ride) {
      const running = (keys.has('ShiftLeft') || keys.has('ShiftRight') || mv.mag > 0.95) && P.st > 5;
      speed = (running ? CFG.run : CFG.walk) * mv.mag;
      if (boss) for (const n of boss.nets) if (Math.hypot(P.pos.x - n.x, P.pos.z - n.z) < 2.3) speed *= 0.6;
      if (P.webbed > 0) speed *= 0.35;
      if (zone === 'nest') for (const w of ZN.nest.sticky) if (!w.cut && Math.hypot(P.pos.x - NEST.x - w.x, P.pos.z - w.z) < w.r) { if (G.torch) cutWeb(w); else { speed *= 0.5; if (!G.webTold) { G.webTold = true; prompt(T('p.sticky'), 2.4); } } break; }
      if (hall.visible) for (const b of HW.breaches) if (Math.hypot(P.pos.x - HALL.x - b.x, P.pos.z - HALL.z - b.z) < b.r) { speed *= 0.8; if (!G.mudTold) { G.mudTold = true; prompt(T('p.mud'), 2); } } // 軟泥摩擦 0.38
      if (running) P.st -= CFG.runDrain * dt;
      if (G.view === 'tp') P.yaw += angDiff(Math.atan2(mv.wx, mv.wz), P.yaw) * Math.min(1, dt * 12);
      [P.pos.x, P.pos.z] = collide(P.pos.x + mv.wx * speed * dt, P.pos.z + mv.wz * speed * dt);
    }
    if (G.view === 'tp' && G.lock && G.lock.alive && ((P.state === 'idle' && mv.mag < 0.05) || P.state === 'parry')) P.yaw += angDiff(Math.atan2(G.lock.pos.x - P.pos.x, G.lock.pos.z - P.pos.z), P.yaw) * Math.min(1, dt * 8);
    if (P.state !== 'dodge' && !(keys.has('ShiftLeft') && mv.mag > 0.05)) P.st = Math.min(CFG.staminaMax, P.st + CFG.staminaRegen * dt);
    if (G.view === 'fp' && ['idle', 'parry', 'stun'].includes(P.state)) P.yaw = G.camYaw + Math.PI;
    P.speed = speed;
    const g = P.h.g; g.position.copy(P.pos); g.rotation.y = P.yaw; g.visible = G.view === 'tp' && !P.dead;
    const swing = P.state === 'attack' ? 1 - P.stateT / comboT(P.combo) : P.state === 'skill' ? clamp(1 - (P.stateT - CFG.skill.stiff) / CFG.skill.t, 0, 1) : P.state === 'parry' ? 0.5 : 0;
    ART.animateHumanoid(P.h, speed, G.now, swing, P.state === 'parry' ? 3 : P.swingStyle);
    g.rotation.x = P.state === 'dodge' ? Math.sin((1 - P.stateT / CFG.dodge.t) * Math.PI) * 0.5 : P.state === 'stun' ? -0.35 : 0;
    if (!P.charging) P.h.setGlow(P.state === 'skill' ? 1 : 0);
    // sword ribbon trail (§3.1)
    updateViewModel(dt, swing);
    if ((P.state === 'attack' || P.state === 'skill') && swing > 0.12 && swing < 0.92) { g.updateMatrixWorld(true); FX.trailSample(swordTipWorld(v3), swordBaseWorld(v3b), G.now, P.state === 'skill' ? 'skill' : 'sword', P.state === 'skill' ? (P.lesson != null ? lessonPal[P.lesson] : W().pal) : [W().pal[0].clone().multiplyScalar(0.8), W().pal[1].clone().multiplyScalar(0.7)]); }
    // status shaders & particles (§3.10)
    const U = P.h.U, pulse = 0.5 + 0.5 * Math.sin(G.now * 6);
    if (P.poison > 0) { U.uTint.value.setRGB(0.16 * pulse + 0.06, 0.45 * pulse + 0.1, 0.12 * pulse); FX.setStatus('poison', g); }
    else if (P.state === 'stun') { U.uTint.value.setRGB(0.5 * pulse, 0.45 * pulse, 0.05); FX.setStatus('stun', g); }
    else { U.uTint.value.setRGB(0, 0, 0); FX.setStatus(null); }
    U.uFlash.value = Math.max(0, U.uFlash.value - dt * 2);
    // footprints on the forest floor (§5 decals)
    if ((zone === 'forest' || zone === 'pass') && !P.deck && speed > 1 && P.pos.distanceTo(P.lastStep) > 0.75) { P.stepSide *= -1; FX.footprint(P.pos.clone().add(new THREE.Vector3(Math.cos(P.yaw), 0, -Math.sin(P.yaw)).multiplyScalar(0.12 * P.stepSide)), P.yaw); P.lastStep.copy(P.pos); }
  }

  // first-person view model: visible blade with swing poses per weapon
  function swordTipWorld(out) { if (G.view === 'fp') { camera.updateMatrixWorld(true); return out.set(0, W().len - 0.05, 0).applyMatrix4(W().fp.group.matrixWorld); } P.h.g.updateMatrixWorld(true); return P.h.swordTip(out); }
  function swordBaseWorld(out) { if (G.view === 'fp') return out.set(0, 0.2, 0).applyMatrix4(W().fp.group.matrixWorld); return P.h.swordBase(out); }
  function updateViewModel(dt, swing) {
    vm.visible = G.view === 'fp' && !P.dead; if (!vm.visible) return;
    const bob = P.speed > 0.5 ? Math.sin(G.now * (6 + P.speed)) * 0.012 * Math.min(1, P.speed / 5) : Math.sin(G.now * 1.6) * 0.004;
    // 安全圈裡沒在揮劍就把劍放低，講話時不擋人臉
    const rest = inSafeZone() && P.state === 'idle' && !P.charging && !inCombat(); if (!rest) G.restT = 0; else G.restT = Math.min(3, (G.restT || 0) + dt); vm.userData.low = lerp(vm.userData.low || 0, G.restT > 1.1 ? 1 : 0, 1 - Math.exp(-dt * (G.restT > 1.1 ? 4 : 22)));
    vm.position.set(0.3 + bob * 0.5 + vm.userData.low * 0.12, -0.3 + bob - vm.userData.low * 0.95, -0.52);
    let rx = -1.05, ry = 0.12, rz = 0.35, px = 0, py = 0, pz = 0; const k = Math.sin(swing * Math.PI), e = swing;
    const style = P.state === 'parry' ? 3 : P.swingStyle;
    if (P.state === 'attack' || P.state === 'skill' || P.state === 'parry') {
      if (style === 1) { rx = 0.4 - e * 2.3; rz = 0.1; py = 0.1 * k; px = -0.12 * k; }                       // vertical
      else if (style === 2) { rx = -1.35; ry = -0.2; rz = 1.6 - e * 3.2; px = -0.25 * k; }                     // horizontal arc
      else if (style === 4) { rx = -1.5; ry = 0; rz = 0.05; pz = -0.35 * k; px = -0.12 * k; }                 // thrust (linear)
      else if (style === 3) { rx = -0.6; ry = 0.3; rz = 1.25; px = -0.18; py = 0.05; }                        // parry guard
      else { rx = -0.6 - k * 0.6; rz = 1.1 - e * 2.4; px = -0.2 * k; py = 0.04 * k; }                         // diagonal
    }
    if (P.charging) { rx = -0.35; rz = 0.2; py = 0.05; }
    const a = 1 - Math.exp(-dt * 30); vmPivot.rotation.x += (rx - vmPivot.rotation.x) * a; vmPivot.rotation.y += (ry - vmPivot.rotation.y) * a; vmPivot.rotation.z += (rz - vmPivot.rotation.z) * a;
    vmPivot.position.lerp(v3.set(px, py, pz), a);
  }
  const LESSON_STYLE = [2, 0, 1]; // Horizontal → 橫斬、Slant → 斜斬、Vertical → 縱斬
  const lessonPal = lessons.map(l => [new THREE.Color(l[5]), new THREE.Color(l[5]).lerp(new THREE.Color(0xffffff), 0.45)]);
  function showSkillName(lesson = null) {
    if (lesson !== null) { const [en, zh, , , , color] = lessons[lesson]; callout(`${en.toUpperCase()} · ${zh}`, color); highlight(lesson); menuChime('note' + lesson); return; }
    const w = W(); callout(T(w.skillKey), w.css); highlight(null);
  }

  // ------------------------------------------------------------------ stage logic
  function stageLogic(dt) {
    if (zone === 'forest') {
      const hang = town.step('mist-bells') === 'hang';
      for (const b of bells) {
        b.swing *= Math.exp(-dt * 1.5); b.bell.rotation.z = Math.sin(G.now * 8) * b.swing; b.ring.material.opacity = 0.55 + Math.sin(G.now * 4) * 0.3;
        if (b.hung || P.dead || !hang) continue;
        if (Math.hypot(P.pos.x - b.x, P.pos.z - b.z) < 3.2 && P.state !== 'stun') {
          b.hold += dt; prompt(T('p.hang', { p: Math.min(100, Math.round(b.hold / CFG.bellHold * 100)) }), 0.3);
          if (b.hold >= CFG.bellHold) {
            hangBell(b); G.lastBell = bells.indexOf(b); sfx.bell(G.bellType === 'muffled');
            if (G.bellType === 'bronze') { for (let k = 0; k < 3; k++) { const a = Math.random() * 6.283; const s = makeSpider(b.x + Math.cos(a) * 20, b.z + Math.sin(a) * 20); s.lured = 10; s.state = 'chase'; } town.data.met = true; prompt(T('p.bronze'), 2.6); }
            else prompt(T('p.muffled'), 2.4);
            if (bells.every(x => x.hung)) { bellFlags(); town.advance('mist-bells', 'hang').then(() => { town.syncProps(); updateBellObjective(); }); }
            updateBellObjective(); autosave();
          }
        } else b.hold = Math.max(0, b.hold - dt * 2);
      }
      if (G.bellType === 'bronze') for (const b of bells) if (b.hung && Math.random() < dt / 7) { b.swing = 0.35; if (Math.hypot(P.pos.x - b.x, P.pos.z - b.z) < 120) sfx.bell(false); for (const e of enemies) if (e.alive && Math.hypot(e.pos.x - b.x, e.pos.z - b.z) < 30) { e.lured = 6; e.target.set(b.x, 0, b.z); } }
      // 三只都掛好後，原地接上第二段：撿起舊背包，或自己往更深處走
      if (G.stage === 1 && bells.every(b => b.hung) && !P.dead && (town.step('mist-bells') === 'return' || town.st('mist-bells') === 'done' || P.pos.z > 312) && !G.s2At) G.s2At = G.now + 3;
      if (G.s2At && G.now > G.s2At) { G.s2At = 0; if (G.stage === 1) beginStage(2, false, { here: true }); }
    }
    if (G.stage === 2 && zone === 'forest') {
      const D = G.duel;
      if (D && !D.triggered) {
        D.t += dt; const ph = D.t * 3;
        for (const [k, h] of [['dark', D.dark], ['forest', D.forest]]) { const s = k === 'dark' ? 1 : -1; h.g.position.x = CLEARING.x - s * (1.4 + Math.sin(ph * 0.7) * 0.3); ART.animateHumanoid(h, 0.5, G.now + (k === 'dark' ? 0 : 1), Math.sin(ph + (k === 'dark' ? 0 : Math.PI)) * 0.5 + 0.5, k === 'dark' ? 2 : 1); }
        const dc = P.pos.distanceTo(CLEARING);
        if (Math.random() < dt * 2.2 && dc < 70) { noise(0.08, 3200, 2400, 0.25 * clamp(1 - dc / 70, 0.1, 1)); if (dc < 25) FX.burstSparks(new THREE.Vector3(CLEARING.x, 1.3, CLEARING.z), 14); }
        if (dc < 13) { G.paused = true; $('choose').classList.add('on'); D.triggered = true; town.keyTo('find'); }
      }
      if (spirit.visible) { portal.material.opacity = 0.72 + Math.sin(G.now * 3) * 0.16; portal.rotation.z = -G.now * 0.35; spiritLight.intensity = 30 + Math.sin(G.now * 3) * 10;
        if (P.pos.distanceTo(spirit.position) < 5.2 && !G.fading && !inCombat()) { if (G.faction === 'dark') G.flags.add('flag_f003_dark_camp_access'); town.keyDone(); FX.aura('teleport', P.pos.clone()); sfx.teleport(); fade(() => beginStage(4)); } }
    }
    if (G.stage === 4 && zone === 'pass') { const safe = P.pos.z < -84; if (safe !== G.inDessel) { G.inDessel = safe; if (town.data.treent) { refreshObjective(); if (safe && !G.desselTold) { G.desselTold = true; banner(T('dessel.main'), T('dessel.sub'), 3.2); snapshotCheckpoint(); autosave(true); } } } }
    if (G.returnTo && zone === 'forest' && Math.hypot(P.pos.x - GATE.x, P.pos.z - GATE.z) < 3 && !G.fading) teleportBack();
  }
  function zoneTargets(put, say, { D, n, add }) {
    if (zone === 'nest') {
      const Z = ZN.nest, X = NEST.x; put('nest-exit', X + Z.exit.x, Z.exit.z, 3.4, say('離開巢穴', 'Leave the nest'), () => fade(() => leaveNest('mouth'))); put('nest-crack', X + Z.crackExit.x, Z.crackExit.z, 2.6, say('從裂縫鑽出去', 'Squeeze out through the crack'), () => fade(() => leaveNest('crack')));
      if (D.nest.cleared && !D.nest.chest) put('nest-chest', X + Z.chest.x, Z.chest.z, 3.3, say('打開寶箱', 'Open the chest'), openChest);
      if (n('rope') > 0) put('nest-rope', X + 1.5, -47.5, 2.8, say('用繩索攀出洞頂裂縫', 'Climb out with the rope'), () => { add('rope', -1); fade(() => leaveNest('mouth')); });
    }
    if (zone === 'pass') {
      const Z = ZN.pass; Z.ore.forEach((o, i) => { if (!o.taken) put('ore-' + i, PASS.x + o.x, o.z, 2.4, say('採集　·　迷宮灰石', 'Gather  ·  Labyrinth greystone'), () => { o.taken = true; o.g.visible = false; D.ore.push(i); add('stone'); sfx.clang(); FX.burstSparks(new THREE.Vector3(PASS.x + o.x, 0.7, o.z), 30); toast(say('獲得　迷宮灰石', 'Received: labyrinth greystone') + ` ×${n('stone')}`, 1.6); renderObjective(); autosave(true); }); });
      if (D.treent) put('labyrinth', PASS.x, -167, 4.6, say('石化巨木之門', 'The petrified gate'), () => { if (G.stage === 4) showLoadout(); else prompt(say('迷宮已經安靜下來了。', 'The labyrinth has gone quiet.'), 2); });
    }
    const E = G.elf; if (E && G.ally === E && E.h.g.visible && !E.away && n('fang') > 0 && !n('pouch')) put('elf-fang', E.pos.x, E.pos.z, 2.8, say('交付　·　女王蜘蛛毒牙', "Hand over  ·  Queen Spider's Poison Fang"), () => { add('fang', -1); add('pouch'); P.heals = Math.min(town.cap(), P.heals + 1); sfx.quest(); prompt(say('騎士收下毒牙，解下腰間一只葉形扣環的小腰包，放到你手上。結晶上限 3 → 5。', 'The knight takes the fang, unclips a small pouch with a leaf-shaped buckle and puts it in your hand. Crystal limit 3 → 5.'), 5); renderObjective(); autosave(true); });
  }
  function fade(cb) { if (G.fading) return; G.fading = true; const f = document.createElement('div'); f.className = 'fade'; document.body.appendChild(f); requestAnimationFrame(() => { f.style.opacity = 1; }); setTimeout(() => { try { cb(); } catch (e) { console.error(e); } f.style.opacity = 0; setTimeout(() => { f.remove(); G.fading = false; }, 700); }, 700); }

  // ------------------------------------------------------------------ environment: fog memory, wind, exposure
  function updateWorldFx(dt) {
    let visRate = 2.5, base = zone === 'nest' ? (G.torch ? CFG.vis.torch : CFG.vis.nest) : CFG.vis[zone] || CFG.vis.hall;
    if (zone === 'forest') {
      const z = P.pos.z; base = z < -15 ? CFG.vis.zumfut : z < 40 ? lerp(CFG.vis.edge, CFG.vis.deep, smooth(0, 40, z)) : CFG.vis.deep;
      if (G.stage === 2 && P.pos.distanceTo(CLEARING) < 30) base = lerp(base, CFG.vis.clearing, 0.7);
      const t = G.now - G.stirredAt, o = G.now - G.openedAt, open = clamp(o / 0.35, 0, 1) * (1 - clamp((t - CFG.regroupDelay) / CFG.regroupDur, 0, 1)), kick = o < 1.8 ? Math.sin(Math.PI * o / 1.8) * 0.7 : 0; // kick：剛劈開時多推開一點，再落回規格的倍率
      base *= (1 + (CFG.stirMult - 1) * open + kick) * G.visMul; if (o < 1.8) visRate = 9;
      // F003 recipe — 劍氣撥霧：在揮劍處撕開半徑 8 m 的局部霧洞，20 s 後回聚
      ART.fogHole.value.set(G.stirAt.x, G.stirAt.y, CFG.disperseR * (0.55 + 0.45 * Math.min(1, o / 0.35)), 0.9 * open);
      if (t > CFG.regroupDelay && t < CFG.regroupDelay + 0.1) prompt(T('p.regroup'), 1.6);
      const ws = lerp(0.3, 2.2, 0.5 + 0.5 * Math.sin(G.now * 0.11) * Math.sin(G.now * 0.037 + 1)); ART.uWind.value.set(Math.sin(G.now * 0.05) * 0.2, ws); // 全域風場：北風陣風
    }
    if (zone === 'forest') fogColor.lerpColors(fogTown, fogDeep, smooth(-24, 46, P.pos.z)); // 走進樹冠底下，霧色由暖灰轉成較深的青綠
    G.vis = lerp(G.vis, base, 1 - Math.exp(-dt * visRate)); scene.fog.density = 1.73 / G.vis * (lean && (STEPS[stepNow].direct || !phone) ? 1.35 : 1); // 直接繪製時霧在 sRGB 空間混合，加濃才會有相同的能見度
    const L = LIGHT[zone]; if (L.fog) { ART.fogHole.value.w = 0; scene.fog.color.setHex(L.fog); scene.background.setHex(L.bg); } else { scene.fog.color.copy(fogColor); scene.background.copy(fogColor); }
    G.expo = lerp(G.expo, 1, 1 - Math.exp(-dt / 0.27));
    hemi.intensity = lightBase.hemi * G.expo; sun.intensity = lightBase.sun * G.expo; scene.environmentIntensity = lightBase.env * G.expo; LOOK.uBeam.value.copy(sun.color).multiplyScalar(sun.intensity);
    if (forest.visible) FW.update(dt, G.now, P.pos, G.vis, camera); else if (hall.visible) { HW.update(dt, G.now, P.pos); HW.setExposure(G.expo); } else ZN[zone].update(dt, G.now, P.pos.x - ORIGIN[zone].x, P.pos.z - ORIGIN[zone].z, G.expo);
    if (torchL.visible) { torchL.position.set(P.pos.x + Math.sin(P.yaw - 0.7) * 0.6, 1.9, P.pos.z + Math.cos(P.yaw - 0.7) * 0.6); torchL.intensity = 11 + Math.sin(G.now * 13) * 1.2 + Math.sin(G.now * 31) * 0.8; }
    aimSun(); rig.update(P.pos, dt); if ((castT -= dt) <= 0) { castT = 0.8; dynamics(); } cast.update(P.pos, P.deck ? P.pos.y : zone === 'pass' ? 0.05 : 0, 0.42 * G.expo * (zone === 'forest' ? clamp(G.vis / 60, 0.55, 1) : 1), zone === 'forest' ? FW.reach(G.vis) : 120);
    if (G.playing && ac && (G.trackT = (G.trackT || 0) - dt) <= 0) { G.trackT = 0.5; playTrack(zoneTrack()); }
    ambience?.update(G.now, { place: zone === 'hall' ? 'hall' : zone === 'nest' ? 'cave' : zone === 'pass' ? (P.pos.z < -84 ? 'camp' : 'pass') : P.pos.z < -15 ? 'town' : 'forest', wind: ART.uWind.value.y, vis: G.vis, raining: zone === 'forest' && G.weather === 'drizzle_under_canopy', mist: boss?.mistActive || 0 });
    pipeline?.setMood(G.mood); if (phone) { phone.setMood(G.mood); phone.strength = lightBase.ray * G.expo; }
  }
  // 主光跟著玩家走。陰影中心對齊貼圖格線，移動時邊緣不閃；手機檔只在離上次位置超過 5 m 時重畫（人物不在貼圖裡，另由 shades 畫）
  const axR = new THREE.Vector3(), axU = new THREE.Vector3(), aim = new THREE.Vector3();
  let castT = 0, cullMark = -1; // 樹木的顯示範圍剛更新時，陰影晚一幀再畫，兩件重活不擠在同一幀
  function dynamics() { cast.scan(P.h.g); for (const e of enemies) cast.scan(e.g); for (const h of [G.ally?.h, G.elf?.h, G.mate?.h, G.foeKnight, G.duel?.dark, G.duel?.forest]) if (h?.g) cast.scan(h.g); town.eachPerson((g) => cast.scan(g)); }
  function aimSun() {
    if (lean) { const f = G.view === 'fp' ? 9 : 5, x = P.pos.x - Math.sin(G.camYaw) * f, z = P.pos.z - Math.cos(G.camYaw) * f; if (Math.hypot(x - shadowAt.x, z - shadowAt.z) < 5) return; if (zone === 'forest' && FW.culls !== cullMark) { cullMark = FW.culls; return; } shadowAt.x = x; shadowAt.z = z; aim.set(x, P.pos.y, z); dynamics(); renderer.shadowMap.needsUpdate = true; } else aim.copy(P.pos);
    axR.set(0, 1, 0).cross(sunDir).normalize(); axU.copy(sunDir).cross(axR); const t = 76 / sun.shadow.mapSize.x, a = Math.round(aim.dot(axR) / t) * t, b = Math.round(aim.dot(axU) / t) * t, c = aim.dot(sunDir);
    aim.set(0, 0, 0).addScaledVector(axR, a).addScaledVector(axU, b).addScaledVector(sunDir, c); sun.target.position.copy(aim); sun.position.copy(aim).addScaledVector(sunDir, 105);
  }
  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
  function cameraHits(x, y, z) {
    const cr = 0.35; if (ZN[zone]) { if (boss && boss.alive && y < 7 && Math.hypot(x - boss.pos.x, z - boss.pos.z) < boss.r + 0.3) return true; return ZN[zone].region.hits(x - ORIGIN[zone].x, y, z - ORIGIN[zone].z); }
    if (hall.visible) {
      const od = Math.hypot(x - HALL.x, z - HALL.z); if (od > CFG.boss.arena - 0.6) return true;
      if (Math.hypot(x - HALL.x, z - (HALL.z - 14)) < 2.3 + cr) return true;
      if (boss && boss.alive && y < 10 && Math.hypot(x - boss.pos.x, z - boss.pos.z) < boss.r + 0.4) return true;
      return false;
    }
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const list = grid.get(`${cx + i},${cz + j}`); if (!list) continue; for (const c of list) if (Math.hypot(x - c.x, z - c.z) < c.r + cr && y < (c.h != null ? c.h + cr : c.r > 10 ? 60 : 28)) return true; }
    return false;
  }
  function updateCamera(dt) {
    if (G.view === 'fp' && !P.dead) {
      const L = G.lock && G.lock.alive && G.lock.state !== 'rise' ? G.lock : null;
      if (L) { G.camYaw += angDiff(Math.atan2(P.pos.x - L.pos.x, P.pos.z - L.pos.z), G.camYaw) * Math.min(1, dt * 4.5); const ty = L.eyeY ?? 1.0, d = Math.max(1, Math.hypot(L.pos.x - P.pos.x, L.pos.z - P.pos.z)); G.fpPitch += (clamp(Math.atan2(ty - 1.62, d), -0.6, 0.6) - G.fpPitch) * Math.min(1, dt * 3); }
      const f = G.camYaw + Math.PI, pch = G.hero > 0 ? 0.04 : G.fpPitch, bob = P.speed > 0.5 ? Math.abs(Math.sin(G.now * (6 + P.speed) * 0.5)) * 0.03 : 0;
      camera.position.set(P.pos.x, P.pos.y + 1.62 + bob, P.pos.z);
      camLook.set(P.pos.x + Math.sin(f) * Math.cos(pch), P.pos.y + 1.62 + bob + Math.sin(pch), P.pos.z + Math.cos(f) * Math.cos(pch));
      if (G.shake > 0) { camera.position.x += (Math.random() - 0.5) * G.shake * 0.5; camera.position.y += (Math.random() - 0.5) * G.shake * 0.5; G.shake = Math.max(0, G.shake - dt * 1.6); }
      camera.lookAt(camLook); return;
    }
    let dist = G.camDist, pitch = G.camPitch, lookY = 1.5;
    if (G.hero > 0) { dist = 3.3 + (4.5 - G.hero) * 0.2; pitch = 0.03; }
    const L = G.lock && G.lock.alive && G.lock.state !== 'rise' ? G.lock : null;
    if (L) { G.camYaw += angDiff(Math.atan2(P.pos.x - L.pos.x, P.pos.z - L.pos.z), G.camYaw) * Math.min(1, dt * 4.5); if (L.big) { dist = Math.max(dist, L.kind === 'queen' ? 8.5 : 10.5); pitch = Math.max(pitch, L.kind === 'queen' ? 0.3 : 0.18); lookY = L.kind === 'queen' ? 2.2 : 3.2; } }
    if (zone === 'nest' && !L) dist = Math.min(dist, 5.2);
    G.camDistCur = lerp(G.camDistCur, dist, 1 - Math.exp(-dt * 4)); G.camPitchCur = lerp(G.camPitchCur, pitch, 1 - Math.exp(-dt * 4));
    const yaw = G.camYaw, p = G.camPitchCur, D = G.camDistCur;
    camPos.set(P.pos.x + Math.sin(yaw) * Math.cos(p) * D, P.pos.y + 1.6 + Math.sin(p) * D, P.pos.z + Math.cos(yaw) * Math.cos(p) * D);
    // 6-step analytic camera anti-clipping sweep (trunks, baobabs, rocks, hall wall, iron pillar, boss)
    let blocked = false; const px0 = P.pos.x, pz0 = P.pos.z, py0 = P.pos.y + 1.6;
    for (let i = 1; i <= 6; i++) { const t = i / 6, x = lerp(px0, camPos.x, t), y = lerp(py0, camPos.y, t), z = lerp(pz0, camPos.z, t);
      if (cameraHits(x, y, z)) { const tb = Math.max(0.12, (i - 1) / 6 + 0.02); camPos.set(lerp(px0, camPos.x, tb), lerp(py0, camPos.y, tb), lerp(pz0, camPos.z, tb)); blocked = true; break; } }
    camera.position.lerp(camPos, 1 - Math.exp(-dt * (blocked ? 28 : 10)));
    camLook.set(P.pos.x, P.pos.y + lookY, P.pos.z); if (L) camLook.lerp(v3.set(L.pos.x, L.eyeY ?? 1.2, L.pos.z), L.big ? 0.3 : 0.15);
    if (G.shake > 0) { const s = prefs.quiet ? 0.25 : 1; camera.position.x += (Math.random() - 0.5) * G.shake * s; camera.position.y += (Math.random() - 0.5) * G.shake * s; G.shake = Math.max(0, G.shake - dt * 1.6); }
    camera.lookAt(camLook);
  }

  // ------------------------------------------------------------------ main loop
  let idleN = 0;
  const timer = new THREE.Timer(); timer.connect(document); // r183+: THREE.Clock 已棄用
  function frame(ts) {
    timer.update(ts); const raw = timer.getDelta(), dt = Math.min(raw, 0.05); meter?.tick(ts); watchBeat(raw * 1000);
    if (G.playing && !G.paused && !G.fading) dynres.sample(performance.now(), raw * 1000); else dynres.reset(performance.now());
    pollGamepad(dt);
    if (G.playing && !G.paused && !G.ended) {
      G.now += dt;
      if (G.hitstop > 0) G.hitstop -= dt; // 局部頓幀：模擬暫停 45–70 ms，特效與鏡頭照跑
      else {
        G.time += dt; if (G.hero > 0) G.hero -= dt;
        stepPlayer(dt);
        for (const e of enemies) { if (!e.alive) continue; e.flash = Math.max(0, (e.flash || 0) - dt); if (e.pois > 0) { e.pois -= dt; e.poisT -= dt; if (e.poisT <= 0) { e.poisT = 0.8; const d = Math.min(e.hp - 1, W().light * 0.22); if (d > 0) { e.hp -= d; dmgNumber(e.pos.clone().setY(e.big ? (e.hitY || 5) - 0.4 : 0), `${Math.round(d)}`, '#b7e36a'); if (e.big) updateBossBars(); } } }
          if (e.kind === 'spider') updateSpider(e, dt); else if (e.kind === 'knight') updateKnightFoe(e, dt); else if (e.update) e.update(dt); else updateBoss(dt); }
        for (let i = enemies.length - 1; i >= 0; i--) if (!enemies[i].alive) enemies.splice(i, 1);
        shove(dt); updateAlly(dt); updateTels(dt); updateFlats(dt); stageLogic(dt); town.update(dt);
        G.hurtFlash = Math.max(0, G.hurtFlash - dt * 2);
      }
    } else if (G.ended) G.now += dt;
    G.wall += dt; town.updatePeople(dt); updateWorldFx(dt); FX.update(dt, G.now); if (!G.paused) { for (const q of warns) q.w.update(dt); if (G.playing) BFX.update(dt); } updateCamera(dt); updateDmg(dt);
    if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0) $('cinematic-banner').classList.remove('show'); }
    if (calloutT > 0) { calloutT -= dt; if (calloutT <= 0) $('callout-toast').classList.remove('show'); }
    if (promptT > 0) { promptT -= dt; if (promptT <= 0) $('prompt').classList.remove('on'); }
    if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').classList.remove('on'); }
    updateHud(); if ((miniT -= dt) <= 0) { miniT = lean ? 0.045 : 0; drawMini(); } updateMarkers();
    if (TIERS[tierName].grain && !prefs.quiet) grainEl.style.backgroundPosition = `${(Math.random() * 128) | 0}px ${(Math.random() * 128) | 0}px`;
    renderer.info.autoReset = false; renderer.info.reset();
    renderer.shadowMap.autoUpdate = !lean; const mode = TIERS[tierName].pipeline;
    const still = lean && (G.paused || !G.playing) && !document.hidden && (idleN = (idleN + 1) & 3) !== 1; // 手機檔：選單或開場卡片蓋著時，後面的場景每四幀才畫一次，省電也不發燙
    if (beat.skip > 0 || still) { /* 量螢幕節拍或背景靜置，這一幀不畫 */ } else if (mode === 'phone' && phone && !STEPS[stepNow].direct) phone.render(scene); else if (mode === true && pipeline) pipeline.render(scene); else renderer.render(scene, camera);
    G.calls = renderer.info.render.calls; G.tris = renderer.info.render.triangles;
    G.fpsAcc += dt; G.fpsN++; G.fpsT += dt;
    if (G.fpsT > 3) { const fps = G.fpsN / G.fpsAcc; G.fpsShow = fps.toFixed(1); if (settings.quality === 'auto' && fps < 40 && tierName !== 'performance' && G.time > 5) { applyTier(tierName === 'ultra' ? 'high' : 'performance'); toast(T('p.autoDown', { q: T('q.' + tierName) }), 3); } G.fpsT = G.fpsAcc = G.fpsN = 0; }
    requestAnimationFrame(frame);
  }
  addEventListener('resize', () => { idleN = 0; ringN = 0; VW = innerWidth; VH = innerHeight; renderer.setSize(VW, VH); camera.aspect = VW / VH; camera.updateProjectionMatrix(); });

  // ------------------------------------------------------------------ boot
  const busy = () => !G.playing || G.paused || G.ended || P.dead || G.fading || sheet.open || !!G.loadoutOpen;
  town = createTown({ G, P, CFG, T, scene, forest, FW, $, sfx, tone, noise, prompt, banner, toast, pathX, CLEARING, esc, rowB, caption, nestSpots, pbr, FX, tier: buildTier, passGroup: passG, readOnly: !!autostart, busy, inCombat, fade, closeMenu: () => togglePause(false), openMenu, renderMenu, menuOpen: () => sheet.open, chime: menuChime, autosave: () => autosave(true),
    gridAdd, gridDrop, zone: () => zone, enterZone, ensureZone, placePlayer, enterNest, zoneTargets, lastTree, renderObjective: () => { if (G.playing) refreshObjective(); }, updateBells: updateBellObjective, hung: () => bells.filter(b => b.hung).length, lang: () => settings.lang, weaponHud: renderWeaponHud, weaponName: () => [tr('zh', W().nameKey), tr('en', W().nameKey)] });
  FIELD.forest = FW.finish(town.place);
  $('pid').textContent = String(playerId).slice(0, 18); // 名牌顯示玩家在 LINK START 輸入的 ID
  setWeapon(0, true); refreshDom(); applyPrefs(); setWorld('forest'); placePlayer(0, -62, Math.PI); G.camYaw = 0;
  const snapshot = () => ({ schema: 'sao100.entity_snapshot.v1', floor: 3, t: +G.time.toFixed(3), entities: [
    { id: 'player', kind: 'player', handle: String(playerId), pos: P.pos.toArray().map(v => +v.toFixed(2)), yaw: +P.yaw.toFixed(3), hp: Math.ceil(P.hp), hp_max: CFG.maxHp, state: P.state, skill_id: P.state === 'skill' ? 'f003_vertical_sword_skill' : null },
    ...(G.ally ? [{ id: 'ally', kind: 'ally', faction: G.ally.kind, pos: G.ally.pos.toArray().map(v => +v.toFixed(2)), yaw: +G.ally.h.g.rotation.y.toFixed(3) }] : []),
    ...enemies.filter(e => e.alive).map(e => ({ id: e.id, kind: e.kind, pos: e.pos.toArray().map(v => +v.toFixed(2)), yaw: +e.g.rotation.y.toFixed(3), hp: Math.ceil(e.hp), hp_max: e.maxHp, action: e.act?.kind || e.state || null, aggro: e.aggro ? { ...e.aggro } : null, target: e.targetWho || 'player' }))] });
  window.__floor003game = { creatures: () => G.creatures, showLoadout: () => showLoadout(), colliders: () => [...grid.values()].flat(), camera,  renderer, G, P, setWeapon, toggleView, WPN, get boss() { return boss; }, enemies, beginStage, chooseFaction, placePlayer, snapshot, buildSave, applySave, town, zone: () => zone, zones: ZN, enterZone, enterNest, leaveNest, testNest, refreshObjective, showBossHud, inCombat, dangers: () => tels.map(t => ({ ...t, hit: inTel(t, P.pos.x, P.pos.z) })), info: () => ({ calls: G.calls, tris: G.tris }), tier: () => tierName, FX, BFX, die, look: { step: applyStep, get now() { return stepNow; }, get phone() { return phone; }, FW, LOOK, rig, cast, FIELD, textures: FL.textureStatus, dynres, beat, telegraph, covers: inTel } };
  (async () => {
    loadedSave = await dbGet('saves', SAVE_KEY);
    town.start(); if (autostart) { const n = RANK[Number(autostart)] ? Number(autostart) : 1; if (n >= 2) G.faction = 'dark'; if (n === 3 || n === 5) town.data.treent = town.data.passOpen = true; beginStage(n, n === 1); if (n === 2) placePlayer(CLEARING.x + 2, CLEARING.z - 20, 0); return; }
    const d = loadedSave?.demo_f003;
    if (validSave(loadedSave) && d && !d.ironman_dead && (!d.cleared || d.stage === 5) && ((d.stage || 1) > 1 || (d.bells_hung || 0) > 0 || d.town?.log?.includes('f003:'))) { $('b-continue').style.display = ''; $('b-continue').textContent = T('intro.continue', { n: RANK[d.stage] || 1 }); }
    $('intro').classList.add('on');
  })();
  // 開場預熱：著色器先編好再開始畫；貼圖一幀上傳一張；玩家還在看開場說明時，把隘口與巢穴也先建好
  const rest = (ms = 0) => new Promise(r => setTimeout(r, ms)), nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));
  const compile = () => { const t = TIERS[tierName].pipeline === 'phone' && phone && !STEPS[stepNow].direct ? phone.targets.main : null, tone = renderer.toneMapping; if (t) { renderer.setRenderTarget(t); renderer.toneMapping = THREE.NoToneMapping; } let p; try { p = renderer.compileAsync(scene, camera); } catch { p = null; } renderer.setRenderTarget(null); renderer.toneMapping = tone; return Promise.race([p, rest(5000)]).catch(() => { }); };
  async function warmUp() {
    canvas.style.opacity = 0; canvas.style.transition = 'opacity .7s'; updateWorldFx(0); updateCamera(1); if (TIERS[tierName].pipeline !== true) await compile();
    requestAnimationFrame(frame); await nextFrame(); await nextFrame(); if (!G.playing) P.h.g.visible = vm.visible = false; canvas.style.opacity = 1; // 開場只看風景，開始後主角與手上的劍才出現
    await Promise.race([FL.texturesReady(), rest(15000)]); for (const t of FL.textureStatus().list) { try { renderer.initTexture(t); } catch { } await nextFrame(); }
    FW.bakeFar(renderer, scene); await nextFrame();
    for (const id of ['pass', 'nest']) { await rest(500); if (G.playing || PRE[id] || document.hidden) break; makeZone(id); await nextFrame(); if (TIERS[tierName].pipeline !== true) await compile(); }
    await rest(400); if (!G.playing && !document.hidden) beat.skip = 13;
  }
  warmUp().catch((e) => { console.error(e); canvas.style.opacity = 1; });
}
