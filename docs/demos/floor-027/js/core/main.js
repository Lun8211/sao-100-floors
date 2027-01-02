// Floor 27 core: third-person free-roam 3D world for Ronbaru and the Dragon-Sleep Valley.
import * as THREE from 'three';

// Shared systems (docs/shared). Static imports: a missing module is a hard error, never silently skipped.
import { AincradSky, loadSkyData } from '../../../../shared/sky/sky-render.js';
import { AincradClock, validatePreset } from '../../../../shared/sky/sky-core.js';
import { createNearWeather } from '../../../../shared/near-weather/near-weather.mjs';
import { createSkySource } from '../../../../shared/near-weather/sky-source.mjs';
import { createFollowCamera } from '../../../../shared/camera/follow-camera.js';
import { createSeeThrough } from '../../../../shared/camera/see-through.js';
import { createInteractTargets } from '../../../../shared/interact/target.js';
import { createActionBridge } from '../../../../shared/aincrad-hud/action-bridge.js';
import { createTouchHud } from '../../../../shared/aincrad-hud/hud.js';
import { mountDesktop } from '../../../../shared/desktop-input/desktop.mjs';
import { createSettings } from '../../../../shared/desktop-input/settings.mjs';
import { createMenu, settingsPanel, syncSettings, paintVolume } from '../../../../shared/aincrad-ui/menu.js';
import { createFeel, hitStop, browserVibrate } from '../../../../shared/feel/feel.js';
import { createDynres, enabled as dynresEnabled } from '../../../../shared/dynres/dynres.js';
import { launchLinkStartLogin } from '../../../../shared/link-start-login.js';
import { createUiSkin } from '../../../../shared/ui-skin/skin.js';
import { createWallView } from '../../../../shared/camera/wall-view.js';
import { createBossBar, barView } from '../../../../shared/status-hud/boss-bar.js';
import { createPantongFx } from '../visuals/boss-shared-fx.js';

import { ZONES, ZONE_BY_ID, VIEWS, getTerrainHeight, zoneAt, creekCenter, BRIDGES } from './zones.js';
import { CollisionWorld } from './collision.js';
import { buildWorld, installSnowPines, installAlpineChalets, createAlpineBirds } from './world.js';
import { loadHero, loadFloorModels, loadSnowPineTemplates, loadAlpineChaletTemplates, replaceLandmark, prepareBudgetModel, prepareBudgetSkinnedModel, countObjectTris, downscaleObjectMaps, simplifyGeometryQEM } from './assets.js';
import { createAudio } from './audio.js';
import { createSaveStore } from './save.js';
import { loadContent, updateContent, loadVisuals } from './content-bridge.js';

const params = new URLSearchParams(location.search);
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// Snow-night look is ON by default (kept from the previous build). ?snow=0 turns it off.
const SNOW_DEFAULT = params.get('snow') !== '0';

const SKY_PRESET = {
  id: 'floor-027',
  floor: 27,
  name: { zh: '第 27 層・龍眠溪谷雪夜', en: 'Floor 27 · Dragon-Sleep Valley snow night' },
  time: { lock: SNOW_DEFAULT ? 'night' : 'day' },
  dome: { heightM: 380, seams: 0.25 },
  atmosphere: {
    turbidity: 2.6, rayleigh: 1.15, exposure: 1.02, tint: SNOW_DEFAULT ? '#dcebff' : '#e6f3ff',
    gradient: {
      mix: 0.65,
      night: { zenith: '#0b1e38', horizon: '#2a4d74' },
      dusk: { zenith: '#1d3658', horizon: '#5a7898' },
      day: { zenith: '#4c86c6', horizon: '#c8dff2' },
    },
  },
  fog: { color: SNOW_DEFAULT ? '#284566' : '#8cb2d4', density: SNOW_DEFAULT ? 0.0056 : 0.0042, horizonHaze: 0.65 },
  clouds: { coverage: SNOW_DEFAULT ? 0.68 : 0.42, density: 0.95, speed: 1.0, altitudeM: 900, windDeg: 135, color: SNOW_DEFAULT ? '#a6c0dc' : '#eef6ff' },
  weather: { type: SNOW_DEFAULT ? 'snow' : 'clear', intensity: SNOW_DEFAULT ? 0.72 : 0 },
  stars: { brightness: 0.95, milkyWay: 0.52 },
};

async function boot() {
  const canvas = $('gl');
  const loading = $('loading');
  const setLoad = t => { const el = $('loadingText'); if (el) el.textContent = t; };

  // ---------- renderer / scene / camera ----------
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const isMobile = matchMedia('(pointer: coarse)').matches || innerWidth <= 850;
  const basePixelRatio = Math.min(window.devicePixelRatio || 1, isMobile ? 1.0 : 1.35);
  renderer.setPixelRatio(basePixelRatio);
  renderer.setSize(innerWidth, innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  // Visual benchmark: crisp luminous ACES Filmic exposure with clear cold-north / warm-town contrast
  renderer.toneMappingExposure = SNOW_DEFAULT ? 1.18 : 1.12;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(SNOW_DEFAULT ? 0x284566 : 0x8cb2d4, SNOW_DEFAULT ? 0.0056 : 0.0042);
  const camera = new THREE.PerspectiveCamera(54, innerWidth / innerHeight, 0.1, 900);

  const hemi = new THREE.HemisphereLight(SNOW_DEFAULT ? 0x8cb7e2 : 0x9ecbf2, SNOW_DEFAULT ? 0x334154 : 0x4b5c49, SNOW_DEFAULT ? 1.05 : 0.98);
  // Crisp moonlight snow bounce so shadows stay luminous blue-indigo instead of crushed black
  const nightFill = new THREE.AmbientLight(SNOW_DEFAULT ? 0x89add4 : 0xc4ddf5, SNOW_DEFAULT ? 0.62 : 0.34);
  scene.add(nightFill);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(SNOW_DEFAULT ? 0xd2e6ff : 0xfff3dc, SNOW_DEFAULT ? 1.72 : 2.15);
  sun.castShadow = true;
  sun.shadow.mapSize.set(isMobile ? 512 : 1024, isMobile ? 512 : 1024);
  Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 220 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);

  // ---------- shared sky (S04) ----------
  setLoad('載入共用天空…');
  loadSkyData();
  const presetErrors = validatePreset(SKY_PRESET);
  if (presetErrors.length) console.warn('[floor027] sky preset:', presetErrors.join('; '));
  const skyPreset = structuredClone(SKY_PRESET);
  if (!SNOW_DEFAULT) skyPreset.weather = { type: 'clear', intensity: 0 };
  const sky = new AincradSky({ renderer, scene, camera, preset: skyPreset, quality: 'auto' });
  const clock = new AincradClock();
  if (params.has('time')) {
    const h = parseFloat(params.get('time'));
    if (Number.isFinite(h)) clock.setHours(h);
    else if (params.get('time') === 'night') clock.setHours(21.5);
    else if (params.get('time') === 'day') clock.setHours(12);
  }

  // ---------- world ----------
  setLoad('建造隆貝爾溪谷…');
  const collision = new CollisionWorld();
  const sight = createSeeThrough();
  const world = buildWorld({ scene, collision, sight, lowPower: isMobile });
  const birds = createAlpineBirds(world, { count: 9, lowPower: isMobile });

  // ---------- player ----------
  const player = {
    pos: new THREE.Vector3(0, 0, 14),
    yaw: Math.PI,            // facing -z? yaw is facing direction
    radius: 0.38,
    speed: 0,
    vy: 0,
    dodge: 0,
    dodgeDir: new THREE.Vector3(),
    hp: 7630, hpMax: 7630,
    attackCd: 0,
    parry: 0,
  };
  player.pos.y = getTerrainHeight(player.pos.x, player.pos.z);
  const playerRoot = new THREE.Group();
  playerRoot.name = 'player';
  scene.add(playerRoot);

  setLoad('載入主角 hero_kirito…');
  let hero = await loadHero({ lowPower: isMobile });
  let heroTime = 0;
  let heroWalkPhase = 0;
  let heroPoseSpeed = 0;
  let heroSkill = false;
  let heroAttackStarted = false;
  let heroAttackConsumed = false;
  function resetHeroAttack(skill = false) {
    heroSkill = skill;
    heroAttackStarted = false;
    heroAttackConsumed = false;
  }
  if (hero) {
    if (isMobile) downscaleObjectMaps(hero.group, 512);
    playerRoot.add(hero.group);
  } else {
    // Model file unavailable: simple visible stand-in so the world stays playable.
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 1.0, 4, 10), new THREE.MeshStandardMaterial({ color: 0x1d2329 }));
    body.position.y = 0.85;
    body.castShadow = true;
    playerRoot.add(body);
  }


/** Phone Gold triangle budget: quadric-simplify a loaded template in place, keeping UVs/normals. */
function simplifyTemplateForPhone(root, targetTris) {
  if (!root) return;
  const meshes = [];
  let total = 0;
  root.traverse(o => {
    if (!o.isMesh || !o.geometry) return;
    const g = o.geometry;
    const t = (g.index ? g.index.count : g.attributes.position.count) / 3;
    meshes.push({ mesh: o, tris: t });
    total += t;
  });
  if (total <= targetTris || !meshes.length) return;
  const ratio = targetTris / total;
  for (const { mesh, tris } of meshes) {
    const want = Math.max(60, Math.round(tris * ratio));
    if (want >= tris * 0.98) continue;
    const next = simplifyGeometryQEM(mesh.geometry, want);
    if (next && next !== mesh.geometry) mesh.geometry = next;
  }
}

  // ---------- external floor models ----------
  setLoad('載入樓層模型…');
  // Desktop Gold triangle budget: the upgraded watchtower / thermometry / dragon pillars are
  // 30k / 22k / 7.2k tris. Their _low LODs (9.7k / 7.1k / 2.5k) keep the same silhouette, so
  // desktop landmarks use them as well (phones already load every _low model).
  const models = await loadFloorModels({ scene, collision, lowPower: isMobile, lodIds: ['watchtower027', 'thermometry027', 'dragon_pillar027'] });
  // Three native alpha-cutout conifer variants (spruce / broad snow fir / windswept pine)
  // replace the procedural cone stacks. They are 116-156 tris each, so no runtime
  // decimation is needed; the _low LODs are instanced on both desktop and phone.
  const pineTemplates = await loadSnowPineTemplates({ low: true });
  const pineField = installSnowPines(world, pineTemplates, { sight, lowPower: isMobile, visualScale: 1.12 });
  const pineMeshes = pineField.meshes;
  const pineSnowMeshes = pineMeshes.filter(m => /^pines-v\d-snow$/.test(m.name));
  // Two Blender Alpine timber-and-stone pitched-roof chalet variants replace the old box houses.
  const chaletTemplates = await loadAlpineChaletTemplates({ low: isMobile });
  if (isMobile) for (const tpl of chaletTemplates) downscaleObjectMaps(tpl, 128);
  installAlpineChalets(world, chaletTemplates, { lowPower: isMobile });

  if (isMobile) {
    // Phone budget is 50k tris per view; the guild / plaza views hold the hero, 3-5 shared NPCs,
    // the bell pavilion, the bridge and the upgraded landmarks at once.
    simplifyTemplateForPhone(models.loaded.watchtower027, 4200);
    simplifyTemplateForPhone(models.loaded.thermometry027, 3200);
    simplifyTemplateForPhone(models.loaded.dragon_pillar027, 1300);
    simplifyTemplateForPhone(models.loaded.pavilion || models.loaded.vinish_pavilion, 3600);
    simplifyTemplateForPhone(models.loaded.bridge || models.loaded.vinish_bridge, 2600);
    if (hero?.group) simplifyTemplateForPhone(hero.group, 5200);
  }
  const wtTpl = models.loaded.watchtower027 || models.loaded.watchtower || models.loaded.vinish_watchtower;
  if (wtTpl && world.landmarks.watchtower) {
    replaceLandmark(world.landmarks.watchtower, wtTpl, { scale: 1.0 });
  }
  const thTpl = models.loaded.thermometry027;
  if (thTpl && world.landmarks.thermo) {
    replaceLandmark(world.landmarks.thermo, thTpl, { scale: 1.0, rotationY: Math.PI });
  }
  const pilTpl = models.loaded.dragon_pillar027;
  if (pilTpl) {
    // Monumental fractured stone pillars flanking the Dragon Slumber Corridor
    const xs = isMobile ? [124] : [118, 142];
    for (const px of xs) {
      for (const s of [-1, 1]) {
        const pz = s * 5.2;
        const pObj = pilTpl.clone(true);
        pObj.position.set(px, getTerrainHeight(px, pz), pz);
        pObj.rotation.y = s > 0 ? Math.PI : 0;
        pObj.name = 'dragon-pillar-' + px + '-' + s;
        scene.add(pObj);
      }
    }
  }
  const pavTpl = models.loaded.pavilion || models.loaded.vinish_pavilion;
  if (pavTpl && world.landmarks.plazaBell) {
    replaceLandmark(world.landmarks.plazaBell, pavTpl, { scale: 0.9 });
  }
  const brTpl = models.loaded.bridge || models.loaded.vinish_bridge;
  if (brTpl && world.landmarks.bridge0) {
    replaceLandmark(world.landmarks.bridge0, brTpl, { scale: 1.0, rotationY: Math.PI / 2 });
  }

  // ---------- state ----------
  const store = await createSaveStore({ onNotice: info => console.info('[floor027] save notice', info?.status ?? info) });
  const W = store.world;
  const state = {
    breathTime: W.breathTime || 0,
    cycle: W.cycle || 120,
    vibration: W.vibration || 0,
    heat: W.heat || 0,
    flags: { ...(W.flags || {}) },
    branch: W.branch ?? null,
    corridorStep: W.corridorStep || 0,
    bossHp: W.bossHp ?? 46667,
    bossMax: 46667,
    bossOn: false,
    ended: !!W.ended,
    snow: SNOW_DEFAULT,
    zone: ZONES[0],
    dialogOpen: false,
    menuOpen: false,
    hitstop: 0,
    lockOn: false,
  };
  if (Array.isArray(W.position) && W.position.length === 3 && W.position.every(Number.isFinite)) {
    player.pos.set(W.position[0], W.position[1], W.position[2]);
    player.pos.y = collision.groundHeight(player.pos.x, player.pos.z, player.pos.y + 1);
  } else if (Number.isFinite(W.legacyX)) {
    const lx = clamp((W.legacyX - 120) / 10, -10, 180);
    player.pos.set(lx, 0, 14);
    player.pos.y = getTerrainHeight(lx, 14);
  }

  const PHASES = [
    { id: 'inhale', name: '吸息', mult: 1.5 },
    { id: 'hold', name: '屏息', mult: 1 },
    { id: 'exhale', name: '呼息', mult: 0.5 },
    { id: 'stir', name: '餘震', mult: 1 },
  ];
  const phaseAt = () => PHASES[Math.floor((((state.breathTime % state.cycle) + state.cycle) % state.cycle) / (state.cycle / 4))];

  // ---------- audio ----------
  const audio = createAudio();
  const unlockAudio = () => audio.unlock();
  addEventListener('pointerdown', unlockAudio);
  addEventListener('keydown', unlockAudio);
  addEventListener('touchstart', unlockAudio, { passive: true });
  {
    const gy = x => getTerrainHeight(x, creekCenter(x)) + 0.6;
    for (const x of [0, 40, 80]) audio.addEmitter('stream-' + x, { sound: 'stream', position: { x, y: gy(x), z: creekCenter(x) }, loop: true, volume: 0.5, refDistance: 7 });
    const wt = ZONE_BY_ID.watchtower;
    audio.addEmitter('vigil-bells', { sound: 'bell', position: { x: wt.x, y: getTerrainHeight(wt.x, wt.z) + 8.6, z: wt.z + 2.7 }, loop: false, interval: 14, volume: 0.7, refDistance: 8 });
    audio.addEmitter('corridor-bell', { sound: 'bell', position: { x: 124, y: getTerrainHeight(124, 3.6) + 1.4, z: 3.6 }, loop: false, interval: 11, volume: 0.6, refDistance: 5 });
  }

  // ---------- feel (S32) ----------
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const feel = createFeel({ vibrate: browserVibrate(), reducedMotion: still.matches });
  still.addEventListener?.('change', e => feel.setReducedMotion(e.matches));

  // ---------- camera (S21) ----------
  const follow = createFollowCamera({
    distance: 5.4, height: 1.58,
    cast: (origin, dir, far) => collision.castCamera(origin, dir, far),
  });
  const cam = { yaw: 0, pitch: 0.16, distance: 5.4 };
  // Shared wall-view: when a wall pushes the camera in behind the hero, look less steeply down and widen the view
  // so the hero stays in the picture. Only while the arm is shortened; otherwise the camera is unchanged.
  const wallView = createWallView();
  let wallAdjust = null;
  let wallHeading = 0;
  let cinematic = null; // {position, target} when an acceptance view is locked

  // ---------- UI ----------
  const ui = {
    objective: $('objective'), zone: $('zoneName'), prompt: $('prompt'), dialog: $('dlg'),
    dlgName: $('dlgName'), dlgText: $('dlgText'), dlgBtns: $('dlgBtns'), toast: $('toast'),
    phase: $('phase'), vib: $('vnum'), heat: $('hnum'), vfill: $('vfill'), hfill: $('hfill'),
    bossWrap: $('bossWrap'), bossFill: $('bossfill'), bossHp: $('bossHp'), hp: $('php'), saveMsg: $('saveMsg'),
  };
  let toastTimer = 0;
  function toast(text, ms = 2200) {
    if (!ui.toast) return;
    ui.toast.textContent = text;
    ui.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => ui.toast.classList.remove('show'), ms);
  }
  function closeDialog() {
    state.dialogOpen = false;
    if (state.contentDialog && contentCtl?.closeDialogue) {
      state.contentDialog = false;
      contentCtl.closeDialogue();
    }
    ui.dialog.classList.remove('talking');
    input.reset('dialog');
    canvas.focus({ preventScroll: true });
  }
  function say(name, text, buttons) {
    state.dialogOpen = true;
    input.clear();
    ui.dialog.classList.add('talking');
    ui.dlgName.textContent = name;
    ui.dlgText.textContent = text;
    ui.dlgBtns.replaceChildren();
    for (const [label, fn] of (buttons && buttons.length ? buttons : [['關閉', closeDialog]])) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'us-answer';
      b.textContent = label;
      b.addEventListener('click', () => { audio.playSfx('ui', { volume: 0.5 }); fn(); });
      ui.dlgBtns.appendChild(b);
    }
  }

  // ---------- save ----------
  let activeContent = null;
  let questSaveTimer = null;
  function recordAutoSave(promise) {
    promise.then(res => {
      if (res?.ok === false) console.error('[floor027] autosave failed', res?.status, res?.reason);
    }, error => console.error('[floor027] autosave failed', error));
  }
  function scheduleQuestSave() {
    if (!activeContent || questSaveTimer !== null) return;
    questSaveTimer = setTimeout(() => {
      questSaveTimer = null;
      recordAutoSave(persist('auto'));
    }, 0);
  }
  async function persist(reason = 'manual') {
    if (questSaveTimer !== null) {
      clearTimeout(questSaveTimer);
      questSaveTimer = null;
    }
    const res = await store.write(n => {
      // Before content is restored, or when it is absent, keep the saved content.
      if (activeContent && typeof activeContent.save === 'function') {
        const data = activeContent.save();
        if (data && typeof data === 'object' && !Array.isArray(data)) n.content = data;
      }
      n.position = [player.pos.x, player.pos.y, player.pos.z];
      n.yaw = player.yaw;
      n.breathTime = state.breathTime;
      n.cycle = state.cycle;
      n.vibration = state.vibration;
      n.heat = state.heat;
      n.flags = { ...state.flags };
      n.branch = state.branch;
      n.corridorStep = state.corridorStep;
      n.bossHp = state.bossHp;
      n.ended = state.ended || !!n.ended;
      n.snow = state.snow;
    });
    const ok = res?.ok !== false;
    if (ui.saveMsg) ui.saveMsg.textContent = ok ? (reason === 'auto' ? '已自動存檔' : '已存入共用存檔') : ('存檔未寫入：' + (res?.status ?? 'unknown'));
    return res;
  }

  // ---------- interactions (S14) ----------
  const interactables = [];
  function addInteractable(def) {
    const item = {
      id: def.id,
      position: def.position instanceof THREE.Vector3 ? def.position : new THREE.Vector3(def.position[0], def.position[1] ?? 0, def.position[2]),
      range: def.range ?? 3.0,
      prompt: def.prompt ?? '互動',
      available: def.available ?? (() => true),
      use: def.use ?? (() => {}),
      object: def.object ?? null,
    };
    const i = interactables.findIndex(o => o.id === item.id);
    if (i >= 0) interactables[i] = item; else interactables.push(item);
    return item;
  }
  function removeInteractable(id) {
    const i = interactables.findIndex(o => o.id === id);
    if (i >= 0) interactables.splice(i, 1);
  }

  const input = { held: { forward: false, back: false, left: false, right: false, sprint: false }, clear() { for (const k of Object.keys(this.held)) this.held[k] = false; }, reset() { this.clear(); } };

  const modalOpen = () => state.dialogOpen || state.menuOpen || !ready.controls;
  const pick = createInteractTargets({ margin: 0.5, range: 3.0, blocked: modalOpen });

  // ---------- boss (placeholder; content module may replace behaviour) ----------
  const boss = {
    pos: new THREE.Vector3(180, 0, 0),
    group: new THREE.Group(),
    attackTimer: 3,
    telegraph: 0,
    hurt: 0,
    body: null,
  };
  boss.pos.y = getTerrainHeight(boss.pos.x, boss.pos.z);
  {
    const m = new THREE.MeshStandardMaterial({ color: 0x46514e, roughness: 0.85 });
    const body = new THREE.Mesh(new THREE.DodecahedronGeometry(3.2, 1), m);
    body.scale.set(1.25, 0.9, 1.5); body.position.y = 2.8; body.castShadow = true;
    const head = new THREE.Mesh(new THREE.DodecahedronGeometry(1.5, 0), m);
    head.position.set(0, 3.2, 4.2); head.castShadow = true;
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 8), new THREE.MeshStandardMaterial({ color: 0xffb347, emissive: 0xff8a2a, emissiveIntensity: 2 }));
    eye.position.set(0, 3.4, 5.4);
    boss.eye = eye;
    boss.group.add(body, head, eye);
    boss.group.position.copy(boss.pos);
    boss.group.name = 'boss-pantong';
    scene.add(boss.group);
    collision.addCylinder('boss-body', boss.pos.x, boss.pos.z, 3.6, boss.pos.y, 5);
  }

  // ---------- combat ----------
  function playerAttack() {
    if (modalOpen() || player.attackCd > 0 || state.ended) return 'rejected';
    if (contentCtl) {
      player.attackCd = 0.5;
      resetHeroAttack();
      audio.playSfx('swing', { volume: 0.6 });
      const res = contentCtl.playerAttack?.({ facing: player.yaw });
      visuals?.handleEvent?.({ type: 'skill', position: { x: player.pos.x, y: player.pos.y, z: player.pos.z }, trail: { yaw: player.yaw, color: 'kirito', radius: 1.7 } });
      if (res && res.hit !== false && (res.damage || res.hit)) { feel.landed({ heavy: !!res.heavy }); state.hitstop = hitStop({}) / 60; audio.playSfx('hit', { volume: 0.7 }); }
      return 'accepted';
    }
    player.attackCd = 0.5;
    resetHeroAttack();
    audio.playSfx('swing', { volume: 0.6 });
    const toBoss = new THREE.Vector3().subVectors(boss.pos, player.pos);
    const dist = Math.hypot(toBoss.x, toBoss.z);
    const facing = new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw));
    const inFront = dist < 0.01 || facing.dot(toBoss.clone().setY(0).normalize()) > 0.2;
    if (state.bossOn && !state.ended && dist < 7.5 && inFront) {
      const phase = phaseAt();
      const dmg = phase.id === 'hold' ? 1400 : 800;
      state.bossHp = Math.max(0, state.bossHp - dmg);
      state.vibration = Math.min(100, state.vibration + 6 * phase.mult);
      state.hitstop = hitStop({ base: 0 }) / 60;
      feel.landed({});
      boss.hurt = 0.15;
      audio.playAt('hit', boss.pos, { volume: 0.8 });
      spawnHitFx(boss.pos.clone().add(new THREE.Vector3(0, 3, 0)));
      content?.api?.onBossDamaged?.({ hp: state.bossHp, damage: dmg });
      if (state.bossHp <= 0) defeatBoss();
      return 'accepted';
    }
    return 'accepted';
  }
  function defeatBoss() {
    state.bossOn = false;
    state.ended = true;
    state.lockOn = false;
    boss.group.visible = false;
    feel.landed({ last: true });
    audio.bgm.stop({ fadeMs: 1600 });
    say('石門開啟', '磐瞳退回霧中。石門後巨影翻身——非戰鬥演出，巨龍不登場、不露全貌。守望交接完成。');
    store.markBossCleared();
    content?.api?.onBossDefeated?.();
  }
  function playerSkill() {
    if (modalOpen() || player.attackCd > 0 || state.ended) return 'rejected';
    if (contentCtl?.playerSkill) {
      player.attackCd = 0.7;
      resetHeroAttack(true);
      audio.playSfx('swing', { volume: 0.75 });
      const res = contentCtl.playerSkill({ facing: player.yaw });
      visuals?.handleEvent?.({ type: 'skill', position: { x: player.pos.x, y: player.pos.y, z: player.pos.z }, name: { zh: '水平四方斬', en: 'Horizontal Square' }, trail: { yaw: player.yaw, color: '#ffb347', radius: 2.2, life: 0.26 } });
      if (res && res.hit !== false && (res.damage || res.hit)) {
        feel.landed({ heavy: true });
        state.hitstop = hitStop({ heavy: true }) / 60;
        audio.playSfx('hit', { volume: 0.8 });
      }
      return 'accepted';
    }
    return playerAttack();
  }
  function triggerSwitch() {
    if (modalOpen() || state.ended) return 'rejected';
    if (contentCtl?.triggerSwitch) {
      const ok = contentCtl.triggerSwitch();
      if (ok) {
        audio.playSfx('lock', { volume: 0.65 });
        toast('Switch！隊友交接');
        visuals?.handleEvent?.({ type: 'switch', position: { x: player.pos.x, y: player.pos.y + 1.4, z: player.pos.z } });
      }
      return ok ? 'accepted' : 'rejected';
    }
    return 'unsupported';
  }
  function startDodge() {
    if (modalOpen() || player.dodge > 0) return 'rejected';
    player.dodge = 0.36;
    const f = moveVector();
    player.dodgeDir.copy(f.lengthSq() > 0 ? f : new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw)));
    contentCtl?.playerDodge?.();
    audio.playSfx('dodge', { volume: 0.6 });
    visuals?.handleEvent?.({ type: 'dodge', position: { x: player.pos.x, y: player.pos.y, z: player.pos.z } });
    return 'accepted';
  }
  function startParry() {
    if (modalOpen() || player.parry > 0) return 'rejected';
    player.parry = 0.18;
    contentCtl?.playerParry?.();
    audio.playSfx('parry', { volume: 0.5 });
    visuals?.handleEvent?.({ type: 'parried', position: { x: player.pos.x, y: player.pos.y + 1.2, z: player.pos.z } });
    return 'accepted';
  }

  const hitFx = [];
  function spawnHitFx(at) {
    const g = new THREE.BufferGeometry();
    const n = 18, arr = new Float32Array(n * 3), vel = [];
    for (let i = 0; i < n; i++) {
      arr[i * 3] = at.x; arr[i * 3 + 1] = at.y; arr[i * 3 + 2] = at.z;
      vel.push(new THREE.Vector3((Math.random() - 0.5) * 6, Math.random() * 4, (Math.random() - 0.5) * 6));
    }
    g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffd27a, size: 0.18, transparent: true, depthWrite: false }));
    scene.add(pts);
    hitFx.push({ pts, vel, life: 0.35 });
  }

  // ---------- default content (used when js/content is absent; content can replace) ----------
  const npcSpots = [];
  function placeholderNpc(id, name, x, z, color) {
    const g = new THREE.Group();
    const gy = getTerrainHeight(x, z);
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.9, 4, 8), new THREE.MeshStandardMaterial({ color, roughness: 0.8 }));
    body.position.y = 0.75; body.castShadow = true;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), new THREE.MeshStandardMaterial({ color: 0xe8c8a8 }));
    head.position.y = 1.55;
    g.add(body, head);
    g.position.set(x, gy, z);
    g.name = 'npc-' + id;
    scene.add(g);
    collision.addCylinder('npc-' + id, x, z, 0.36, gy, 1.8, { camera: false });
    npcSpots.push({ id, name, group: g });
    return g;
  }
  function objectiveText() {
    const f = state.flags;
    if (state.ended) return '守望交接完成（通關）';
    if (!f.breath) return '目標：守望台找沈守拙學讀呼吸';
    if (!f.heat) return '目標：測溫所找阿霧學熱計量';
    if (!f.survey) return '目標：溪谷巡查點巡查';
    if (!state.branch) return '目標：公會聯絡所找顧長夜三分支談判';
    if (!f.corridor) return state.corridorStep === 0 ? '目標：龍眠迴廊靜默鈴（先鈴）' : '目標：龍眠迴廊熱氣閥（後閥）';
    return '目標：擊敗磐瞳（屏息集火、看前搖閃避）';
  }

  let content = null;
  const useBuiltinContent = () => !content?.present || content.api?.useCoreContent === true;

  function registerBuiltinContent() {
    const npc = (id, name, x, z, color, lines, onTalk) => {
      placeholderNpc(id, name, x, z, color);
      let step = 0;
      addInteractable({
        id: 'npc-' + id, position: [x, 0, z], range: 3.2, prompt: '與' + name + '對話',
        use: () => {
          const text = lines[Math.min(step, lines.length - 1)];
          step = (step + 1) % lines.length;
          onTalk?.();
          say(name, text);
        },
      });
    };
    npc('shen', '沈守拙', 34, 24.5, 0x3f6b8a, ['先學讀呼吸：霧退是吸息、霧最靜是屏息、霧起溪燙是呼息。', '正式一輪 240 秒；這裡 demo 壓縮 120 秒，比例不變。'], () => { state.flags.breath = true; });
    npc('wu', '阿霧', 55, -21, 0x7a5a8a, ['熱計量 60 減速、100 燙傷。離開熱源 10 秒後才降，別貪。', '溫度曲線能預報相位，銀沙要在對的時機採。'], () => { if (state.flags.breath) state.flags.heat = true; });
    npc('bai', '白芷', 1, 11, 0xcfc6ae, ['信牆上都是旅人的紀錄。旅店 480／560 Col，物價看公約怎麼談。']);
    npc('tao', '陶銀紋', 0, -26, 0x8a4a2e, ['黑岩鋼武器 7,000–13,000 Col。採集時機看相位，別在吸息亂敲。']);
    npc('lu', '陸小舟', 84, 14, 0x3f7a5a, ['潛行路線貼著溪岸走，聽鈴比看霧準。']);
    npc('gu', '顧長夜', 14, -24, 0x3a3f5a, ['攻略供應需要黑岩鋼。靜默公約怎麼修訂，今天定案。'], () => {});
    // guild branch choice overrides Gu dialog
    removeInteractable('npc-gu');
    addInteractable({
      id: 'npc-gu', position: [14, 0, -24], range: 3.2, prompt: '與顧長夜對話',
      use: () => {
        if (!state.flags.survey) { say('顧長夜', '攻略供應需要黑岩鋼。先完成溪谷巡查，再來談靜默公約。'); return; }
        if (state.branch) { say('顧長夜', '分支 ' + state.branch + ' 已結案。前往龍眠迴廊。'); return; }
        say('顧長夜', '靜默公約怎麼修訂，今天定案。請選擇分支：', [
          ['A 守望優先', () => { state.branch = 'A'; closeDialog(); say('談判結案', '分支 A 已結案。前往龍眠迴廊。'); }],
          ['B 定額測繪', () => { state.branch = 'B'; closeDialog(); say('談判結案', '分支 B 已結案。前往龍眠迴廊。'); }],
          ['C 攻略優先', () => { state.branch = 'C'; state.vibration = 40; closeDialog(); say('談判結案', '分支 C 已結案。前往龍眠迴廊。'); }],
        ]);
      },
    });
    addInteractable({
      id: 'notice-board', position: [6, 0, 24], range: 3, prompt: '查看佈告欄',
      use: () => say('隆貝爾廣場佈告欄', '《溪水為什麼變燙》、《銀沙與黑岩》、《夜裡的守望鈴》、《沒有寄出的信》。'),
    });
    addInteractable({
      id: 'patrol-point', position: [90, 0, 22], range: 3.2, prompt: '巡查溪谷',
      available: () => !!state.flags.heat && !state.flags.survey,
      use: () => { state.flags.survey = true; say('溪谷巡查', '巡查完成：溪岸的霧與水溫紀錄已寫下。前往公會聯絡所。'); },
    });
    addInteractable({
      id: 'corridor-bell', position: [124, 0, 3.6], range: 3, prompt: '敲響靜默鈴',
      available: () => !!state.branch && state.corridorStep === 0 && !state.flags.corridor,
      use: () => { state.corridorStep = 1; audio.playAt('bell', { x: 124, y: 2, z: 3.6 }); say('靜默鈴', '先鈴。鈴聲落下後，前往熱氣閥。'); },
    });
    addInteractable({
      id: 'corridor-valve', position: [136, 0, -3.6], range: 3, prompt: '轉動熱氣閥',
      available: () => state.corridorStep === 1 && !state.flags.corridor,
      use: () => { state.corridorStep = 2; state.flags.corridor = true; say('熱氣閥', '後閥。石門後的守望台 Boss 房開啟。'); },
    });
  }

  // ---------- input: S08 desktop + touch HUD through one bridge ----------
  const ready = { controls: false };
  const dispatch = e => {
    if (e.id === 'world.interact') return pick.dispatch(e);
    const start = e.phase === 'start' || e.phase === 'press' || e.phase === 'fire' || e.phase === 'tap';
    const stop = e.phase === 'stop' || e.phase === 'release' || e.phase === 'end';
    switch (e.id) {
      case 'move.forward': case 'move.back': case 'move.left': case 'move.right': {
        const k = e.id.slice(5);
        if (stop) input.held[k] = false; else if (!modalOpen()) input.held[k] = true;
        return 'accepted';
      }
      case 'move.sprint':
        if (e.phase === 'hold') { input.held.sprint = true; return 'accepted'; }
        if (stop) { input.held.sprint = false; return 'accepted'; }
        return startDodge();
      case 'move.jump':
        return 'unsupported';
      case 'camera.look':
        if (modalOpen() || cinematic) return 'rejected';
        cam.yaw -= (e.dx || 0) * 0.0042;
        cam.pitch = clamp(cam.pitch + (e.dy || 0) * 0.0032, -0.25, 1.15);
        return 'accepted';
      case 'camera.zoom':
        cam.distance = clamp(cam.distance + (e.delta || 0) * 0.004, 2.6, 9);
        follow.setOptions({ distance: cam.distance });
        return 'accepted';
      case 'camera.focus':
        cam.yaw = player.yaw + Math.PI;
        return 'accepted';
      case 'combat.attack':
        return start ? playerAttack() : 'accepted';
      case 'combat.skill':
        return start ? playerSkill() : 'accepted';
      case 'combat.switch':
        return start ? triggerSwitch() : 'accepted';
      case 'combat.parry':
        return start ? startParry() : 'accepted';
      case 'combat.lock':
        if (!state.bossOn) return 'rejected';
        state.lockOn = !state.lockOn;
        audio.playSfx('lock', { volume: 0.5 });
        return 'accepted';
      case 'ui.back':
        if (state.dialogOpen) { closeDialog(); return 'accepted'; }
        if (state.menuOpen) { closeMenu(); return 'accepted'; }
        openMenu();
        return 'accepted';
      default:
        return 'unsupported';
    }
  };
  const adapter = { dispatch, reset: () => input.clear() };
  const bridge = createActionBridge(adapter, { scheme: 'a' });
  const hud = createTouchHud({ bridge, root: document.body });
  hud.setSkills([{ id: 'combat.skill', label: ['劍技', 'Skill'] }, { id: 'combat.parry', label: ['彈反', 'Parry'] }, { id: 'combat.switch', label: ['切換', 'Switch'] }]);
  let removePrompt = null;
  pick.onChange(item => {
    removePrompt?.();
    removePrompt = item ? hud.registerInteract({ id: item.id, label: [item.prompt, item.prompt] }) : null;
    ui.prompt.textContent = item ? item.prompt + '（F）' : '';
    ui.prompt.classList.toggle('show', !!item);
  });
  const desktop = mountDesktop({
    canvas,
    adapter,
    bridge,
    floor: 27,
    snapshot: createSettings().snapshot(),
    active: () => ready.controls && !state.dialogOpen && !state.menuOpen && document.hasFocus(),
    getInteractTarget: pick.getInteractTarget,
    canUse: () => true,
    isGameFocus: el => !!el.closest?.('[data-game-hud]'),
    present: () => {},
    onError: err => console.error('[floor027] desktop input fault', err),
  });

  // keyboard fallback for arrows + Floor 27 combat hotkeys (Skill: 1/2/R, Switch: T, Parry: Q, Dodge: Space)
  // Plus Escape to close open dialogue (desktop.mjs is paused while state.dialogOpen is true).
  addEventListener('keydown', e => {
    if (e.code === 'Escape' && state.dialogOpen && !state.menuOpen) {
      e.preventDefault();
      closeDialog();
      return;
    }
    if (modalOpen() || e.target instanceof HTMLInputElement) return;
    if (e.code === 'ArrowUp') input.held.forward = true;
    if (e.code === 'ArrowDown') input.held.back = true;
    if (e.code === 'ArrowLeft') input.held.left = true;
    if (e.code === 'ArrowRight') input.held.right = true;
    if (!e.repeat) {
      if (e.code === 'KeyR' || e.code === 'Digit1' || e.code === 'Digit2') playerSkill();
      else if (e.code === 'KeyT') triggerSwitch();
      else if (e.code === 'KeyQ') startParry();
      else if (e.code === 'Space') startDodge();
    }
  });
  addEventListener('keyup', e => {
    if (e.code === 'ArrowUp') input.held.forward = false;
    if (e.code === 'ArrowDown') input.held.back = false;
    if (e.code === 'ArrowLeft') input.held.left = false;
    if (e.code === 'ArrowRight') input.held.right = false;
  });

  // ---------- aincrad-ui menu ----------
  const prefs = { quality: 'auto', show: false, skip: false, quiet: false, radar: true, muted: false, effects: 70, ambient: 50, snow: SNOW_DEFAULT };
  const dialog = $('menu');
  const menu = createMenu(dialog, { settings: ['設定', 'SYSTEM'], progress: ['進度', 'PROGRESS'] }, '27');
  // S54: two interface skins, remembered per floor (aincrad-ui.skin.v1.027). Snowfield accent for white, ice blue for holo.
  const uiSkin = createUiSkin({ floor: 27, accent: { white: '#3f86b5', holo: '#5bb8e8' }, lang: 'zh' });
  function openMenu(tab = 'settings') {
    state.menuOpen = true;
    input.clear();
    desktop.reset('menu');
    renderMenu(tab);
    if (!dialog.open) dialog.showModal();
  }
  function closeMenu() {
    state.menuOpen = false;
    if (dialog.open) dialog.close();
    canvas.focus({ preventScroll: true });
  }
  function renderMenu(tab) {
    if (tab === 'progress') {
      const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
      menu.render({ id: 'progress', html: '<section class="f27-progress"><p>目前區域：' + esc(state.zone.name) + '</p><p>' + esc(objectiveText()) + '</p><p><button type="button" data-action="f27-save">存檔</button></p><p id="menuSaveMsg"></p></section>' });
    } else {
      menu.render({ id: 'settings', html: uiSkin.control() + settingsPanel(prefs) + '<section class="f27-progress"><button type="button" data-action="toggle-snow" aria-pressed="' + prefs.snow + '">雪景：' + (prefs.snow ? '開' : '關') + '</button></section>' });
      syncSettings(dialog, prefs);
    }
  }
  dialog.addEventListener('click', e => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const a = btn.dataset.action;
    if (a === 'close' || a === 'back') closeMenu();
    else if (a === 'settings' || a === 'progress') renderMenu(a);
    else if (a.startsWith('quality-')) { prefs.quality = a.slice(8); applyQuality(); syncSettings(dialog, prefs); }
    else if (a.startsWith('toggle-')) {
      const k = a.slice(7);
      prefs[k] = !prefs[k];
      if (k === 'quiet') { document.body.classList.toggle('still', prefs.quiet); feel.setReducedMotion(prefs.quiet || still.matches); }
      if (k === 'muted') audio.setMuted(prefs.muted);
      if (k === 'snow') setSnow(prefs.snow);
      renderMenu('settings');
    } else if (a === 'f27-save') persist('manual');
    else if (a === 'home') location.href = '../../index.html';
  });
  dialog.addEventListener('input', e => {
    if (e.target.matches('input[type=range]')) paintVolume(e.target);
  });
  dialog.addEventListener('change', e => {
    const k = e.target.dataset?.level;
    if (!k) return;
    prefs[k] = Number(e.target.value);
    audio.setVolumes({ ambient: prefs.ambient / 100, effects: prefs.effects / 100 });
  });
  dialog.addEventListener('close', () => { state.menuOpen = false; });
  $('menuBtn')?.addEventListener('click', () => openMenu());

  function applyQuality() {
    const q = prefs.quality;
    renderer.shadowMap.enabled = q !== 'smooth';
    sun.shadow.mapSize.set(q === 'detail' ? 4096 : 2048, q === 'detail' ? 4096 : 2048);
  }

  // near-field weather (S04 near-weather), follows shared sky; snow forced on by default
  const nearWeather = createNearWeather({
    scene, camera, renderer,
    source: createSkySource(sky),
    type: state.snow ? 'snow' : 'clear',
    intensity: state.snow ? 0.85 : 0,
  });
  let visuals = null;
  function setSnow(on) {
    state.snow = !!on;
    prefs.snow = state.snow;
    nearWeather.setOptions(state.snow
      ? { source: createSkySource(sky), type: 'snow', intensity: 0.85 }
      : { source: null, type: 'clear', intensity: 0 });
    renderer.toneMappingExposure = state.snow ? 1.18 : 1.12;
    $('snowBtn')?.setAttribute('aria-pressed', String(state.snow));
    if ($('snowBtn')) $('snowBtn').textContent = state.snow ? '雪景：開' : '雪景：關';
    // Snow caps & roof snow live on their own meshes, so turning snow off reveals clean green conifers & slate roofs.
    for (const mesh of pineSnowMeshes) mesh.visible = state.snow;
    for (const mesh of world.snowStaticMeshes || []) mesh.visible = state.snow;
    if (visuals?.pbr?.setSnowMode) visuals.pbr.setSnowMode(state.snow);
  }
  $('snowBtn')?.addEventListener('click', () => setSnow(!state.snow));
  setSnow(state.snow);

  // ---------- dynamic resolution (S25) ----------
  const dynres = createDynres({
    on: dynresEnabled(params.get('dynres')),
    apply: scale => { renderer.setPixelRatio(basePixelRatio * scale); renderer.setSize(innerWidth, innerHeight); },
  });

  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  });

  // ---------- content module ----------
  const listeners = new Map();
  // Layout handed to js/content so its NPCs, quest objects and monsters sit in this world.
  const CONTENT_ZONES = [
    { id: 'town', safe: true, x: 16, z: 4, r: 46 },
    { id: 'shoal', safe: false, x: 88, z: 4, r: 22 },
    { id: 'pine', safe: false, x: 70, z: 44, r: 18 },
    { id: 'silver', safe: false, x: 96, z: -30, r: 18 },
    { id: 'blackrock', safe: false, x: 108, z: -44, r: 14 },
    { id: 'mistwall', safe: false, x: 112, z: 0, r: 8 },
    { id: 'hut', safe: false, x: 100, z: 40, r: 10 },
    { id: 'corridor', safe: false, x: 130, z: 0, r: 16 },
    { id: 'arena', safe: false, x: 174, z: 0, r: 23 },
  ];
  const CONTENT_NPCS = {
    shen: { x: 34, z: 24.5 }, awu: { x: 55, z: -21 }, tao: { x: -3.2, z: -22.2 },
    bai: { x: 1, z: 11 }, lu: { x: 20, z: -24 }, gu: { x: 14, z: -24 },
  };
  const CONTENT_OBJECTS = {
    bulletin: { x: 2.2, z: 27.6 }, record_chart: { x: 53, z: -20 }, record_log: { x: 31, z: 25 },
    record_ledger: { x: 8, z: -22 }, letter_wall: { x: -8.6, z: 14.2 },
    shoal_survey: { x: 90, z: 22 }, pine_watch: { x: 70, z: 44 }, silver_sand: { x: 96, z: -30 },
    blackrock_ore: { x: 108, z: -44 }, measure_pine: { x: 66, z: 40 }, creek_measure: { x: 60, z: -8 },
    hot_pipe: { x: 104, z: -40 }, hot_pool: { x: 106, z: -46 }, mist_wall: { x: 112, z: 0 },
    hunter_hut: { x: 100, z: 40 }, corridor_bell: { x: 124, z: 3.6 }, corridor_vent: { x: 136, z: -3.6 },
    boss_gate: { x: 150, z: 0 },
  };
  const CONTENT_SPAWNS = [
    { species: 'mistFrog', zone: 'shoal', x: 80, z: -4 }, { species: 'mistFrog', zone: 'shoal', x: 94, z: -6 },
    { species: 'creekLizard', zone: 'shoal', x: 86, z: 8 }, { species: 'creekLizard', zone: 'silver', x: 96, z: -30 },
    { species: 'pineOwl', zone: 'pine', x: 70, z: 44 }, { species: 'miningGolem', zone: 'blackrock', x: 108, z: -44 },
    { species: 'mistGuardian', zone: 'corridor', x: 128, z: 0 }, { species: 'valveGuardian', zone: 'corridor', x: 138, z: 2 },
  ];
  const contentModelCache = new Map();
  const animatedTexCache = new Map();
  const ANIMATED_NPC_IDS = new Set(['npc_swordsman_corin', 'npc_blacksmith_marla']);
  const LOW_SHARED_REWRITE = {
    'monster_reedshade_wolf.glb': 'monster_reedshade_wolf_low.glb',
  };
  async function loadContentModel(id, path) {
    const { getSmartGltfLoader } = await import('../../../../shared/models/rig-loader.js');
    let chosenPath = path;
    for (const [fullName, lowName] of Object.entries(LOW_SHARED_REWRITE)) {
      if (chosenPath.endsWith(fullName)) chosenPath = chosenPath.slice(0, -fullName.length) + lowName;
    }
    const isMonster = /\/monsters\//.test(chosenPath);
    const isNpc = /\/npcs\//.test(chosenPath);
    const url = new URL(chosenPath, new URL('../../', import.meta.url)).href;

    // Animated shared NPCs (Corin / Marla): load each instance with its own Skeleton + AnimationClips
    // so AnimationMixer drives Idle / Talk / Walk / Wave independently, while sharing textures.
    if (ANIMATED_NPC_IDS.has(id)) {
      const targetTris = isMobile ? 1050 : 3600;
      const gltf = await new Promise((res, rej) => getSmartGltfLoader().load(url, res, undefined, rej));
      const prepared = prepareBudgetSkinnedModel(gltf, { targetTris, targetHeight: 1.68, castShadow: !isMobile });
      if (!prepared) {
        console.error('[floor027] prepareBudgetSkinnedModel failed', id, chosenPath);
        return null;
      }
      downscaleObjectMaps(prepared.scene, isMobile ? 256 : 512);
      // Reuse decoded WebP texture instances per material/image name so texture VRAM is never duplicated.
      prepared.scene.traverse((o) => {
        if (!o.isMesh || !o.material) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          for (const slot of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap']) {
            const tx = m[slot];
            if (!tx) continue;
            const key = url + '|' + (m.name || '') + '|' + slot;
            const existing = animatedTexCache.get(key);
            if (existing) {
              if (m[slot] !== existing) { tx.dispose?.(); m[slot] = existing; }
            } else {
              animatedTexCache.set(key, tx);
            }
          }
        }
      });
      return prepared;
    }

    // Shared NPC/monster GLBs are 45k–196k tris. Quadric-simplify into Gold budgets
    // so the real PBR characters stay readable instead of collapsing into blobs.
    const targetTris = isNpc ? (isMobile ? 1150 : 4400) : (isMonster ? (isMobile ? 1800 : 7200) : (isMobile ? 2200 : 8500));
    let cached = contentModelCache.get(url);
    if (!cached) {
      cached = new Promise((res, rej) => getSmartGltfLoader().load(url, g => res(g.scene), undefined, rej))
        .then(tpl => {
          const height = isNpc ? 1.72 : (isMonster ? 1.8 : 1.74);
          const prepared = prepareBudgetModel(tpl, { targetTris, targetHeight: isNpc ? height : 0, castShadow: !isMobile });
          if (!prepared) {
            console.error('[floor027] prepareBudgetModel failed', id, chosenPath);
            return null;
          }
          const tris = countObjectTris(prepared);
          if (tris > targetTris * 1.8) console.error('[floor027] model still over budget after decimate', id, tris, targetTris);
          // 1024px shared-character maps cost ~5.3 MB each on desktop; 512px keeps them readable in budget.
          downscaleObjectMaps(prepared, 512);
          return prepared;
        })
        .catch(err => {
          console.error('[floor027] content model load failed', id, chosenPath, err);
          throw err;
        });
      contentModelCache.set(url, cached);
    }
    const tpl = await cached;
    return tpl ? tpl.clone(true) : null;
  }
  const ctx = {
    version: 1,
    THREE, scene, camera, renderer,
    coreZones: ZONES,
    zoneById: ZONE_BY_ID,
    getTerrainHeight,
    collision,
    player: {
      get position() { return player.pos; },
      get yaw() { return player.yaw; },
      object: playerRoot,
      teleport(x, z, yaw) {
        player.pos.set(x, collision.groundHeight(x, z, Infinity), z);
        if (Number.isFinite(yaw)) player.yaw = yaw;
        follow.reset();
      },
    },
    state,
    interact: { add: addInteractable, remove: removeInteractable, list: () => interactables.slice() },
    audio: {
      playSfx: (n, o) => audio.playSfx(n, o),
      playAt: (n, p, o) => audio.playAt(n, p, o),
      addEmitter: (id, o) => audio.addEmitter(id, o),
      removeEmitter: id => audio.removeEmitter(id),
      playBgm: t => audio.playBgm(t),
    },
    feel: { landed: o => feel.landed(o), emit: n => feel.emit(n) },
    ui: { say, closeDialog, toast, setObjective: t => { ctx.ui.objectiveOverride = t; } },
    save: {
      get world() { return store.world; },
      write: patch => store.write(n => Object.assign(n, typeof patch === 'function' ? patch({ ...n }) : patch)),
      persist,
      setFlag: (k, v) => { state.flags[k] = v; return store.setFlag(k, v); },
      markBossCleared: () => store.markBossCleared(),
    },
    boss: {
      object: boss.group,
      position: boss.pos,
      get hp() { return state.bossHp; },
      setActive(on) { state.bossOn = !!on; ui.bossWrap.style.display = on ? 'block' : 'none'; },
    },
    models,
    terrainHeight: getTerrainHeight,
    playerSpawn: { x: 0, y: getTerrainHeight(0, 14), z: 14 },
    zones: CONTENT_ZONES,
    npcPositions: CONTENT_NPCS,
    objectPositions: CONTENT_OBJECTS,
    monsterSpawns: CONTENT_SPAWNS,
    loadModel: loadContentModel,
    useSharedNpcModels: true,
    isMobile,
    savedContent: store.savedContent,
    onEvent: type => {
      if (String(type).startsWith('quest:')) scheduleQuestSave();
    },
    applyAtmosphere: false,
    events: {
      on(name, fn) { if (!listeners.has(name)) listeners.set(name, new Set()); listeners.get(name).add(fn); return () => listeners.get(name).delete(fn); },
      emit(name, data) { for (const fn of listeners.get(name) ?? []) fn(data); },
    },
    sight,
  };
  setLoad('載入內容模組…');
  content = await loadContent(ctx);
  const contentCtl = content.kind === 'floor27' ? content.controller : null;
  activeContent = contentCtl;
  if (store.needsBossSync) {
    // Reconcile older saves that recorded a defeated boss but no shared progression.
    recordAutoSave(store.write());
  }
  if (contentCtl) {
    // Content owns NPCs, quest objects, monsters and the boss logic.
    boss.group.visible = false;
    collision.remove('boss-body');
    if (models.loaded.boss_pantong027 && contentCtl.boss?.boss) {
      const pb = contentCtl.boss.boss;
      for (const ch of pb.children) ch.visible = false;
      const bModel = models.loaded.boss_pantong027.clone(true);
      bModel.name = 'model-boss_pantong027';
      // Lift Pantong's stone albedo subtly so its carved silhouette reads boldly against the arena wall
      bModel.traverse(o => {
        if (!o.isMesh || !o.material) return;
        const m = o.material.clone();
        if (m.color && !/eye|glow|crystal/i.test(m.name || '')) {
          m.color.lerp(new THREE.Color(0x88a0b8), 0.28);
          if (m.emissive && m.emissiveIntensity < 0.2) {
            m.emissive.set(0x1f3042);
            m.emissiveIntensity = 0.22;
          }
        }
        o.material = m;
      });
      pb.add(bModel);
    }
    registerContentTargets(contentCtl);
  } else if (useBuiltinContent()) {
    registerBuiltinContent();
  }
  if (content.present) console.info('[floor027] content module initialised');

  function registerContentTargets(ctl) {
    const NPC_DISPLAY_NAMES = {
      shen: '沈守拙', awu: '阿霧', tao: '陶銀紋', bai: '白芷', lu: '陸小舟', gu: '顧長夜',
    };
    const q = ctl.quests;
    if (!q) return;
    const openFromContent = () => syncContentDialogue(ctl);
    for (const n of q.npcs ?? []) {
      const displayName = (n.name && n.name !== n.id) ? n.name : (NPC_DISPLAY_NAMES[n.id] ?? n.id);
      addInteractable({
        id: 'npc-' + n.id,
        position: [n.pos.x, 0, n.pos.z],
        range: 3.4,
        prompt: () => '與' + displayName + '對話',
        available: () => n.visible !== false,
        use: () => { ctl.interact(n.id); openFromContent(); },
      });
    }
    for (const o of q.objects ?? []) {
      addInteractable({
        id: 'obj-' + o.id,
        position: [o.x, 0, o.z],
        range: Math.max(2.6, o.r ?? 3),
        prompt: '調查',
        available: () => o.visible !== false,
        use: () => { ctl.interact(o.id); openFromContent(); },
      });
    }
  }

  function syncContentDialogue(ctl) {
    const d = ctl.quests?.dialogue;
    if (!d) { if (state.dialogOpen && state.contentDialog) closeDialog(); return; }
    state.contentDialog = true;
    const lines = Array.isArray(d.lines) ? d.lines.join('\n') : String(d.text ?? '');
    const buttons = (d.options ?? []).map(op => [op.label ?? op.id, () => {
      if (op.id === 'close') ctl.closeDialogue(); else ctl.choose(op.id);
      if (!ctl.quests?.dialogue) { state.contentDialog = false; closeDialog(); }
      else syncContentDialogue(ctl);
    }]);
    say(d.speakerName || d.speaker || '', lines, buttons);
  }

  // Teleport ring VFX pool (expanding glowing ring when fast-traveling from the bird's-eye map)
  const teleportRings = [];
  function spawnTeleportRing(x, z) {
    const gy = collision.groundHeight(x, z, Infinity) + 0.14;
    const ringGeo = new THREE.RingGeometry(0.65, 1.05, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x8be6ff, transparent: true, opacity: 0.95, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.set(x, gy, z);
    scene.add(ring);
    const pillarGeo = new THREE.CylinderGeometry(0.85, 1.15, 5.2, 20, 1, true);
    const pillarMat = new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0.38, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
    const pillar = new THREE.Mesh(pillarGeo, pillarMat);
    pillar.position.set(x, gy + 2.6, z);
    scene.add(pillar);
    teleportRings.push({ ring, pillar, life: 1.0 });
  }

  // ---------- optional visuals module ----------
  setLoad('載入視覺模組…');
  // Shared boss-fx (S49), physical parts only; see js/visuals/boss-shared-fx.js.
  const pantongFx = createPantongFx(THREE, scene, { phone: isMobile, calm: still.matches });
  // Shared boss bar (status-hud) with notches where 磐瞳 changes phase: 70% and 40% of its total HP.
  const sharedBossBar = createBossBar({ parent: document.body, ids: { bar: 'f027SharedBossBar' } });
  const BOSS_PHASE_MARKS = [0.7, 0.4];

  visuals = await loadVisuals({
    THREE, scene, camera, renderer,
    player: playerRoot,
    playerObject: hero ? hero.group : playerRoot,
    getTerrainHeight,
    lamps: world.lampAnchors,
    lang: 'zh-TW',
    snow: state.snow,
    // Floor 74 SAO HUD + wet-cobble PBR enabled by default (legacy #hudLeft docked cleanly below .f027v-tl)
    modules: { pbr: true, vfx: true, hud: params.get('vhud') !== '0' },
    pbr: { lamps: world.lampAnchors, sky: false, canopy: !isMobile, heroLight: true, heroLightOptions: { fillIntensity: 1.12, rimIntensity: 2.35 }, lightPool: !isMobile, applyAtmosphere: false, snowLayers: state.snow, mobile: isMobile },
    hud: {
      keyboard: true,
      cameraKeys: false,
      onSkillTrigger: (_skill, id) => {
        if (id === 'attack') playerAttack();
        else if (id === 'main' || id === 'dash') playerSkill();
        else if (id === 'guard') startParry();
        else if (id === 'dodge') startDodge();
      },
      onCameraPreset: preset => {
        if (preset?.pos || preset?.position) setView({ camera: { position: preset.pos ?? preset.position, target: preset.target } });
        else if (preset?.view) setView(preset.view);
      },
      onTeleport: point => {
        const x = point?.tx ?? point?.x ?? point?.position?.[0], z = point?.tz ?? point?.z ?? point?.position?.[2];
        if (Number.isFinite(x) && Number.isFinite(z)) {
          audio.playSfx('lock', { volume: 0.55 });
          ctx.player.teleport(x, z);
          spawnTeleportRing(x, z);
        }
      },
    },
  });
    // Subtle anime-style silhouette rim lift on NPCs & field monsters so they pop cleanly against the PBR snow town
  const nRootInit = scene.getObjectByName('floor27-content-npcs-quests');
  if (nRootInit) {
    nRootInit.traverse(o => {
      if (!o.isMesh || !o.material || !o.parent || !String(o.parent.name || '').startsWith('model-')) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (!m.emissive) continue;
        m.emissive.set(0x2d4b6e);
        m.emissiveIntensity = Math.max(m.emissiveIntensity || 0, 0.24);
      }
    });
  }
  const mRootInit = scene.getObjectByName('floor27-content-monsters');
  if (mRootInit) {
    mRootInit.traverse(o => {
      if (!o.isMesh || !o.material) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (!m.emissive || m.emissiveIntensity >= 0.22) continue;
        m.emissive.set(0x1f334a);
        m.emissiveIntensity = 0.22;
      }
    });
  }
  if (visuals?.pbr?.applyCobbleTo && world.terrain) visuals.pbr.applyCobbleTo(world.terrain);
  if (visuals?.pbr?.setSnowMode) visuals.pbr.setSnowMode(state.snow);
  if (visuals?.pbr) {
    scene.traverse(obj => {
      if (!obj.isMesh || !obj.material) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m === world.mats?.roof && visuals.pbr.materials?.roofSnow) obj.material = visuals.pbr.materials.roofSnow;
        if (m === world.mats?.window && visuals.pbr.materials?.warmWindow) obj.material = visuals.pbr.materials.warmWindow;
      }
    });
  }
  if (visuals) console.info('[floor027] visuals module initialised');

  // ---------- shader background precompile ----------
  setLoad('預編譯著色器…');
  sky.setEnvironment?.(true);
  await renderer.compileAsync(scene, camera);
  await sky.precompile();
  {
    // four-direction offscreen warm-up so the first turn does not hitch
    const rt = new THREE.WebGLRenderTarget(64, 64);
    const probe = camera.clone();
    for (let i = 0; i < 4; i++) {
      probe.rotation.set(0, (i * Math.PI) / 2, 0);
      renderer.setRenderTarget(rt);
      renderer.render(scene, probe);
    }
    renderer.setRenderTarget(null);
    rt.dispose();
  }

  // ---------- acceptance hook ----------
  const views = { ...VIEWS, 'boss-room': VIEWS.boss };
  let bossPreviewOn = false;
  function setBossPreview(show) {
    const pb = contentCtl?.boss?.boss;
    if (!pb || contentCtl.boss.active) return;
    bossPreviewOn = !!show;
    pb.visible = bossPreviewOn;
    if (bossPreviewOn) {
      const bx = 174, bz = -10.35;
      pb.position.set(bx, getTerrainHeight(bx, bz), bz);
      pb.rotation.y = -0.52;
      pb.scale.setScalar(1);
    }
  }
  async function setView(view = {}) {
    const viewName = typeof view === 'string' ? view : (view?.name ?? '');
    const isBossView = viewName === 'boss' || viewName === 'boss-room';
    const named = isBossView
      ? views.boss
      : (typeof view === 'string' ? views[view] : (view.camera ?? views[viewName] ?? null));
    if (!named) { cinematic = null; setBossPreview(false); return false; }
    setBossPreview(isBossView);
    const p = named.position, t = named.target;
    cinematic = {
      position: p ? new THREE.Vector3(p[0], p[1], p[2]) : camera.position.clone(),
      target: t ? new THREE.Vector3(t[0], t[1], t[2]) : new THREE.Vector3(),
    };
    camera.position.copy(cinematic.position);
    camera.lookAt(cinematic.target);
    camera.updateMatrixWorld();
    if (hero) hero.setLod(camera.position.distanceTo(player.pos) > 18 ? 'low' : 'high');
    return true;
  }
  window.__demo = {
    renderer, scene, camera, setView,
    clearView() { cinematic = null; setBossPreview(false); follow.reset(); },
    views: Object.keys(views),
    player: playerRoot,
    getTerrainHeight,
    zones: ZONES,
    state,
    collision,
    sky,
    nearWeather,
    audio,
    ready: true,
    visuals,
  };
  if (params.has('view')) setView(params.get('view'));

  loading?.classList.add('done');
  setTimeout(() => loading?.remove(), 600);

  // LINK START login (skipped for automated browsers and ?nolinkstart)
  if (!params.has('nolinkstart') && !params.has('shot') && !navigator.webdriver) {
    await launchLinkStartLogin({ floorNumber: 27, floorTitle: '龍眠溪谷與隆貝爾', allowCustomId: true, muted: true });
  }
  ready.controls = true;
  canvas.focus({ preventScroll: true });
  audio.playBgm('town');
  if (!params.has('shot') && visuals?.hud?.showZoneBanner) {
    visuals.hud.showZoneBanner(state.zone);
  }

  // ---------- loop ----------
  const moveDir = new THREE.Vector3();
  function moveVector() {
    const f = (input.held.forward ? 1 : 0) - (input.held.back ? 1 : 0);
    const s = (input.held.right ? 1 : 0) - (input.held.left ? 1 : 0);
    // camera forward on XZ: camera sits at +dir(yaw) from player, so forward is -dir
    const fx = -Math.sin(cam.yaw), fz = -Math.cos(cam.yaw);
    const rx = -fz, rz = fx;
    moveDir.set(fx * f + rx * s, 0, fz * f + rz * s);
    if (moveDir.lengthSq() > 1) moveDir.normalize();
    return moveDir;
  }

  function applyContentHud(h) {
    if (h.breath?.phaseName || h.breath?.phase) ui.phase.textContent = h.breath.phaseName ?? h.breath.phase;
    if (h.meters) {
      state.vibration = h.meters.vibration?.value ?? state.vibration;
      state.heat = h.meters.heat?.value ?? state.heat;
    }
    if (h.trackedObjective?.objective) ctx.ui.objectiveOverride = h.trackedObjective.objective;
    if (h.zone?.name) ui.zone.textContent = h.zone.name;
    if (h.boss && Number.isFinite(h.boss.hp)) {
      ui.bossWrap.style.display = 'block';
      const mx = h.boss.maxHp ?? h.boss.hpMax ?? state.bossMax;
      ui.bossFill.style.width = (100 * h.boss.hp / mx) + '%';
      ui.bossHp.textContent = Math.ceil(h.boss.hp) + ' / ' + Math.ceil(mx);
    }
    if (contentCtl && h.dialogue && !state.dialogOpen) syncContentDialogue(contentCtl);
  }

  // Sync chalet snow_cap visibility right after installAlpineChalets registered them.
  for (const mesh of world.snowStaticMeshes || []) mesh.visible = state.snow;

  let ridgeMesh = null;
  let ridgeFarMesh = null;
  world.root.traverse(o => {
    if (o.name === 'distant-alpine-ridge') ridgeMesh = o;
    else if (o.name === 'distant-alpine-ridge-far') ridgeFarMesh = o;
  });
  const canopyShell = () => visuals?.pbr?.canopy?.getObjectByName?.('f027_canopy_shell') || null;
  let last = performance.now();
  let autoSave = 0;
  let lastZone = null;
  const clockDt = { v: 0 };

  function updateBoss(dt) {
    const bz = ZONE_BY_ID.boss;
    const inArena = Math.hypot(player.pos.x - bz.x, player.pos.z - bz.z) < bz.r + 2;
    if (!state.ended && state.flags.corridor && inArena && !state.bossOn) {
      state.bossOn = true;
      ui.bossWrap.style.display = 'block';
      audio.playAt('boss', boss.pos, { volume: 0.8 });
    }
    if (state.bossOn && !inArena && Math.hypot(player.pos.x - bz.x, player.pos.z - bz.z) > bz.r + 10) state.bossOn = false;
    ui.bossWrap.style.display = 'none';
    if (!state.bossOn || state.ended) return;
    boss.attackTimer -= dt;
    if (boss.telegraph > 0) {
      boss.telegraph -= dt;
      boss.eye.material.emissiveIntensity = 2 + 4 * Math.abs(Math.sin(performance.now() * 0.02));
      if (boss.telegraph <= 0) {
        const dist = Math.hypot(player.pos.x - boss.pos.x, player.pos.z - boss.pos.z);
        boss.eye.material.emissiveIntensity = 2;
        if (dist < 9 && player.dodge <= 0.12) {
          if (player.parry > 0) { feel.emit('guard'); audio.playAt('parry', player.pos); }
          else {
            player.hp = Math.max(0, player.hp - 620);
            feel.emit('hurt');
            audio.playAt('hit', player.pos);
            if (player.hp <= 0) {
              player.hp = player.hpMax;
              state.bossHp = state.bossMax;
              say('倒下', '你被磐瞳擊倒。已回到 Boss 房入口，可再次挑戰。');
              ctx.player.teleport(152, 0, Math.PI / 2);
            }
          }
        }
        boss.attackTimer = 2.6 + Math.random() * 1.2;
      }
    } else if (boss.attackTimer <= 0.8 && boss.attackTimer > 0) {
      boss.telegraph = 0.8;
    }
    if (boss.hurt > 0) { boss.hurt -= dt; boss.group.scale.setScalar(1 + boss.hurt * 0.3); } else boss.group.scale.setScalar(1);
    // face player
    boss.group.rotation.y = Math.atan2(player.pos.x - boss.pos.x, player.pos.z - boss.pos.z);
    ui.bossFill.style.width = (100 * state.bossHp / state.bossMax) + '%';
    ui.bossHp.textContent = Math.ceil(state.bossHp) + ' / ' + state.bossMax;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const rawMs = now - last;
    last = now;
    let dt = Math.min(0.05, Math.max(0, rawMs / 1000));
    dynres.sample(now, rawMs);
    desktop.tick();

    if (state.hitstop > 0) { state.hitstop -= dt; dt = 0; }
    const frozen = state.dialogOpen || state.menuOpen;
    const simDt = frozen ? 0 : dt;

    // breath + meters
    if (simDt > 0 && !state.ended) {
      state.breathTime += simDt;
      const phase = phaseAt();
      const zn = zoneAt(player.pos.x, player.pos.z);
      if (!zn.safe) {
        const moving = input.held.forward || input.held.back || input.held.left || input.held.right;
        if (moving) state.vibration = Math.min(100, state.vibration + simDt * 0.6 * phase.mult);
        else state.vibration = Math.max(0, state.vibration - simDt * 1.2);
        const cd = Math.abs(player.pos.z - creekCenter(player.pos.x));
        if (phase.id === 'exhale' && cd < 7) state.heat = Math.min(100, state.heat + 4 * simDt);
        else state.heat = Math.max(0, state.heat - 2 * simDt);
      }
    }

    // movement
    player.attackCd = Math.max(0, player.attackCd - simDt);
    player.parry = Math.max(0, player.parry - simDt);
    let speedNow = 0;
    if (simDt > 0) {
      const mv = moveVector();
      const slow = state.heat >= 60 ? 0.6 : 1;
      const run = input.held.sprint ? 7.2 : 4.4;
      if (player.dodge > 0) {
        player.dodge -= simDt;
        collision.moveCircle(player.pos, player.dodgeDir.x * 9.5 * simDt, player.dodgeDir.z * 9.5 * simDt, player.radius);
        speedNow = 9.5;
      } else if (mv.lengthSq() > 0.0001) {
        const sp = run * slow * Math.min(1, mv.length());
        collision.moveCircle(player.pos, mv.x * sp * simDt, mv.z * sp * simDt, player.radius);
        const targetYaw = Math.atan2(mv.x, mv.z);
        let dy = targetYaw - player.yaw;
        dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        player.yaw += dy * Math.min(1, simDt * 12);
        speedNow = sp;
      }
      const ground = collision.groundHeight(player.pos.x, player.pos.z, player.pos.y);
      player.pos.y += (ground - player.pos.y) * Math.min(1, simDt * 18);
    }
    player.speed = speedNow;
    playerRoot.position.copy(player.pos);
    playerRoot.rotation.y = player.yaw;
    if (hero) {
      // Hold the current locomotion state while dialogue, menus, or hitstop pause the simulation.
      if (simDt > 0) {
        // Kirito rig: Walk >= 0.06, Run >= 0.48, Sprint >= 0.96. Avoid the hunched Sprint clip.
        if (speedNow <= 0.1) heroPoseSpeed = 0;
        else if (input.held.sprint || player.dodge > 0 || speedNow > 4.4 + 1e-6) heroPoseSpeed = 0.76;
        else heroPoseSpeed = 0.35;
        heroTime += simDt;
        if (heroPoseSpeed > 0) {
          heroWalkPhase = (heroWalkPhase + simDt * Math.PI * 2 / (heroPoseSpeed >= 0.48 ? 0.75 : 1.0)) % (Math.PI * 2);
        }
      }
      let attackType = 'none';
      if (player.parry > 0) attackType = 'parry';
      else if (player.dodge > 0) attackType = 'dodge';
      else if (player.attackCd > 0.25 && !heroAttackConsumed) attackType = heroSkill ? 'skill' : 'attack';
      if (attackType === 'attack' || attackType === 'skill') heroAttackStarted = true;
      else if ((attackType === 'parry' || attackType === 'dodge') && heroAttackStarted) {
        // Do not replay an attack that was interrupted by a parry or dodge.
        heroAttackConsumed = true;
      }
      hero.update(simDt, {
        dt: simDt,
        speed: heroPoseSpeed,
        walkPhase: heroWalkPhase,
        time: heroTime,
        combatReady: Boolean(state.bossOn || player.attackCd > 0),
        attackType,
      });
      if (hero.animated) {
        hero.group.position.y = 0;
      } else {
        hero.group.position.y = speedNow > 0.1 ? Math.abs(Math.sin(now * 0.012)) * 0.05 : 0;
      }
      const camDist = camera.position.distanceTo(player.pos);
      hero.setLod(camDist > 28 ? 'low' : 'high');
    }

    // zone change -> bgm + label
    const zn = zoneAt(player.pos.x, player.pos.z);
    state.zone = zn;
    if (zn !== lastZone) {
      lastZone = zn;
      ui.zone.textContent = zn.name;
      audio.playBgm(state.bossOn ? 'boss' : zn.bgm);
      ctx.events.emit('zone', zn);
      content?.api?.onZoneChange?.(zn);
      autoSave = 0.01;
    }
    if (state.bossOn && audio.track !== 'boss') audio.playBgm('boss');

    // interact targets
    const cands = [];
    for (const it of interactables) {
      const dd = Math.hypot(it.position.x - player.pos.x, it.position.z - player.pos.z);
      if (dd <= it.range + 1) cands.push({ id: it.id, distance: dd, range: it.range, available: it.available, prompt: typeof it.prompt === 'function' ? it.prompt() : it.prompt, use: it.use });
    }
    pick.update(cands);

    if (!contentCtl) updateBoss(simDt);
    if (content?.present) {
      const hudState = updateContent(content, simDt, ctx, {
        player: playerRoot.position, facing: player.yaw, paused: frozen,
        animDt: state.menuOpen ? 0 : dt,
        dialogueOpen: state.dialogOpen, running: input.held.sprint, night: (sky.lighting?.night ?? 1) > 0.5,
      });
      if (contentCtl && hudState) applyContentHud(hudState);
    }

    // camera
    if (state.lockOn && state.bossOn) {
      const want = Math.atan2(player.pos.x - boss.pos.x, player.pos.z - boss.pos.z);
      let dy = want - cam.yaw;
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      cam.yaw += dy * Math.min(1, dt * 4);
    }
    wallAdjust = null;
    if (cinematic) {
      camera.position.copy(cinematic.position);
      camera.lookAt(cinematic.target);
    } else {
      follow.update(player.pos, cam.yaw, cam.pitch, dt);
      follow.apply(camera, hero ? hero.group : null);
      wallHeading = camera.rotation.y;
      const fs = follow.state;
      const back = Math.hypot(fs.position.x - player.pos.x, fs.position.z - player.pos.z);
      const high = fs.position.y - player.pos.y;
      wallAdjust = wallView.step(dt, {
        back, high,
        down: Math.atan2(fs.position.y - fs.lookAt.y, Math.max(back, 1e-3)),
        own: cam.pitch,
        half: 54 * Math.PI / 360,
        on: fs.blocked,
      });
    }
    sight.update(player.pos, dt, !cinematic && !state.menuOpen);
    const fv = feel.step(dt, !!cinematic || state.menuOpen);
    if (!cinematic) {
      camera.position.x += fv.x; camera.position.y += fv.y; camera.position.z += fv.z;
      camera.rotateZ(fv.roll);
      let fov = 54 - fv.fov;
      if (wallAdjust) {
        // Keep the follow camera's horizontal heading; only the downward tilt and the field of view change.
        camera.rotation.set(-wallAdjust.down, wallHeading, 0, 'YXZ');
        fov = wallAdjust.half * 360 / Math.PI - fv.fov;
      }
      if (Math.abs(camera.fov - fov) > 0.001) { camera.fov = fov; camera.updateProjectionMatrix(); }
    }

    // shadow follows player
    sun.target.position.copy(player.pos);
    sun.target.updateMatrixWorld();

      // sky + weather (sculpt crisp cold-north key light + luminous snow bounce after sky.applyLighting)
    sky.update(clock.tick(dt), dt);
    sky.applyLighting({ sun, hemi, fog: scene.fog, scene, target: sun.target.position, distance: 120 });
    const night = sky.lighting?.night ?? 0;
    if (state.snow) {
      // Crisp luminous northern moonlight snow-night (no muddy dark shadow crush)
      nightFill.color.set(0x88add4);
      nightFill.intensity = 0.42 + night * 0.48;
      sun.color.set(0xd4e8ff);
      sun.intensity = Math.max(sun.intensity, 1.55);
      hemi.color.set(0x8cb8e4);
      hemi.groundColor.set(0x36465c);
      hemi.intensity = Math.max(hemi.intensity, 1.05);
      if (scene.fog) {
        scene.fog.color.set(0x284566);
        scene.fog.density = 0.0024;
      }
      if (ridgeMesh?.material) {
        ridgeMesh.material.color.set(0x88aad0);
        ridgeMesh.material.emissive.set(0x335376);
        ridgeMesh.material.emissiveIntensity = 0.58;
      }
      if (ridgeFarMesh?.material) {
        ridgeFarMesh.material.color.set(0xb0cae4);
        ridgeFarMesh.material.emissive.set(0x4b7098);
        ridgeFarMesh.material.emissiveIntensity = 0.66;
      }
      const cs = canopyShell();
      if (cs?.material?.uniforms?.uOpacity) cs.material.uniforms.uOpacity.value = 0.36;
    } else {
      // Crisp bright northern alpine daylight / clear mode
      nightFill.color.set(0xcbe2f8);
      nightFill.intensity = 0.36;
      sun.color.set(0xfff2d8);
      sun.intensity = Math.max(sun.intensity, 2.05);
      hemi.color.set(0x9ecbf2);
      hemi.groundColor.set(0x4c5f4c);
      hemi.intensity = Math.max(hemi.intensity, 0.96);
      if (scene.fog) {
        scene.fog.color.set(0x8cb2d4);
        scene.fog.density = 0.0021;
      }
      if (ridgeMesh?.material) {
        ridgeMesh.material.color.set(0x8ab0d0);
        ridgeMesh.material.emissive.set(0x527ea6);
        ridgeMesh.material.emissiveIntensity = 0.42;
      }
      if (ridgeFarMesh?.material) {
        ridgeFarMesh.material.color.set(0xa4c4e2);
        ridgeFarMesh.material.emissive.set(0x6c96be);
        ridgeFarMesh.material.emissiveIntensity = 0.48;
      }
      const cs = canopyShell();
      if (cs?.material?.uniforms?.uOpacity) cs.material.uniforms.uOpacity.value = 0.06;
    }
    birds.update(now * 0.001);
    nearWeather.update(dt);
    audio.updateListener(camera);

    // teleport ring animations
    for (let i = teleportRings.length - 1; i >= 0; i--) {
      const tr = teleportRings[i];
      tr.life -= dt * 1.15;
      const t = 1 - Math.max(0, tr.life);
      tr.ring.scale.setScalar(1 + t * 3.8);
      tr.ring.material.opacity = Math.max(0, tr.life * 0.95);
      tr.pillar.scale.set(1 + t * 0.65, 1 + t * 0.35, 1 + t * 0.65);
      tr.pillar.material.opacity = Math.max(0, tr.life * 0.38);
      if (tr.life <= 0) {
        scene.remove(tr.ring); tr.ring.geometry.dispose(); tr.ring.material.dispose();
        scene.remove(tr.pillar); tr.pillar.geometry.dispose(); tr.pillar.material.dispose();
        teleportRings.splice(i, 1);
      }
    }

    // hit fx
    for (let i = hitFx.length - 1; i >= 0; i--) {
      const fx = hitFx[i];
      fx.life -= dt;
      const p = fx.pts.geometry.attributes.position;
      for (let k = 0; k < fx.vel.length; k++) {
        fx.vel[k].y -= 9 * dt;
        p.setXYZ(k, p.getX(k) + fx.vel[k].x * dt, p.getY(k) + fx.vel[k].y * dt, p.getZ(k) + fx.vel[k].z * dt);
      }
      p.needsUpdate = true;
      if (fx.life <= 0) { scene.remove(fx.pts); fx.pts.geometry.dispose(); hitFx.splice(i, 1); }
    }

    // HUD text
    const ph = phaseAt();
    ui.phase.textContent = ph.name;
    ui.vib.textContent = Math.round(state.vibration);
    ui.heat.textContent = Math.round(state.heat);
    ui.vfill.style.width = state.vibration + '%';
    ui.hfill.style.width = state.heat + '%';
    ui.hp.textContent = Math.round(player.hp) + ' / ' + player.hpMax;
    hud.setHp(player.hp, player.hpMax);
    ui.objective.textContent = ctx.ui.objectiveOverride ?? objectiveText();

    if (autoSave > 0) { autoSave -= dt; if (autoSave <= 0 && ready.controls) persist('auto'); }

    const drained = contentCtl?.drainEvents?.() || [];
    for (const ev of drained) {
      const type = String(ev.type || '');
      if (type === 'combat:hit' || type === 'hit') visuals?.handleEvent?.({ type: 'hit', position: ev.position, damage: ev.damage, heavy: ev.heavy });
      else if (type === 'combat:kill' || type === 'kill') visuals?.handleEvent?.({ type: 'kill', position: ev.position, exp: ev.exp, col: ev.col });
      else if (type === 'combat:parried' || type === 'parried') visuals?.handleEvent?.({ type: 'parried', position: ev.position || player.pos });
      else if (type === 'combat:playerHurt' || type === 'playerHurt') visuals?.handleEvent?.({ type: 'playerHurt', position: player.pos, damage: ev.damage });
      else if (type === 'boss:telegraph' || type === 'telegraph') visuals?.handleEvent?.({ type: 'telegraph', area: ev.area, windup: ev.windup });
      else if (type === 'boss:shatter' || type === 'boss:settlement') visuals?.handleEvent?.({ type: 'bossDefeated', position: { x: 174, y: 3, z: 0 }, banner: 'CONGRATULATIONS' });
      else if (type === 'boss:switch') visuals?.handleEvent?.({ type: 'switch', position: { x: player.pos.x, y: player.pos.y + 1.5, z: player.pos.z } });
      else if (type === 'boss:land' || type === 'land') pantongFx.land(ev.skill, ev.area, ev.pos);
      else if (type === 'boss:phase' || type === 'phase') pantongFx.phase(contentCtl?.boss?.pos);
      else if (type === 'boss:start' || type === 'start') pantongFx.warm(ev.pos?.x ?? 174, 0, ev.pos?.z ?? 0);
    }
    pantongFx.update(dt, player.pos, camera.position);
    {
      const bs = contentCtl?.boss?.getState?.();
      if (bs?.active && Number.isFinite(bs.hp) && bs.maxHp > 0) {
        const v = barView({ now: bs.hp, max: bs.maxHp, bars: 5 });
        sharedBossBar.render({ name: '磐瞳 ' + Math.ceil(bs.hp) + ' / ' + Math.ceil(bs.maxHp), share: bs.hp / bs.maxHp, count: '×' + v.left, marks: BOSS_PHASE_MARKS });
      } else sharedBossBar.render(null);
    }
    const bossState = contentCtl?.boss?.getState?.();
    visuals?.update?.(dt, {
      player: playerRoot, playerYaw: player.yaw,
      hp: { now: player.hp, max: player.hpMax },
      sp: { now: 100, max: 100 },
      zone: state.zone.name,
      env: { temperature: -3.5, snowfall: state.snow ? 0.85 : 0, visibility: 180, breath: phaseAt().name },
      boss: state.bossOn || bossState?.active ? { x: contentCtl?.boss?.pos?.x ?? boss.pos.x, z: contentCtl?.boss?.pos?.z ?? boss.pos.z, hp: bossState?.hp ?? state.bossHp, maxHp: bossState?.maxHp ?? state.bossMax } : undefined,
      bossHud: bossState?.active ? { hp: bossState.hp, maxHp: bossState.maxHp } : undefined,
      switchPrompt: bossState?.switchWindow,
    });

    // Distance culling for content monsters & NPCs so distant off-zone entities stay within budgets
    const mRoot = scene.getObjectByName('floor27-content-monsters');
    const nRoot = scene.getObjectByName('floor27-content-npcs-quests');
    const cullM = isMobile ? 38 : 65;
    const cullN = isMobile ? 36 : 70;
    if (mRoot) {
      for (const ch of mRoot.children) {
        if (ch.userData?._coreDead) continue;
        const d = camera.position.distanceTo(ch.position);
        ch.visible = d <= cullM;
      }
    }
    if (nRoot) {
      for (const ch of nRoot.children) {
        const d = camera.position.distanceTo(ch.position);
        ch.visible = d <= cullN;
      }
    }

    pineField.update(camera);
    renderer.render(scene, camera);
    clockDt.v = dt;
  }
  requestAnimationFrame(frame);

  addEventListener('pagehide', () => { if (ready.controls || questSaveTimer !== null) persist('auto'); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && activeContent && (ready.controls || questSaveTimer !== null)) {
      recordAutoSave(persist('auto'));
    }
  });
}

boot().catch(err => {
  console.error('[floor027] boot failed', err);
  const el = $('loadingText');
  if (el) el.textContent = '載入失敗：' + (err?.message ?? err);
  window.__demoError = String(err?.stack ?? err);
});
