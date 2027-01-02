import { createBudget } from './frame-budget.js?v=1';
import { skillLight } from './skill-light.js?v=2';
import { readSlot } from './palette.js?v=2';
/**
 * SAO 100 Floors — Floor 001: Town of Beginnings & Emerald Plains (2026 Three.js Realism Edition)
 *
 * Cutting-Edge 2026 Three.js Rendering Stack:
 * - AgX Filmic Tone Mapping + Ground Truth Ambient Occlusion (GTAOPass) + Selective HDR Bloom
 * - Custom GLSL Rayleigh + Mie Atmospheric Sky + FBM Volumetric Clouds + SAO Episode 1 "WARNING" Hex Skybox Mode
 * - Cloud-Veiled Atmospheric Floor 002 Steel Underside Megastructure (Aerial Perspective Shader)
 * - Canon Town of Beginnings: Brutalist Riveted Black Iron Palace, Multi-Story Half-Timbered Tudor Houses,
 *   European Fan-Cobblestone Amphitheater Plaza, Caustics/Fresnel Fountain, Wrought-Iron Streetlamps
 * - Organic Forked-Branch Alpha-Card Oak Trees (alphaTest + normalMap + GPU leaf-rustle wind)
 * - Winding Flagstone Cobble Road + Rustic Fence + Clumped Meadow Grass + Drifts of Wildflowers (vegetation/meadow.js)
 */

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { TownAudioEngine } from './town-audio.js?v=8';
import { isChristmasActive } from './season-config.js?v=1';
import { loadSmartGlb } from './glb-rig-loader.js?v=17';
import { loadTownPlayer } from './town-player.js?v=1';
import { footing } from './town-space.js?v=1';
import { createSeeThrough } from '../../shared/camera/see-through.js';
import { blockersFrom, createTownCamera, HALLS } from './town-camera.js?v=2';
import { createGapWalls } from './gap-walls.js?v=1';
import { buildMarketStreet } from './market-street.js?v=5';
import { buildCastle, buildLabyrinthGate, clearOldShell } from './castle.js?v=2';
import { hewn } from './fabric.js?v=2';
import { loadEnvGlb } from './env-model-loader.js?v=2';
import { createTownLight } from './town-light.js?v=2';
import { buildHills, hillWoods, plantWoods, boulderGeometry, mossy, meadowGround, turfNoise, capSnow, thin, bake, daisTexture } from './land.js?v=2';
import { forest } from './vegetation/forest.js?v=2';
import { plantMeadow } from './vegetation/meadow.js?v=2';
import { windClock } from './vegetation/wind.js';
import { AincradClock, sunState } from '../../shared/sky/sky-core.js';
import { AincradSky, loadPreset, loadStarData, detectQuality } from '../../shared/sky/sky-render.js';
import {
  createTownPBRMaterials,
  buildBlackIronPalace,
  buildSouthGatehouse,
  buildStreetLamp,
  buildLabyrinthCitadel,
  buildStonePlanterAndBench,
  buildPlazaBuntingGarlands,
} from './town-assets.js?v=18';

function skipCast(node) { if (node.isMesh) node.castShadow = false; }

function disposeTree(root) {
  if (!root) return;
  const seen = new Set();
  const drop = (x) => { if (x && !seen.has(x)) { seen.add(x); x.dispose(); } };
  root.traverse(o => {
    if (!o.isMesh) return;
    drop(o.geometry);
    drop(o.skeleton);
    for (const m of [o.material].flat()) {
      if (!m) continue;
      for (const t of Object.values(m)) if (t?.isTexture) drop(t);
      drop(m);
    }
  });
}

const WEAPONS = {
  sword: { id: 'sword', name: '新手單手直劍', bladeLen: 1.18, bladeCol: 0xdbe4ef, width: 0.068 },
  rapier: { id: 'rapier', name: '精鋼細劍', bladeLen: 1.28, bladeCol: 0xedf2f7, width: 0.028 },
  curved: { id: 'curved', name: '單手曲刀', bladeLen: 1.24, bladeCol: 0xe2dfd9, width: 0.072 }
};

const TIME_PRESETS = {
  afternoon: {
    sunDir: new THREE.Vector3(-0.57, 0.77, 0.42).normalize(),
    zenith: new THREE.Color(0x0b2e74),
    horizon: new THREE.Color(0x69aee2),
    sunColor: new THREE.Color(0xffe9b0),
    fogColor: new THREE.Color(0x88b9de),
    fogDensity: 0.0024,
    hemiSky: 0x8bc6f8,
    hemiGnd: 0x755d51,
    dirColor: 0xfff0cc,
    dirIntensity: 2.35,
    warning: 0.0
  },
  dawn: {
    sunDir: new THREE.Vector3(-0.60, 0.24, -0.76).normalize(),
    zenith: new THREE.Color(0x16295c),
    horizon: new THREE.Color(0xe59870),
    sunColor: new THREE.Color(0xffc686),
    fogColor: new THREE.Color(0xc98f7a),
    fogDensity: 0.0029,
    hemiSky: 0xf4b698,
    hemiGnd: 0x2b3b28,
    dirColor: 0xffc088,
    dirIntensity: 2.0,
    warning: 0.0
  },
  dusk: {
    sunDir: new THREE.Vector3(0.54, 0.16, 0.82).normalize(),
    zenith: new THREE.Color(0x12173c),
    horizon: new THREE.Color(0xd25530),
    sunColor: new THREE.Color(0xff843a),
    fogColor: new THREE.Color(0xa6543e),
    fogDensity: 0.0032,
    hemiSky: 0xec865c,
    hemiGnd: 0x261a16,
    dirColor: 0xff8848,
    dirIntensity: 2.1,
    warning: 0.0
  },
  warning: {
    // ICONIC SAO EPISODE 1 KAYABA AKIHIKO BLOOD-RED WARNING HEX SKYBOX!!
    sunDir: new THREE.Vector3(0.0, 0.35, -0.94).normalize(),
    zenith: new THREE.Color(0x1b0308),
    horizon: new THREE.Color(0x7c0b1a),
    sunColor: new THREE.Color(0xff2c44),
    fogColor: new THREE.Color(0x4a0c16),
    fogDensity: 0.0042,
    hemiSky: 0xd9384a,
    hemiGnd: 0x1c0d10,
    dirColor: 0xff4d5e,
    dirIntensity: 1.9,
    warning: 1.0
  },
  night: {
    sunDir: new THREE.Vector3(0.28, 0.38, -0.88).normalize(),
    zenith: new THREE.Color(0x050a1c),
    horizon: new THREE.Color(0x102042),
    sunColor: new THREE.Color(0x88a8df),
    fogColor: new THREE.Color(0x131d36),
    fogDensity: 0.0016,
    hemiSky: 0x3b5280,
    hemiGnd: 0x161c2c,
    dirColor: 0x9ebcff,
    dirIntensity: 0.38,
    warning: 0.0
  }
};

export function getRoadCenterX(z) {
  return Math.sin((z - 26) * 0.048) * 4.8;
}

export function getTerrainHeight(x, z) {
  const blend = THREE.MathUtils.smoothstep(z, 26.5, 45.0);
  if (blend <= 0.0001) return 0.0;
  const roadDist = Math.abs(x - getRoadCenterX(z));
  const roadFlat = THREE.MathUtils.smoothstep(roadDist, 3.6, 13.0);
  const towerFlat = 1.0 - THREE.MathUtils.smoothstep(z, 98.0, 114.0);

  const hills =
    Math.sin(x * 0.044) * Math.cos(z * 0.040) * 3.4 +
    Math.sin(x * 0.088 + z * 0.072) * 1.1 +
    Math.cos(x * 0.024 - z * 0.028) * 1.9;

  // 玩家走不到的外圍漸漸放平，和山腳相接。
  const rim = 1.0 - THREE.MathUtils.smoothstep(Math.max(Math.abs(x), z - 46), 100.0, 136.0);
  return Math.max(-0.35, hills) * blend * roadFlat * towerFlat * rim;
}

function makeTeleportSealTexture() {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d');
  const cx = size / 2, cy = size / 2;
  ctx.clearRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(130, 238, 255, 0.94)';
  [234, 218, 170, 158, 100].forEach((r, idx) => {
    ctx.lineWidth = idx % 2 === 0 ? 3.5 : 1.5;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  });
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    ctx.lineWidth = i % 2 === 0 ? 2.2 : 1.1;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 170, cy + Math.sin(a) * 170);
    ctx.lineTo(cx + Math.cos(a) * 218, cy + Math.sin(a) * 218);
    ctx.stroke();
  }
  for (let rot = 0; rot < 2; rot++) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot * Math.PI / 4);
    ctx.lineWidth = 2.4;
    ctx.strokeRect(-116, -116, 232, 232);
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeGroundMeadowTexture() {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2d4c20';
  ctx.fillRect(0, 0, size, size);
  // Organic mottled soil, clover & mossy grass turf micro-variation
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 1.5 + Math.random() * 5.5;
    const p = Math.random();
    if (p < 0.45) ctx.fillStyle = 'rgba(34, 68, 22, 0.32)';
    else if (p < 0.80) ctx.fillStyle = 'rgba(72, 108, 36, 0.28)';
    else ctx.fillStyle = 'rgba(84, 68, 42, 0.24)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(32, 32);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeWinterSnowGroundTexture() {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#cdd8e6';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 6200; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 2.0 + Math.random() * 8.5;
    const p = Math.random();
    if (p < 0.48) ctx.fillStyle = 'rgba(232, 240, 248, 0.34)';
    else if (p < 0.86) ctx.fillStyle = 'rgba(170, 186, 206, 0.24)';
    else ctx.fillStyle = 'rgba(116, 134, 146, 0.16)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(32, 32);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createSunlitEnvMap(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.add(new THREE.Mesh(
    new THREE.SphereGeometry(20, 24, 16),
    new THREE.MeshBasicMaterial({ color: 0x76aee2, side: THREE.BackSide })
  ));
  const sunOrb = new THREE.Mesh(new THREE.SphereGeometry(3.5, 16, 16), new THREE.MeshBasicMaterial({ color: 0xfff2cc }));
  sunOrb.position.set(8, 8, -12);
  envScene.add(sunOrb);
  const gnd = new THREE.Mesh(new THREE.CircleGeometry(18, 24), new THREE.MeshBasicMaterial({ color: 0x3b582e, side: THREE.DoubleSide }));
  gnd.rotation.x = -Math.PI / 2;
  gnd.position.y = -5;
  envScene.add(gnd);
  const rt = pmrem.fromScene(envScene, 0.04);
  disposeTree(envScene);
  pmrem.dispose();
  return rt;
}

function buildSwordsmanRig(coatHex, trimHex, weaponKey = 'sword', hairHex = 0x161922) {
  const spec = WEAPONS[weaponKey] || WEAPONS.sword;
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const coatMat = new THREE.MeshStandardMaterial({ color: coatHex, roughness: 0.52, metalness: 0.22 });
  const leatherMat = new THREE.MeshStandardMaterial({ color: 0x262932, roughness: 0.45, metalness: 0.30 });
  const trimMat = new THREE.MeshStandardMaterial({ color: trimHex, roughness: 0.22, metalness: 0.88 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1d7c4, roughness: 0.58 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairHex, roughness: 0.62 });

  const leftLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.074, 0.06, 0.78, 10), leatherMat);
  leftLeg.position.set(-0.12, 0.40, 0);
  leftLeg.castShadow = true;
  const rightLeg = leftLeg.clone();
  rightLeg.position.x = 0.12;
  body.add(leftLeg, rightLeg);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.19, 0.64, 14), coatMat);
  torso.position.y = 1.12;
  torso.scale.set(1.08, 1, 0.78);
  torso.castShadow = true;
  body.add(torso);

  const strap = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.68, 0.37), trimMat);
  strap.position.set(0, 1.14, 0);
  strap.rotation.z = 0.58;
  body.add(strap);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.225, 0.085, 14), trimMat);
  belt.position.y = 0.83;
  belt.scale.set(1.08, 1, 0.82);
  body.add(belt);

  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.44, 0.70, 16, 1, true, -Math.PI * 0.82, Math.PI * 1.64), coatMat);
  skirt.material.side = THREE.DoubleSide;
  skirt.position.y = 0.48;
  skirt.rotation.y = Math.PI;
  skirt.castShadow = true;
  body.add(skirt);

  [-0.29, 0.29].forEach((x, idx) => {
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), trimMat);
    p.scale.set(1.16, 0.76, 1.05);
    p.position.set(x, 1.38, 0);
    p.rotation.z = idx === 0 ? 0.28 : -0.28;
    p.castShadow = true;
    body.add(p);
  });

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 14, 14), skinMat);
  head.position.y = 1.59;
  head.castShadow = true;
  body.add(head);

  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.68), hairMat);
  hair.position.set(0, 1.62, -0.02);
  body.add(hair);

  const cape = new THREE.Mesh(new THREE.PlaneGeometry(0.60, 1.08, 3, 5), coatMat);
  cape.material.side = THREE.DoubleSide;
  cape.position.set(0, 0.92, -0.23);
  cape.rotation.x = 0.16;
  cape.castShadow = true;
  body.add(cape);

  const scabbardGroup = new THREE.Group();
  scabbardGroup.position.set(0.05, 1.15, -0.25);
  scabbardGroup.rotation.z = -0.46;
  body.add(scabbardGroup);
  const bladeMat = new THREE.MeshStandardMaterial({ color: spec.bladeCol, metalness: 0.95, roughness: 0.14 });
  const scabbard = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 1.18, spec.bladeLen, 0.035), leatherMat);
  scabbard.position.y = -0.15;
  scabbardGroup.add(scabbard);
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.04, 0.05), trimMat);
  guard.position.y = spec.bladeLen * 0.5 - 0.15;
  scabbardGroup.add(guard);
  const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.26, 8), bladeMat);
  hilt.position.y = spec.bladeLen * 0.5;
  scabbardGroup.add(hilt);

  return { root, body, cape, leftLeg, rightLeg };
}

/* =========================================================
 * MAIN FLOOR 001 WORLD CLASS
 * ========================================================= */
export class Floor001TownWorld {
  constructor({ canvas, hud }) {
    this.canvas = canvas;
    this.hud = hud;
    this.audio = new TownAudioEngine();
    this.gltfLoader = new GLTFLoader();

    this.mode = 'orbit';
    this.weaponKey = this._loadSavedWeapon();
    this.timeKey = 'realtime';
    this.qualityPref = 'auto';
    this.zone = 'town';
    this.christmasMode = isChristmasActive();
    this.audio.setChristmasMode(this.christmasMode);
    this._reduceMotion = false;
    this.nearWeather = null;
    this._christmasCtrl = null;
    this._northCourtyardOaks = [];
    this._northOakColliders = [];
    this._plazaStreetLamps = [];
    this._lastWeatherSync = '';
    if (this.christmasMode) this.audio.setChristmasMode(true);
    this.skyClock = new AincradClock();
    this.sharedSky = null;
    this._hdrLoaded = false;
    this._sunOrigin = new THREE.Vector3(0, 0, 0);
    this._lastShadowSunDir = new THREE.Vector3(0, 1, 0);
    this._tmpFog = new THREE.Color();
    this._tmpSunColor = new THREE.Color();

    this.keys = {};
    // Default Spawn faces NORTH toward the Black Iron Palace & Teleport Plaza (Episode 1 Canon!)
    this.camYaw = 0.0;
    this.camPitch = 0.11;
    this.camDist = this.zoom = 7.8;
    this.cameraTarget = new THREE.Vector3();
    this.view = createTownCamera((x, z) => z < 26.5 ? .65 : getTerrainHeight(x, z) + .7);
    this.viewStale = true;
    // 樹冠、大殿的柱子和火盆不擋鏡頭，擋在主角前面時變透。
    this.sight = createSeeThrough({ tubeBase: .5, tubeGrow: .7 });
    this.gapWalls = createGapWalls();
    this.viewSlip = new THREE.Vector3();
    this.isDragging = false;
    this.lastPtr = { x: 0, y: 0 };

    this.player = { x: 0, y: 0.16, z: 0, vx: 0, vy: 0, vz: 0, yaw: Math.PI, grounded: true, walkPhase: 0, turnBank: 0 };
    this.teleportBeamAlpha = 1.0;
    this.interactables = [];
    this.activeInteract = null;
    this.npcCursors = [];
    this.colliders = [];
    this.stonework = { gate: false, tower: false };
    this.windTimeUniform = { value: 0 };

    this._initRenderer();
    this.lightTrace=skillLight(this.scene);
    this.mats = createTownPBRMaterials(this.windTimeUniform, { snowMix: this.christmasMode ? 0.62 : 0 });
    this._buildAtmosphericSky();
    this._buildFloor002CloudVeiledContinent();
    this._buildFoothills();
    this._buildTerrainAndCobbleRoad();
    this._buildCanonTownOfBeginnings();
    this._buildCausticsFountain();
    this._buildGpuEmeraldGrassAndWildflowers();
    this._buildOrganicTreesAndLabyrinth();
    this._buildVolumetricRaysAndParticles();
    this._buildTeleportBeam();
    if (this.christmasMode) for (const child of this.scene.children) capSnow(child);
    this.scene.addEventListener('childadded', ({ child }) => {
      if (this.christmasMode) capSnow(child);
      this.renderer.shadowMap.needsUpdate = true;
      this.viewStale = true;
    });
    this._buildPlayerAndNpcs();
    this._initEpisode1ArrivalAtmosphere();
    this._buildKayabaWarningAvatar();
    this._bindInputs();
    // 火盆的光一開始就在場景裡，點燃前亮度是零。光源數量一變，全部的 shader 都要重新編譯。
    this._brazierLights = [-7.2, 7.2].map((x, i) => {
      const light = new THREE.PointLight(0xff8e3a, 0, 22, 1.6);
      light.position.set(x, 2.94, -22);
      this.scene.add(light);
      return { light, phase: i * 2.1, lit: false };
    });

    this._treeLights = this.christmasMode ? [0, 1].map(() => new THREE.PointLight(0xffcb80, 0, 17, 1.7)) : [];
    if (this.christmasMode) this.scene.add(...this._treeLights);

    this.setTimeOfDay('realtime');
    this.clock = new THREE.Clock();
    this._loop = this._loop.bind(this);
    // 開始畫之前 shader 已經編好，標題畫面不會停住。模型等第一格畫面出來才載入。
    this.ready = this._initSharedSky().then(() => this._warm(this.scene)).then(() => {
      this.clock.getDelta();
      this._loop(performance.now());
      const people = [this._tryLoadPlayerGlb(), this._loadTownNpcs()];
      this._upgradeEnvironmentModels();
      this.nearby = Promise.allSettled([...people, this._plazaModels]);
      if (this.christmasMode) this._initChristmasMode();
      for (const house of this.houses) this.gapWalls.add(house, root => this._compile(root));
    });
  }

  // 在背景編譯 shader，再一格上傳一張貼圖。做完才放進場景，畫面不會停住。
  async _warm(root) {
    if (this.christmasMode) capSnow(root);
    const { renderer } = this, textures = new Set();
    await this._compile(root);
    root.traverse(({ material }) => {
      for (const m of [material ?? []].flat()) for (const value of Object.values(m)) if (value?.isTexture) textures.add(value);
    });
    for (const texture of textures) {
      this._uploads = (this._uploads ?? Promise.resolve()).then(() => new Promise(requestAnimationFrame)).then(() => renderer.initTexture(texture)).catch(() => {});
    }
    await this._uploads;
  }

  _compile(root) {
    const { renderer } = this, tone = renderer.toneMapping;
    try {
      // shader 的內容和畫到哪裡有關，要和 town-light.js 用同一張畫布。
      if (this.cinemaPipeline) {
        renderer.toneMapping = THREE.NoToneMapping;
        renderer.setRenderTarget(this.cinemaPipeline.surface);
      }
      return renderer.compileAsync(root, this.camera, this.scene);
    } finally {
      renderer.setRenderTarget(null);
      renderer.toneMapping = tone;
    }
  }

  async _model(filename, options, prepare) {
    const res = await loadEnvGlb(filename, options);
    if (!res) return null;
    prepare?.(res.group);
    await this._warm(res.group);
    if (/tudor|gatehouse/.test(filename)) await this.gapWalls.add(res.group, root => this._compile(root));
    return res;
  }

  async _person(filename, options) {
    const res = await loadSmartGlb(filename, options);
    if (res) await this._warm(res.group);
    return res;
  }

  _loadSavedWeapon() {
    try {
      const w = localStorage.getItem('sao_f001_weapon');
      if (w && WEAPONS[w]) return w;
    } catch {}
    return 'sword';
  }

  _initRenderer() {
    this._contextLost = false;
    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this._contextLost = true;
    }, false);
    this.canvas.addEventListener('webglcontextrestored', () => {
      this._contextLost = false;
      this.menuDirty = true;
      this.renderer.shadowMap.needsUpdate = true;
    }, false);

    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false, powerPreference: 'high-performance' });
    const compact = matchMedia('(pointer:coarse)').matches;
    this.renderer.setClearColor(0x0b172a, 1);
    this.renderer.shadowMap.enabled = true;
    // 建築與樹木只在模型載入或日照改變時重算陰影。角色另有貼地陰影。
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // 2026 Three.js Cinema Standard: AgX Filmic Tone Mapping!
    this.renderer.toneMapping = THREE.AgXToneMapping || THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = this.christmasMode ? 1.02 : 1.08;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x88b9de, 0.0024);
    this._envRT = null;
    try {
      this._envRT = createSunlitEnvMap(this.renderer);
      this.scene.environment = this._envRT.texture;
      this.scene.environmentIntensity = 0.85;
    } catch {
      this.scene.environment = null;
    }
    // Upgrade asynchronously to REAL Poly Haven CC0 1K Sunlit European Sky HDRI for photographic IBL reflections!
    try {
      const rgbe = new RGBELoader();
      rgbe.load('./textures/pbr/aincrad_sky_1k.hdr?v=1', (hdrTex) => {
        const pmrem = new THREE.PMREMGenerator(this.renderer);
        pmrem.compileEquirectangularShader();
        const envRT = pmrem.fromEquirectangular(hdrTex);
        const prevEnvRT = this._envRT;
        this._envRT = envRT;
        this.scene.environment = envRT.texture;
        prevEnvRT?.dispose();
        this._hdrLoaded = true;
        this.scene.environmentIntensity = this._targetEnvIntensity(this.sharedSky?.lighting.night ?? 0, this.timeKey === 'warning');
        hdrTex.dispose();
        pmrem.dispose();
      }, undefined, (err) => {
        console.warn('[Floor 001] HDRI env map load failed, keeping sunlit fallback:', err);
      });
    } catch {}

    this.camera = new THREE.PerspectiveCamera(48, 1, 0.2, 720);
    this.budget = createBudget(this.renderer, (w,h) => {
      this.menuDirty = true;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    });

    // 半精度線性緩衝、接觸陰影、空氣透視與電影調色。不支援時直接繪製。
    this.cinemaPipeline = null;
    try {
      this.cinemaPipeline = createTownLight(this.renderer, this.camera, this.windTimeUniform);
    } catch (error) {
      console.error(error);
    }

    this.hemiLight = new THREE.HemisphereLight(0x8bc6f8, 0x2f4624, 0.96);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff0cc, 2.35);
    this.sunLight.position.set(45, 42, -78);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.setScalar(compact ? 2048 : 4096);
    this.sunLight.shadow.normalBias = 0.032;
    this.sunLight.shadow.bias = -0.00025;
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 220;
    this.sunLight.shadow.camera.left = -58;
    this.sunLight.shadow.camera.right = 58;
    this.sunLight.shadow.camera.top = 58;
    this.sunLight.shadow.camera.bottom = -58;
    this.sunLight.shadow.camera.updateProjectionMatrix();
    this.scene.add(this.sunLight, this.sunLight.target);

  }

  // 陰影貼圖不逐幀重算，只跟著玩家在城鎮與草原之間換位置。
  _focusShadow(z) {
    const next = z > (this._sunOrigin.z ? 38 : 46) ? 76 : 0;
    if (next === this._sunOrigin.z) return;
    this.sunLight.position.z += next - this._sunOrigin.z;
    this._sunOrigin.z = this.sunLight.target.position.z = next;
    this.sunLight.target.updateMatrixWorld();
    this.renderer.shadowMap.needsUpdate = true;
  }

  // 強主光、低補光。共用天空決定日月方向與顏色，這裡只調整明暗比例。
  _tuneLights({ mood, night, warning, sunDir, fogColor }) {
    if (!this.cinemaPipeline) return;
    const air = this.cinemaPipeline.setSky({ mood, night, warning, sun: sunDir, fog: fogColor, snow: this.christmasMode, preset: !this.sharedSky });
    this.sunLight.intensity *= air.key;
    this.hemiLight.intensity *= air.fill;
    this.scene.environmentIntensity = air.env;
    // 冬天的太陽很低，城門會整天遮住廣場。白天把主光抬高，傍晚回到真正的方向。
    const lift = this.sharedSky?.lighting.isMoon ? 0 : THREE.MathUtils.smoothstep(sunDir.y, .16, .34);
    const key = this.sunLight.position.copy(sunDir);
    key.y = Math.max(key.y, THREE.MathUtils.lerp(key.y, .80, lift));
    key.normalize().multiplyScalar(110).add(this._sunOrigin);
    this.cloudBelt.material.uniforms.uDay.value = warning ? .12 : 1 - night * .94 - (mood === 'afternoon' ? 0 : .45 * (1 - night));
    // 合成階段已計算空氣透視，材質不再重複加霧。
    this.scene.fog.density = 0;
  }

  _buildAtmosphericSky() {
    this.skyUniforms = {
      uTime: { value: 0 },
      uSunDir: { value: TIME_PRESETS.afternoon.sunDir.clone() },
      uZenith: { value: TIME_PRESETS.afternoon.zenith.clone() },
      uHorizon: { value: TIME_PRESETS.afternoon.horizon.clone() },
      uSunColor: { value: TIME_PRESETS.afternoon.sunColor.clone() },
      uWarning: { value: 0.0 }
    };

    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: this.skyUniforms,
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uZenith;
        uniform vec3 uHorizon;
        uniform vec3 uSunColor;
        uniform float uWarning;
        varying vec3 vDir;

        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }
        float fbm(vec2 p) {
          float v = 0.0, a = 0.5;
          for (int i = 0; i < 5; i++) {
            v += a * noise(p);
            p = p * 2.03 + vec2(13.7, 5.2);
            a *= 0.5;
          }
          return v;
        }
        // Hexagonal distance for SAO Episode 1 Cardinal Warning Dome!
        float hexEdge(vec2 p) {
          p *= 1.1547;
          vec2 r = vec2(1.0, 1.73205);
          vec2 h = r * 0.5;
          vec2 a = mod(p, r) - h;
          vec2 b = mod(p - h, r) - h;
          vec2 gv = dot(a, a) < dot(b, b) ? a : b;
          float d = max(abs(gv.x), dot(abs(gv), normalize(r)));
          return smoothstep(0.45, 0.495, d);
        }

        void main() {
          vec3 dir = normalize(vDir);
          float h = clamp(dir.y, 0.0, 1.0);

          // Rayleigh Atmospheric Gradient
          vec3 col = mix(uHorizon, uZenith, pow(h, 0.54));

          // Mie Solar Scattering Halo & Radiant Sun Disc
          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
          col += uSunColor * pow(sunDot, 6.0) * 0.34;
          col += uSunColor * pow(sunDot, 140.0) * 1.3;
          col += vec3(1.6, 1.5, 1.3) * smoothstep(0.9985, 0.9996, sunDot) * (1.0 - uWarning);

          // Volumetric-Feel Multi-Layer Cumulus Cloud Deck
          if (dir.y > 0.015) {
            vec2 uv = dir.xz / (dir.y + 0.24) * 1.45 + vec2(uTime * 0.012, uTime * 0.007);
            float n1 = fbm(uv);
            float n2 = fbm(uv * 2.35 - vec2(uTime * 0.009, 0.0));
            float density = smoothstep(0.44, 0.78, n1 * 0.68 + n2 * 0.32);
            float hFade = smoothstep(0.015, 0.20, dir.y);
            // Warm sunlit silver-ivory cloud tops + cool slate cloud bellies
            vec3 cloudDark = mix(vec3(0.32, 0.44, 0.62), vec3(0.32, 0.04, 0.08), uWarning);
            vec3 cloudBright = mix(vec3(0.98, 0.96, 0.92), uSunColor * 1.1, 0.45);
            vec3 cloudCol = mix(cloudDark, cloudBright, smoothstep(0.42, 0.82, n1) * 0.7 + pow(sunDot, 2.0) * 0.35);
            col = mix(col, cloudCol, density * hFade * 0.78);
          }

          // SAO EPISODE 1 CARDINAL BLOOD-RED WARNING HEXAGONAL DOME OVERLAY!
          if (uWarning > 0.01 && dir.y > -0.05) {
            vec2 domeUv = vec2(atan(dir.x, dir.z) * 5.2, asin(clamp(dir.y, -1.0, 1.0)) * 9.5);
            float hx = hexEdge(domeUv * 1.8);
            float pulse = 0.65 + 0.35 * sin(uTime * 3.8 + dir.y * 8.0);
            float stripe = smoothstep(0.92, 0.98, abs(sin(dir.y * 18.0 - uTime * 0.7)));
            vec3 warnCol = vec3(1.15, 0.08, 0.14) * (hx * 0.85 + stripe * 0.55) * pulse;
            col += warnCol * uWarning * smoothstep(-0.04, 0.12, dir.y);
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(520, 48, 28), skyMat);
    skyDome.renderOrder = -100;
    this.legacySkyMesh = skyDome;
    this.scene.add(skyDome);

    // Standalone Episode 1 Crimson Hexagonal Warning Overlay (composes cleanly over Aincrad Shared Sky!)
    const warningMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
      uniforms: {
        uTime: this.skyUniforms.uTime,
        uWarning: this.skyUniforms.uWarning
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uWarning;
        varying vec3 vDir;

        float hexEdge(vec2 p) {
          p *= 1.1547;
          vec2 r = vec2(1.0, 1.73205);
          vec2 h = r * 0.5;
          vec2 a = mod(p, r) - h;
          vec2 b = mod(p - h, r) - h;
          vec2 gv = dot(a, a) < dot(b, b) ? a : b;
          float d = max(abs(gv.x), dot(abs(gv), normalize(r)));
          return smoothstep(0.45, 0.495, d);
        }

        void main() {
          vec3 dir = normalize(vDir);
          if (uWarning <= 0.01 || dir.y < -0.05) discard;
          vec2 domeUv = vec2(atan(dir.x, dir.z) * 5.2, asin(clamp(dir.y, -1.0, 1.0)) * 9.5);
          float hx = hexEdge(domeUv * 1.8);
          float pulse = 0.65 + 0.35 * sin(uTime * 3.8 + dir.y * 8.0);
          float stripe = smoothstep(0.92, 0.98, abs(sin(dir.y * 18.0 - uTime * 0.7)));
          vec3 warnCol = vec3(1.15, 0.08, 0.14) * (hx * 0.85 + stripe * 0.55) * pulse;
          float fade = uWarning * smoothstep(-0.04, 0.12, dir.y);
          gl_FragColor = vec4(warnCol * fade, fade);
        }
      `
    });
    const warningMesh = new THREE.Mesh(new THREE.SphereGeometry(480, 48, 28), warningMat);
    warningMesh.renderOrder = -75;
    warningMesh.visible = false;
    this.warningDomeMesh = warningMesh;
    this.scene.add(warningMesh);
  }

  /* =========================================================
   * 2. CLOUD-VEILED ATMOSPHERIC FLOOR 002 STEEL CONTINENT
   *    (AERIAL PERSPECTIVE SHADER — GENUINELY MILES WIDE!)
   * ========================================================= */
  _buildFloor002CloudVeiledContinent() {
    const group = new THREE.Group();
    // Arches grandly across the distant sky above BOTH Black Iron Palace & Emerald Plains
    group.position.set(0, 118, 20);

    const hullMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: this.skyUniforms.uTime,
        uSunDir: this.skyUniforms.uSunDir,
        uFogColor: { value: TIME_PRESETS.afternoon.fogColor.clone() },
        uSunColor: this.skyUniforms.uSunColor
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        varying vec3 vLocalPos;
        varying vec3 vWorldNorm;
        void main() {
          vLocalPos = position;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vWorldNorm = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uFogColor;
        uniform vec3 uSunColor;
        varying vec3 vWorldPos;
        varying vec3 vLocalPos;
        varying vec3 vWorldNorm;

        void main() {
          // The ring lies in local XY before its mesh rotation.
          float r = length(vLocalPos.xy);
          float ang = atan(vLocalPos.y, vLocalPos.x);

          // Procedural riveted dark-iron plate ribs & concentric structural rings
          float ringRib = smoothstep(0.86, 0.96, abs(sin(r * 0.24)));
          float spokeRib = smoothstep(0.92, 0.98, abs(sin(ang * 24.0)));
          float girder = max(ringRib, spokeRib);

          vec3 steelBase = vec3(0.08, 0.11, 0.16);
          vec3 steelRib = vec3(0.18, 0.22, 0.28);
          vec3 col = mix(steelBase, steelRib, girder);

          // Warm golden rim-light along outer cantilever edge + subtle structural beacons
          float sunLit = max(dot(vWorldNorm, normalize(uSunDir)), 0.0);
          col += uSunColor * sunLit * 0.22;
          float beacon = smoothstep(0.992, 0.999, sin(ang * 16.0) * sin(r * 0.12));
          col += vec3(1.2, 0.82, 0.35) * beacon * 0.7;

          // Strong atmospheric aerial perspective so it looks 5 kilometers away in the heavens!
          float dist = length(cameraPosition - vWorldPos);
          float haze = smoothstep(95.0, 340.0, dist);
          col = mix(col, uFogColor * 0.95, clamp(haze * 0.74, 0.18, 0.76));

          // Soft outer cloud-veil fade at extreme edge
          float alpha = (1.0 - smoothstep(175.0, 235.0, r)) * 0.8;
          gl_FragColor = vec4(col, alpha);
        }
      `
    });
    this.floor2HullMat = hullMat;

    // Sweeping Cantilever Steel Continent Ring overhead (visible both North & South!)
    const ringUnderside = new THREE.Mesh(new THREE.RingGeometry(78, 232, 72, 6), hullMat);
    ringUnderside.rotation.x = Math.PI / 2;
    group.add(ringUnderside);

    // Subtle Distant Atmospheric Cloud Belt veiling the outer underside
    const cloudBeltMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: this.skyUniforms.uTime,
        uSunColor: this.skyUniforms.uSunColor,
        uDay: { value: 1 }
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uSunColor;
        uniform float uDay;
        varying vec2 vUv;
        void main() {
          float w = sin(vUv.x * 37.69911 + uTime * 0.25) * 0.5 + 0.5;
          float w2 = cos(vUv.x * 18.84956 - uTime * 0.18) * 0.5 + 0.5;
          float band = sin(vUv.y * 3.14159);
          float a = band * band * (0.14 + 0.22 * w * w2);
          gl_FragColor = vec4(mix(vec3(0.88, 0.92, 0.97), uSunColor, 0.28) * uDay, a);
        }
      `
    });
    const cloudBelt = new THREE.Mesh(new THREE.CylinderGeometry(165, 195, 28, 64, 1, true), cloudBeltMat);
    cloudBelt.position.y = -14;
    group.add(cloudBelt);
    this.cloudBelt = cloudBelt;

    this.floor2Group = group;
    this.scene.add(group);
  }

  /* =========================================================
   * 3. TEXTURED ROLLING TERRAIN + WINDING FLAGSTONE COBBLE ROAD
   * ========================================================= */
  _buildFoothills() {
    this.scene.add(buildHills(this.christmasMode), hillWoods(this.christmasMode));
  }

  _buildTerrainAndCobbleRoad() {
    const segs = 136;
    const terrainGeo = new THREE.PlaneGeometry(280, 280, segs, segs);
    terrainGeo.rotateX(-Math.PI / 2);
    const pos = terrainGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i) + 46;
      pos.setZ(i, z);
      pos.setY(i, getTerrainHeight(x, z));
    }
    terrainGeo.computeVertexNormals();

    const terrainMat = new THREE.MeshStandardMaterial({
      map: this.christmasMode ? makeWinterSnowGroundTexture() : makeGroundMeadowTexture(),
      color: this.christmasMode ? 0xe4ecf5 : 0xffffff,
      roughness: this.christmasMode ? 0.88 : 0.92,
      metalness: 0.02
    });
    meadowGround(terrainMat, this.christmasMode);
    const terrain = new THREE.Mesh(terrainGeo, terrainMat);
    terrain.receiveShadow = true;
    this.scene.add(terrain);

    // Town of Beginnings Paved European Fan-Cobblestone Plaza (stops cleanly at the Castle Security Moat z = -23.6!)
    const plazaDeck = new THREE.Mesh(new THREE.BoxGeometry(62, 0.4, 52.6), this.mats.plazaCobbleMat);
    plazaDeck.position.set(0, -0.16, 2.7);
    plazaDeck.receiveShadow = true;
    this.scene.add(plazaDeck);

    // Winding Textured Flagstone Road Ribbon from South Gate (z=26) to Labyrinth Citadel (z=108)!
    const roadSegs = 60;
    const roadW = 5.4;
    const roadVerts = [];
    const roadUvs = [];
    const roadIdx = [];
    for (let i = 0; i <= roadSegs; i++) {
      const t = i / roadSegs;
      const z = 25.5 + t * 83.0;
      const cx = getRoadCenterX(z);
      const yL = getTerrainHeight(cx - roadW / 2, z) + 0.08;
      const yR = getTerrainHeight(cx + roadW / 2, z) + 0.08;
      roadVerts.push(cx - roadW / 2, yL, z, cx + roadW / 2, yR, z);
      roadUvs.push(0, t * 1.5, 0.1, t * 1.5);
      if (i < roadSegs) {
        const b = i * 2;
        roadIdx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
      }
    }
    const roadGeo = new THREE.BufferGeometry();
    roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadVerts, 3));
    roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUvs, 2));
    roadGeo.setIndex(roadIdx);
    roadGeo.computeVertexNormals();

    const roadMat = this.mats.plazaCobbleMat.clone();
    // 以 UV 控制比例，讓顏色、法線和粗糙度貼圖共用同一組石紋。
    roadMat.normalScale.set(.92,.92);
    roadMat.color = new THREE.Color(this.christmasMode ? 0xcad2de : 0xd2c4aa);
    // 路緣讓草皮不規則地蓋過石板。
    roadMat.onBeforeCompile = shader => {
      shader.vertexShader = 'varying vec4 verge;\n' + shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nverge=vec4(position,uv.x*10.);');
      shader.fragmentShader = 'varying vec4 verge;\n' + turfNoise + shader.fragmentShader.replace('#include <map_fragment>', `
        float rim=min(verge.w,1.-verge.w)*5.4;
        float ragged=.10+.34*turfNoise(verge.xz*1.3)+.16*turfNoise(verge.xz*4.7);
        if(rim<ragged) discard;
        #include <map_fragment>
        diffuseColor.rgb*=mix(.52,1.,smoothstep(ragged,ragged+.55,rim));
        diffuseColor.rgb*=1.+.10*sin(verge.z*.31)*sin(verge.x*.7+verge.z*.13);`);
    };
    const roadMesh = new THREE.Mesh(roadGeo, roadMat);
    roadMesh.receiveShadow = true;
    this.scene.add(roadMesh);

    // Rustic Wooden Road-Side Fence Posts & Stone Milestones lining the Emerald Plains road!
    const fence = new THREE.Group();
    const postGeo = new THREE.CylinderGeometry(0.075, 0.11, 1.25, 7);
    const railGeo = new THREE.BoxGeometry(0.07, 0.11, 1);
    const at = (z, side) => {
      const x = getRoadCenterX(z) + side;
      return new THREE.Vector3(x, getTerrainHeight(x, z), z);
    };
    const fenceStart = this.christmasMode ? 36.2 : 32;
    const railed = (z, side) => z >= fenceStart && z <= 90 && !(Math.floor(z) % 12 === 0 && side > 0);
    for (let z = fenceStart; z <= 94.2; z += 4.2) {
      for (const side of [-3.3, 3.3]) {
        if (!railed(z, side) && !railed(z - 4.2, side)) continue;
        const a = at(z, side), b = at(z + 4.2, side);
        const post = new THREE.Mesh(postGeo, this.mats.oakWoodMat);
        post.position.copy(a).y += .5;
        post.rotation.set(.05 * Math.sin(z * 3), z, .05 * Math.cos(z * 5));
        post.castShadow = post.receiveShadow = true;
        fence.add(post);
        if (!railed(z, side)) continue;
        // 橫桿兩端都落在木樁上，隨坡度傾斜。
        for (const h of [.5, .92]) {
          const rail = new THREE.Mesh(railGeo, this.mats.oakWoodMat);
          rail.position.lerpVectors(a, b, .5).y += h;
          rail.lookAt(b.x, b.y + h, b.z);
          rail.scale.z = a.distanceTo(b) + .2;
          rail.castShadow = rail.receiveShadow = true;
          fence.add(rail);
        }
      }
    }
    this.scene.add(bake(fence));

    // Raised Radial Carved Marble Teleport Gate Amphitheater Dais at Spawn (0, 0, 0)
    const paving = new THREE.MeshStandardMaterial({
      map: daisTexture(8), color: 0xd8d2c8, roughnessMap: this.mats.limestoneMat.roughnessMap, roughness: .72, metalness: 0
    });
    const step = new THREE.MeshStandardMaterial({ color: 0x8f836e, roughness: .82 });
    const apron = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 6.6, 0.11, 72), step);
    apron.position.y = .085;
    apron.receiveShadow = true;
    this.scene.add(apron);
    const spawnPad = new THREE.Mesh(new THREE.CylinderGeometry(5.8, 5.86, 0.22, 72), [step, paving, step]);
    spawnPad.position.set(0, 0.08, 0);
    spawnPad.receiveShadow = true;
    this.scene.add(spawnPad);

    const spawnRing = new THREE.Mesh(new THREE.TorusGeometry(5.65, 0.045, 8, 96), this.mats.brassMat);
    spawnRing.rotation.x = Math.PI / 2;
    spawnRing.position.set(0, 0.185, 0);
    this.scene.add(spawnRing);

    this.sealMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(10.0, 10.0),
      new THREE.MeshBasicMaterial({
        map: makeTeleportSealTexture(),
        transparent: true,
        opacity: 0.4,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    this.sealMesh.rotation.x = -Math.PI / 2;
    this.sealMesh.position.set(0, 0.21, 0);
    this.scene.add(this.sealMesh);
  }

  /* =========================================================
   * 4. CANON TOWN OF BEGINNINGS (BLACK IRON PALACE + TUDOR PLAZA)
   * ========================================================= */
  _buildCanonTownOfBeginnings() {
    // North: True Canon Walk-In Black Iron Palace (Hagia-Sophia Hall + Security Moat + 21m Monument of Life!)
    this.palaceCtrl = buildBlackIronPalace(this.mats);
    clearOldShell(this.palaceCtrl.group, this.mats);
    this.palaceCtrl.group.add(buildCastle(this.mats));
    this.palaceCtrl.group.position.set(0, 0, -51);
    this.scene.add(this.palaceCtrl.group);
    const columns = new Set();
    this.palaceCtrl.group.traverse(({ material }) => { if (material?.name === 'hall column') columns.add(material); });
    columns.forEach(material => this.sight.patch(material));
    // 大廳的兩道光柱在高動態合成下過亮，會蓋住石碑上的名字。
    // 石材方塊按實際尺寸鋪貼圖，長條的橋面與矮牆才不會拉長石紋。
    this.palaceCtrl.group.traverse(({ geometry, material }) => {
      if (material === this.mats.limestoneMat && geometry.type === 'BoxGeometry') {
        const { width: w, height: h, depth: d } = geometry.parameters, uv = geometry.attributes.uv;
        const repeat = material.map.repeat, tile = 3.2;
        const sizes = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
        for (let i = 0; i < uv.count; i++) {
          const [u, v] = sizes[i >> 2];
          uv.setXY(i, uv.getX(i) * u / (tile * repeat.x), uv.getY(i) * v / (tile * repeat.y));
        }
      }
      if (material?.isShaderMaterial) material.fragmentShader = material.fragmentShader.replace('vert * 0.085', 'vert * 0.022');
    });

    // SAO Launch-Day Festival Pennant Bunting & Warm Overhead Lantern Garlands along East/West Tudor Streets!
    this.scene.add(bake(buildPlazaBuntingGarlands(this.mats)));

    // Live-engrave real GitHub Floor Keepers from ../../builders.json onto the 3D Monument of Life!
    this._liveBuilders = [];
    fetch('../../builders.json', { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : []))
      .then(list => {
        if (Array.isArray(list) && list.length) {
          this._liveBuilders = list;
          this.palaceCtrl.updateBuilders(list);
        }
      })
      .catch(() => {});

    // Solid colliders ONLY on the flanking front fortress walls (leaving the 10m Moat Bridge & Open Gate walkable!)
    this.colliders.push({ x: -12.5, z: -32.8, r: 6.2, top: 20 });
    this.colliders.push({ x: 12.5, z: -32.8, r: 6.2, top: 20 });
    for (const x of [-22, 22]) this.colliders.push({ x, z: -33.6, r: 5, top: 20 }, { x, z: -73.8, r: 4.4, top: 20 });

    // Interactive Monument of Life Inspector inside the Grand Public Hall
    this.interactables.push({
      id: 'monument_of_life',
      name: '黑鐵宮・生命之碑（Monument of Life）',
      role: 'CARDINAL SYSTEM REGISTRY',
      x: 0, y: 3.5, z: -61.5,
      radius: 10.5,
      type: 'monument'
    });

    this.houses = buildMarketStreet(this.mats, this.scene, this.colliders, (...model) => this._model(...model));

    // 燈柱另用一份會變透的材質，同樣的鐵件別處不受影響。
    const lampLook = new Map(), dressed = material => {
      if (!lampLook.has(material)) lampLook.set(material, this.sight.patch(material.clone()));
      return lampLook.get(material);
    };
    // Ornate Wrought-Iron Plaza Streetlamps lining the Teleport Gate Square
    [
      [-12.5, -12, 0], [12.5, -12, Math.PI],
      [-14.3, 1.1, 0], [14.3, 0.6, Math.PI],
      [-12.5, 18, 0], [12.5, 18, Math.PI]
    ].forEach(([lx, lz, rot]) => {
      const lamp = buildStreetLamp(this.mats);
      lamp.children.at(-1).material = this.mats.warmLanternMat;
      lamp.position.set(lx, 0.04, lz);
      lamp.rotation.y = rot;
      const baked = bake(lamp);
      for (const mesh of baked.children) if (mesh.material !== this.mats.warmLanternMat) mesh.material = dressed(mesh.material);
      this._plazaStreetLamps.push(baked);
      this.scene.add(baked);
    });

    // 路燈、火盆與店門燈籠在傍晚照亮周圍的石板。
    const lanterns = [
      ...[[-11.7, -12], [11.7, -12], [-13.5, 1.1], [13.5, .6], [-11.7, 18], [11.7, 18]].map(([x, z]) => [x, 3.7, z, 1]),
      ...[[-7.2, -22], [7.2, -22], [-7.6, 18.8], [7.6, 18.8]].map(([x, z]) => [x, 2.7, z, .8]),
      ...[[-17.4, -9.7], [-17.4, 4.6], [-17.4, 15.9], [17.4, -2], [17.4, 5.5], [17.4, 21]].map(([x, z]) => [x, 2.3, z, .7]),
      ...[-4.9, 4.9].map(x => [x, 2.7, 101.5, 2.4])
    ];
    lanterns.forEach((lamp, i) => this.cinemaPipeline?.lamps[i].set(...lamp));

    // Carved Plaza Stone Benches & Flowering Shrub Planters framing the Teleport Square
    this._procBenchesGroup = new THREE.Group();
    [
      [-11.8, -5.5, Math.PI / 2],
      [11.8, -5.5, -Math.PI / 2],
      [-11.8, 12.2, Math.PI / 2],
      [11.8, 12.2, -Math.PI / 2]
    ].forEach(([bx, bz, rot]) => {
      const prop = buildStonePlanterAndBench(this.mats);
      prop.position.set(bx, 0.04, bz);
      prop.rotation.y = rot;
      this._procBenchesGroup.add(prop);
    });
    this.scene.add(this._procBenchesGroup);

    // Blacksmith Wooden Armory Stall (East Plaza — Frame-1 fallback upgraded to sculpted env_blacksmith_stall.glb!)
    const stall = new THREE.Group();
    stall.position.set(13.8, 0.04, 4.8);
    stall.rotation.y = -Math.PI * 0.45;
    const counter = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.05, 1.35), this.mats.oakWoodMat);
    counter.position.y = 0.52;
    counter.castShadow = true;
    stall.add(counter);
    [-2.0, 2.0].forEach(px => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 3.1, 8), this.mats.oakWoodMat);
      post.position.set(px, 1.55, -0.5);
      stall.add(post);
    });
    const canopy = new THREE.Mesh(
      new THREE.BoxGeometry(4.8, 0.14, 2.3),
      new THREE.MeshStandardMaterial({ color: 0x8d202e, roughness: 0.76 })
    );
    canopy.position.set(0, 3.08, 0);
    canopy.rotation.x = 0.18;
    canopy.castShadow = true;
    stall.add(canopy);
    this._procStall = stall;
    this.scene.add(stall);
    this.colliders.push({ x: 13.8, z: 4.8, r: 2.3, spanX: 2.1, spanZ: 2.9, top: 4 });
    // West Plaza Market Cart collider (matches env_market_cart.glb)
    this.colliders.push({ x: -12.8, z: 6.0, r: 2.1, spanX: 2.1, spanZ: 1.7, top: 3.3 });

    // South Monumental Vaulted European Medieval Gatehouse leading out to Emerald Plains
    const gate = buildSouthGatehouse(this.mats);
    gate.position.set(0, 0, 26);
    this._procGate = gate;
    this.scene.add(gate);
    // 通道兩側的牆距離中線 2.1 公尺。
    for (const x of [-7.2, 7.2]) this.colliders.push({ x, z: 25.3, halfX: 5.1, halfZ: 2.6, top: 14, soft: true });
    for (const x of [-8, 8]) this.colliders.push({ x, z: 25.9, r: 2.9, top: 14, soft: true });

    // Vertex-Cloth Wind Banners fluttering across the Black Iron Palace & South Gate
    const clothMat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: {
        uTime: this.windTimeUniform,
        uColorA: { value: new THREE.Color(0x8e192a) },
        uColorB: { value: new THREE.Color(0xd8b878) }
      },
      vertexShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 p = position;
          float pin = 1.0 - uv.y;
          p.z += sin(uv.y * 5.2 - uTime * 3.6 + p.x * 2.0) * 0.25 * pin;
          p.x += cos(uv.y * 3.5 - uTime * 2.8) * 0.08 * pin;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        varying vec2 vUv;
        void main() {
          float hem = vUv.y - abs(vUv.x - .5) * .29;
          if (hem < .0) discard;
          float border = step(.045, min(vUv.x,1.-vUv.x)) * step(.02,hem);
          vec2 q = abs((vUv - vec2(.5,.57)) * vec2(1.,4.));
          float crest = 1.-smoothstep(.46,.49, max(q.x*1.6,q.y)+min(q.x*1.6,q.y)*2.);
          crest = max(crest,1.-smoothstep(.01,.025,abs(length(q)-.247)));
          vec3 col = mix(uColorB, uColorA, border);
          col = mix(col, uColorB, crest);
          col *= .48 + .12 * sin(vUv.y * 10.0) + .1*cos(15.*vUv.x+vUv.y*4.);
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    // The temporary gate carries its own banners.
    this._procGateBanners = new THREE.Group();
    [
      [-6.8, 7.8, 22.6], [6.8, 7.8, 22.6]
    ].forEach(([bx, by, bz]) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 4.7, 4, 14), clothMat);
      m.position.set(bx, by, bz);
      this._procGateBanners.add(m);
    });
    this.scene.add(this._procGateBanners);
    for (const x of [-7.3,7.3]) {
      const rod = new THREE.Mesh(new THREE.BoxGeometry(2,.11,.6),this.mats.brassMat);
      rod.position.set(x,16,-29.88);
      const banner = new THREE.Mesh(new THREE.PlaneGeometry(1.56,6.24,8,20),clothMat);
      banner.position.set(x,12.88,-29.62);
      this.scene.add(rod,banner);
    }
  }

  /* =========================================================
   * 5. CUSTOM GLSL CAUSTICS + FRESNEL PLAZA FOUNTAIN
   *    (Hollow Carved Travertine Basin — ZERO Z-fighting!)
   * ========================================================= */
  _buildCausticsFountain() {
    const fGroup = new THREE.Group();
    fGroup.position.set(0, 0, 12.2);
    this.fountainGroup = fGroup;
    const stoneGroup = new THREE.Group();
    this._procFountainStone = stoneGroup;
    fGroup.add(stoneGroup);
    // Use smooth carved travertine/marble (NOT coarse stretched castle bricks!) for the fountain sculpture
    const stone = this.mats.marbleDaisMat;
    const brass = this.mats.brassMat;

    // Sculpted Outer Basin Wall (OPEN-ENDED hollow cylinder + sunken wet stone floor so water NEVER Z-fights!)
    const basinOuter = new THREE.Mesh(new THREE.CylinderGeometry(3.88, 4.08, 0.72, 48, 1, true), stone);
    basinOuter.position.y = 0.36;
    basinOuter.castShadow = true;
    basinOuter.receiveShadow = true;
    stoneGroup.add(basinOuter);

    const basinInner = new THREE.Mesh(
      new THREE.CylinderGeometry(3.52, 3.52, 0.68, 48, 1, true),
      new THREE.MeshStandardMaterial({ color: 0x3b4e54, roughness: 0.42, metalness: 0.08, side: THREE.BackSide })
    );
    basinInner.position.y = 0.34;
    stoneGroup.add(basinInner);

    // Sunken wet basin floor safely at y = 0.14 (far below water at y = 0.60 -> ZERO radial Z-fighting!)
    const basinFloor = new THREE.Mesh(
      new THREE.CircleGeometry(3.58, 40),
      new THREE.MeshStandardMaterial({ color: 0x163842, roughness: 0.55, metalness: 0.1 })
    );
    basinFloor.rotation.x = -Math.PI / 2;
    basinFloor.position.y = 0.14;
    stoneGroup.add(basinFloor);

    const outerRim = new THREE.Mesh(new THREE.TorusGeometry(3.72, 0.24, 14, 48), stone);
    outerRim.rotation.x = Math.PI / 2;
    outerRim.position.y = 0.72;
    outerRim.castShadow = true;
    stoneGroup.add(outerRim);

    // Stepped Fluted Pedestal + Carved Double-Tier Bowls + Sculpted Bronze Urn Finial (NO raw octahedron!)
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.18, 0.55, 24), stone);
    plinth.position.y = 0.38;
    stoneGroup.add(plinth);

    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.68, 2.3, 20), stone);
    pedestal.position.y = 1.65;
    pedestal.castShadow = true;
    stoneGroup.add(pedestal);

    const bowlUpper = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 0.42, 0.46, 32), stone);
    bowlUpper.position.y = 2.75;
    bowlUpper.castShadow = true;
    stoneGroup.add(bowlUpper);
    const bowlLip = new THREE.Mesh(new THREE.TorusGeometry(1.52, 0.09, 10, 36), stone);
    bowlLip.rotation.x = Math.PI / 2;
    bowlLip.position.y = 2.98;
    stoneGroup.add(bowlLip);

    const urnNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.34, 0.58, 16), brass);
    urnNeck.position.y = 3.24;
    stoneGroup.add(urnNeck);
    const urnSpout = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12), brass);
    urnSpout.position.y = 3.54;
    stoneGroup.add(urnSpout);

    const waterMat = new THREE.ShaderMaterial({
      transparent: true,
      uniforms: {
        uTime: this.windTimeUniform,
        uSunDir: this.skyUniforms.uSunDir,
        uHorizon: this.skyUniforms.uHorizon
      },
      vertexShader: /* glsl */ `
        uniform float uTime;
        varying vec3 vWorldPos;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 p = position;
          float d = length(p.xy);
          p.z += sin(d * 5.2 - uTime * 3.8) * 0.024 + cos(p.x * 3.6 + uTime * 2.4) * 0.012;
          vec4 wp = modelMatrix * vec4(p, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uHorizon;
        varying vec3 vWorldPos;
        varying vec2 vUv;
        float caustics(vec2 p, float t) {
          float v = sin(p.x * 6.5 + t * 2.2 + sin(p.y * 5.5 - t * 1.7))
                  + sin(p.y * 7.2 - t * 2.5 + cos(p.x * 6.0 + t * 1.9))
                  + sin((p.x + p.y) * 5.0 + t * 1.6);
          return pow(clamp(v * 0.25 + 0.5, 0.0, 1.0), 4.0);
        }
        void main() {
          vec2 p = (vUv - 0.5) * 6.0;
          float r = length(p);
          vec3 N = normalize(vec3(cos(r * 5.2 - uTime * 3.8) * p.x * 0.14, 1.0, cos(r * 5.2 - uTime * 3.8) * p.y * 0.14));
          vec3 V = normalize(cameraPosition - vWorldPos);
          float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);
          vec3 waterCol = mix(vec3(0.04, 0.24, 0.34), vec3(0.14, 0.52, 0.62), clamp(1.0 - r * 0.22, 0.0, 1.0));
          waterCol += vec3(0.62, 0.90, 0.98) * caustics(p, uTime) * 0.65;
          vec3 col = mix(waterCol, uHorizon * 0.98, fresnel * 0.58);
          vec3 H = normalize(normalize(uSunDir) + V);
          col += vec3(1.5, 1.4, 1.2) * pow(max(dot(N, H), 0.0), 96.0) * 1.1;
          gl_FragColor = vec4(col, 0.92);
        }
      `
    });
    const waterMesh = new THREE.Mesh(new THREE.CircleGeometry(3.56, 48), waterMat);
    waterMesh.rotation.x = -Math.PI / 2;
    waterMesh.position.y = 0.60;
    this.fountainWater = waterMesh;
    fGroup.add(waterMesh);

    // GPU Fountain Spray Droplets
    const sprayN = 240;
    const spraySeeds = new Float32Array(sprayN * 3);
    for (let i = 0; i < sprayN; i++) {
      spraySeeds[i * 3] = Math.random() * Math.PI * 2;
      spraySeeds[i * 3 + 1] = 0.4 + Math.random() * 0.8;
      spraySeeds[i * 3 + 2] = Math.random();
    }
    const sprayGeo = new THREE.BufferGeometry();
    sprayGeo.setAttribute('position', new THREE.BufferAttribute(spraySeeds, 3));
    const sprayMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: this.windTimeUniform },
      vertexShader: /* glsl */ `
        uniform float uTime;
        varying float vAlpha;
        void main() {
          float ang = position.x, spd = position.y, life = fract(uTime * 0.92 + position.z);
          float r = life * 1.65 * spd;
          float y = 2.85 + life * 2.1 - life * life * 4.25;
          vec3 p = vec3(cos(ang) * r, max(0.66, y), sin(ang) * r);
          vAlpha = sin(life * 3.14159) * 0.85;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = clamp(24.0 / max(-mv.z, 0.5), 2.0, 8.5);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vAlpha;
        void main() {
          float a = smoothstep(0.5, 0.1, length(gl_PointCoord - 0.5)) * vAlpha;
          gl_FragColor = vec4(0.86, 0.97, 1.0, a);
        }
      `
    });
    const sprayPoints = new THREE.Points(sprayGeo, sprayMat);
    this.fountainSpray = sprayPoints;
    fGroup.add(sprayPoints);

    this.scene.add(fGroup);
    this.colliders.push({ x: 0, z: 12.2, r: 3.45, view: 1.4, top: 5 });
  }

  /* =========================================================
   * 6. CLUMPED MEADOW GRASS + DRIFTS OF WILDFLOWERS
   * ========================================================= */
  _buildGpuEmeraldGrassAndWildflowers() {
    this.walker = { value: this.player };
    const winter = this.christmasMode;
    this.meadow = plantMeadow({
      scene: this.scene, snow: winter, player: this.walker, height: getTerrainHeight, area: [-88, 88, -76, 124],
      room: (x, z) => {
        // 城內與城牆外的鋪石邊。
        if (Math.abs(x) < 35 && z < 29.2) return 0;
        const road = Math.abs(x - getRoadCenterX(z)) - 2.65;
        if (z < 110 && road < 0 || Math.hypot(x, z - 122) < 16.5) return 0;
        // 聖誕道具四周留空。
        if (winter && (Math.hypot(x - 7, z - 35) < 1.9 || Math.hypot(x - 19, z - 49.5) < 3.2)) return 0;
        return z < 110 ? .6 + .4 * THREE.MathUtils.smoothstep(road, 0, 2.4) : 1;
      }
    });
  }

  /* =========================================================
   * 7. ORGANIC ALPHA-CARD OAK TREES + GOTHIC LABYRINTH CITADEL
   * ========================================================= */
  _buildOrganicTreesAndLabyrinth() {
    // Organic Forked-Branch Alpha-Card Oak Trees framing Town Gate & Rolling Plains!
    const treeSpots = [
      [-16, 36], [17, 38], [-27, 50], [25, 53], [-15, 64], [20, 68],
      [-33, 76], [31, 80], [-21, 92], [23, 95], [-40, 44], [38, 46],
      [-34, 31], [34, 33], [-44, 66], [42, 69],
    // Ornamental courtyard oaks flanking the Moat approach to the Black Iron Palace
      [-14.5, -20], [14.5, -20], [-14.4, -10], [14.4,-9], [-14.3, 15], [14.3,15]
    ];
    this.forest = forest(this.scene, this.christmasMode);
    this.sight.patch(this.forest.material);
    treeSpots.forEach(([tx, tz], idx) => {
      // 聖誕活動在這裡擺放雪松。
      if (tz < 26 && this.christmasMode) return;
      const ty = tz < 26 ? 0.04 : getTerrainHeight(tx, tz);
      this.forest.plant('oak', tx, ty, tz, (tz < 26 ? 1.22 : 1.45) + (idx % 4) * .14);
      this.colliders.push({ x: tx, z: tz, r: 0.85 });
    });
    plantWoods((kind, x, y, z, size) => {
      this.forest.plant(kind, x, y, z, size);
      // 玩家走得到的樹才需要碰撞。
      if (Math.abs(x) < 68 && z > -66 && z < 110) this.colliders.push({ x, z, r: .5 * size });
    }, getTerrainHeight);
    // 樹腳與岩石邊的灌木，讓物件和地面相接。
    treeSpots.filter(([,z]) => z > 26).forEach(([x,z], i) => {
      for (let k = 0; k < 3; k++) {
        const a = i * 1.7 + k * 2.2, r = 2 + (i + k) % 3 * .7;
        const bx = x + r * Math.cos(a), bz = z + r * Math.sin(a);
        if (Math.abs(bx - getRoadCenterX(bz)) < 4.4 || bz < 29) continue;
        this.forest.plant(k === 1 ? 'broom' : 'shrub', bx, getTerrainHeight(bx,bz) + .02, bz, .62 + .12 * ((i + k) % 4));
      }
    });

    // 切面岩塊，朝上的面長青苔。旁邊各有一塊落石。
    const granite = mossy(this.mats.boulderMat.clone(), this.christmasMode);
    granite.color.setRGB(1.75, 1.66, 1.5);
    granite.normalScale.set(.45, .45);
    const rocks = new THREE.Group();
    [
      [-11, 34], [12, 41], [-22, 46], [19, 58], [-12, 62], [27, 66],
      [-29, 72], [15, 78], [-18, 86], [21, 88], [-35, 58], [34, 52],
      [-9, 74], [9, 92]
    ].forEach(([rx, rz], idx) => {
      for (const [dx, dz, size] of [[0, 0, 1.15 + idx % 3 * .32], [1.7, .9, .52], [-1.1, 1.5, .34]]) {
        const rock = new THREE.Mesh(boulderGeometry(idx * 3 + Math.round(size * 10)), granite);
        const x = rx + dx, z = rz + dz;
        rock.position.set(x, getTerrainHeight(x, z) + size * .26, z);
        rock.rotation.y = idx * 1.1 + dx;
        rock.scale.setScalar(size);
        rock.castShadow = rock.receiveShadow = true;
        rocks.add(rock);
      }
    });
    this.scene.add(bake(rocks));

    // Monumental Weathered Gothic Stone Labyrinth Citadel (z = 122 — upgraded to sculpted env_labyrinth_tower.glb!)
    const citadel = buildLabyrinthCitadel(this.mats);
    citadel.position.set(0, 0, 122);
    this._procCitadel = citadel;
    this.scene.add(citadel);
    this.colliders.push({ x: 0, z: 122, r: 13.5, top: 40 });
    // 塔門兩側往前伸出的扶壁。
    for (const x of [-7, 7]) this.colliders.push({ x, z: 107.2, halfX: 1.3, halfZ: 3.4, top: 13 });
    for (const x of [-3.75, 3.75]) this.colliders.push({ x, z: 108.7, halfX: .95, halfZ: 1.4, top: 10 });
    for (const x of [-4.9, 4.9]) this.colliders.push({ x, z: 101.5, r: .8 });

    this.interactables.push({
      id: 'labyrinth_gate',
      x: 0, y: 3.4, z: 105.0,
      radius: 6.5,
      type: 'boss_gate'
    });
  }

  /* =========================================================
   * 8. SILKY FRESNEL GOD-RAYS + 3,000 GPU DANDELION MOTES
   * ========================================================= */
  _buildVolumetricRaysAndParticles() {
    // 3,000 GPU-Animated Dandelion Motes
    const PCOUNT = 3000;
    const pPos = new Float32Array(PCOUNT * 3);
    const pSeed = new Float32Array(PCOUNT);
    for (let i = 0; i < PCOUNT; i++) {
      pPos[i * 3] = (Math.random() - 0.5) * 140;
      pPos[i * 3 + 1] = 0.6 + Math.random() * 18;
      pPos[i * 3 + 2] = -32 + Math.random() * 145;
      pSeed[i] = Math.random() * 6.283;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    pGeo.setAttribute('aSeed', new THREE.BufferAttribute(pSeed, 1));
    const pMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: this.windTimeUniform, uColor: this.skyUniforms.uSunColor },
      vertexShader: /* glsl */ `
        attribute float aSeed;
        uniform float uTime;
        varying float vAlpha;
        void main() {
          vec3 p = position;
          p.x += sin(uTime * 0.45 + aSeed) * 2.2;
          p.y += sin(uTime * 0.8 + aSeed * 1.7) * 0.85;
          p.z += cos(uTime * 0.35 + aSeed) * 1.6;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float dist = -mv.z;
          vAlpha = smoothstep(95.0, 20.0, dist) * (0.4 + 0.45 * sin(uTime * 2.1 + aSeed));
          gl_PointSize = clamp(24.0 / max(dist, 1.0), 1.5, 5.5);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        varying float vAlpha;
        void main() {
          float a = smoothstep(0.5, 0.05, length(gl_PointCoord - 0.5)) * vAlpha;
          gl_FragColor = vec4(uColor * 1.15, a);
        }
      `
    });
    this._dandelionMotes = new THREE.Points(pGeo, pMat);
    this.scene.add(this._dandelionMotes);
  }

  _buildTeleportBeam() {
    this.beamUniforms = { uTime: this.windTimeUniform, uAlpha: { value: 0.72 } };
    const beamMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: this.beamUniforms,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying float vFacing;
        void main() {
          vUv = uv;
          vec4 eye = modelViewMatrix * vec4(position, 1.0);
          vFacing = abs(dot(normalize(normalMatrix * normal), normalize(eye.xyz)));
          gl_Position = projectionMatrix * eye;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uAlpha;
        varying vec2 vUv;
        varying float vFacing;
        void main() {
          float h1 = sin(vUv.x * 18.849 + vUv.y * 16.0 - uTime * 5.2);
          float h2 = cos(vUv.x * 12.566 - vUv.y * 12.0 - uTime * 3.8);
          float ribbons = smoothstep(0.35, 0.96, h1 * 0.6 + h2 * 0.4);
          float vertFade = smoothstep(0.0, 0.14, vUv.y) * smoothstep(1.0, 0.12, vUv.y);
          vec3 col = mix(vec3(0.28, 0.82, 1.0), vec3(0.92, 0.99, 1.0), ribbons);
          gl_FragColor = vec4(col * .8, (0.14 + ribbons * 0.58) * vertFade * uAlpha * smoothstep(0.0, 0.85, vFacing));
        }
      `
    });
    this.teleportBeam = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.2, 34, 32, 1, true), beamMat);
    this.teleportBeam.position.set(0, 17, 0);
    this.scene.add(this.teleportBeam);

    // Rising Blue-White Digital SAO Teleport Energy Motes shimmering around the Gate Ring
    const tpN = 140;
    const tpSeeds = new Float32Array(tpN * 3);
    for (let i = 0; i < tpN; i++) {
      tpSeeds[i * 3] = Math.random() * Math.PI * 2;
      tpSeeds[i * 3 + 1] = 1.6 + Math.random() * 4.0;
      tpSeeds[i * 3 + 2] = Math.random();
    }
    const tpGeo = new THREE.BufferGeometry();
    tpGeo.setAttribute('position', new THREE.BufferAttribute(tpSeeds, 3));
    const tpMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: this.windTimeUniform },
      vertexShader: /* glsl */ `
        uniform float uTime;
        varying float vA;
        void main() {
          float life = fract(uTime * 0.28 + position.z);
          float ang = position.x + life * 1.4;
          float r = position.y * (1.0 - life * 0.18);
          vec3 p = vec3(cos(ang) * r, 0.25 + life * 9.5, sin(ang) * r);
          vA = sin(life * 3.14159) * 0.85;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = clamp(22.0 / max(-mv.z, 1.0), 2.0, 6.5);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vA;
        void main() {
          vec2 c = abs(gl_PointCoord - 0.5);
          float diamond = smoothstep(0.48, 0.22, c.x + c.y);
          gl_FragColor = vec4(0.58, 0.94, 1.0, diamond * vA);
        }
      `
    });
    this.scene.add(new THREE.Points(tpGeo, tpMat));
  }

  _buildPlayerAndNpcs() {
    this.playerRig = buildSwordsmanRig(0x171a22, 0xd8b878, this.weaponKey, 0x151822);
    this.playerRig.root.position.set(0, 0.19, 0);
    this.playerRig.root.rotation.y = Math.PI;
    // Soft contact shadow directly under Kirito's boots so he feels grounded on marble & stone
    if (this.mats.contactShadowMat) {
      const pShadow = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), this.mats.contactShadowMat);
      pShadow.rotation.x = -Math.PI / 2;
      pShadow.position.y = 0.225;
      this.footShadow = pShadow;
      this.scene.add(pShadow);
    }
    this.playerRig.root.traverse(skipCast);
    this.scene.add(this.playerRig.root);

    const cursorGeo = new THREE.OctahedronGeometry(0.105, 0);
    const greenCursor = new THREE.MeshStandardMaterial({ color: 0x42b7aa, emissive: 0x167066, metalness: .3 });
    const goldCursor = new THREE.MeshStandardMaterial({ color: 0xf6c85f, emissive: 0xa46a22, metalness: .3 });

    const npcSpecs = [
      {
        id: 'asuna',
        name: '細劍攻略夥伴・亞絲娜（Asuna）',
        role: 'FRONTLINE PARTNER',
        x: 10.0, z: 6.2, yaw: -1.45,
        coat: 0x7d232e, trim: 0xe6decb, weapon: 'rapier', hair: 0xc26e79,
        cursorMat: greenCursor,
      },
      {
        id: 'argo',
        name: '情報販「老鼠」阿爾戈（Argo）',
        role: 'INFORMATION BROKER // FREE F001 GUIDE',
        x: -10.0, z: 6.2, yaw: 1.48,
        coat: 0x5c4732, trim: 0xd8b878, weapon: 'sword', hair: 0x8a5b32,
        cursorMat: goldCursor,
      },
      {
        id: 'blacksmith',
        name: '起點之鎮・鍛造鐵匠大叔（Blacksmith）',
        role: 'TOWN OF BEGINNINGS ARMORY',
        x: 11.4, z: 3.1, yaw: -1.85,
        coat: 0x3b2c22, trim: 0xc29356, weapon: 'sword', hair: 0x2e231c,
        cursorMat: goldCursor,
      }
    ];

    this.npcRigs = {};
    npcSpecs.forEach(n => {
      const rig = buildSwordsmanRig(n.coat, n.trim, n.weapon, n.hair);
      rig.root.position.set(n.x, 0.04, n.z);
      rig.root.rotation.y = n.yaw;
      if (this.mats.contactShadowMat) {
        const sh = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.4), this.mats.contactShadowMat);
        sh.rotation.x = -Math.PI / 2;
        sh.position.y = 0.03;
        rig.root.add(sh);
      }
      rig.root.traverse(skipCast);
      this.scene.add(rig.root);
      this.npcRigs[n.id] = rig;

      const cursor = new THREE.Mesh(cursorGeo, n.cursorMat);
      cursor.position.set(n.x, 2.18, n.z);
      this.scene.add(cursor);
      this.npcCursors.push({ mesh: cursor, baseY: 2.18, phase: Math.random() * 6.28 });

      this.interactables.push({
        id: n.id, name: n.name,
        x: n.x, y: 1.8, z: n.z, radius: 3.6, type: 'npc'
      });
    });
  }

  /* =========================================================
   * 9. TOWERING KAYABA AKIHIKO GAME MASTER AVATAR FOR WARNING MODE!
   *    (Removed primitive peg-doll crowd; real 360° PBR .glb fellow adventurers spawn cleanly!)
   * ========================================================= */
  _buildKayabaWarningAvatar() {
    // ICONIC SAO EPISODE 1 GAME MASTER KAYABA AKIHIKO — 26m Towering Crimson-Robed Hologram over Black Iron Palace!
    const g = new THREE.Group();
    g.position.set(0, 44, -46);
    g.visible = false;

    const cloakMat = new THREE.MeshStandardMaterial({
      color: 0x7a0818,
      emissive: new THREE.Color(0x9b0d20),
      emissiveIntensity: 0.72,
      roughness: 0.42,
      metalness: 0.25,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide
    });
    const goldTrimMat = new THREE.MeshBasicMaterial({ color: 0xffd278, transparent: true, opacity: 0.9 });
    const voidFaceMat = new THREE.MeshBasicMaterial({ color: 0x050204 });

    // Sweeping colossal crimson robe silhouette (flowing downward toward the palace dome)
    const robe = new THREE.Mesh(new THREE.ConeGeometry(8.6, 25, 20, 1, true), cloakMat);
    robe.position.y = 0;
    g.add(robe);

    // Broad regal shoulders & raised outstretched Game Master sleeves
    const shoulders = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 5.2, 4.5, 16), cloakMat);
    shoulders.position.y = 11.4;
    g.add(shoulders);
    [-1, 1].forEach(side => {
      const sleeve = new THREE.Mesh(new THREE.ConeGeometry(2.3, 11.5, 12, 1, true), cloakMat);
      sleeve.position.set(side * 6.8, 10.6, 1.6);
      sleeve.rotation.z = side * 1.15;
      sleeve.rotation.x = 0.25;
      g.add(sleeve);
    });

    // Deep pointed hooded cowl concealing face in shadow
    const hood = new THREE.Mesh(new THREE.ConeGeometry(3.3, 6.2, 16), cloakMat);
    hood.position.set(0, 15.8, 0.3);
    g.add(hood);
    const faceVoid = new THREE.Mesh(new THREE.SphereGeometry(1.75, 14, 12), voidFaceMat);
    faceVoid.position.set(0, 14.4, 1.15);
    g.add(faceVoid);

    // Glowing Cardinal System Hex Halo Ring behind Kayaba
    const haloRing = new THREE.Mesh(new THREE.TorusGeometry(11.5, 0.22, 8, 6), goldTrimMat);
    haloRing.position.set(0, 13.5, -2.5);
    g.add(haloRing);
    const innerRing = new THREE.Mesh(new THREE.TorusGeometry(8.2, 0.12, 8, 36), new THREE.MeshBasicMaterial({ color: 0xff3b54, transparent: true, opacity: 0.8 }));
    innerRing.position.set(0, 13.5, -2.2);
    g.add(innerRing);

    const crimsonAura = new THREE.PointLight(0xff2240, 120, 95, 1.3);
    crimsonAura.position.set(0, 12, 8);
    g.add(crimsonAura);

    this.scene.add(g);
    this.kayabaGroup = g;
    this.kayabaHalo = haloRing;
  }

  async _tryLoadPlayerGlb() {
    const rig = this.playerRig;
    // Prefer the authored town animation and retain the shared auto-rig as fallback.
    const pRes = await loadTownPlayer();
    if (pRes) await this._warm(pRes.group);
    if (pRes && this.playerRig !== rig) {
      disposeTree(pRes.group);
    } else if (pRes) {
      this.playerRig.body.visible = false;
      pRes.group.traverse(skipCast);
      this.playerRig.root.add(pRes.group);
      this.playerGlbRig = pRes;
      this._animSpeed = 0;

      const wepFile = this.weaponKey === 'rapier' ? 'weapon_rapier.glb' : 'weapon_straight_sword.glb';
      const wepRole = this.weaponKey === 'rapier' ? 'weapon_rapier' : 'weapon_sword';
      const wRes = await this._person(wepFile, { targetHeight: 1.18, role: wepRole });
      if (wRes && this.playerRig !== rig) {
        disposeTree(wRes.group);
      } else if (wRes) {
        // Canon SAO Kirito back scabbard: Hilt UP over RIGHT shoulder (-X, +Y), leather scabbard
        // strapped flush along his diagonal back baldric down toward his LEFT hip (+X, -Y)!
        const scabbardGroup = new THREE.Group();
        const leatherMat = new THREE.MeshStandardMaterial({ color: 0x16181f, roughness: 0.56, metalness: 0.22 });
        const silverTrim = new THREE.MeshStandardMaterial({ color: 0xc8d0dc, roughness: 0.24, metalness: 0.88 });

        // Sleek tapered dark-leather sheath encasing the blade (y = 0.26..1.20 inside weapon local frame)
        const sheath = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.022, 0.94, 10), leatherMat);
        sheath.scale.set(1.25, 1.0, 0.52);
        sheath.position.set(0, 0.72, 0);
        sheath.castShadow = true;

        // Brushed-silver locket collar (mouth of scabbard) & chape tip
        const locket = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.034, 0.075, 10), silverTrim);
        locket.scale.set(1.28, 1.0, 0.56);
        locket.position.set(0, 0.27, 0);
        const chape = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.11, 10), silverTrim);
        chape.scale.set(1.22, 1.0, 0.52);
        chape.position.set(0, 1.23, 0);
        // Mid-scabbard silver harness band linking visually to Kirito's back strap
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.031, 0.045, 10), silverTrim);
        band.scale.set(1.30, 1.0, 0.58);
        band.position.set(0, 0.60, 0);

        scabbardGroup.add(wRes.group, sheath, locket, chape, band);
        // Anchor directly onto Spine backSocket so scabbard moves naturally with breathing & sprint lean!
        scabbardGroup.position.set(-0.20, 0.34, -0.055);
        scabbardGroup.rotation.set(0.06, 0.08, -2.62);
        scabbardGroup.traverse(skipCast);
        (pRes.backSocket || pRes.group).add(scabbardGroup);
      }
    }
  }

  async _loadTownNpcs() {
    // 2. Mount unique 360° PBR 11-bone auto-rigged NPCs (Asuna, Argo the Rat, Town Blacksmith!)
    if (!this._townNpcsUpgraded) {
      this._townNpcsUpgraded = true;
      const [aRes, argoRes, smithRes] = await Promise.all([
        this._person('ally_rapier_fencer.glb', { targetHeight: 1.64, role: 'ally' }),
        this._person('npc_argo.glb', { targetHeight: 1.58, role: 'npc_argo' }),
        this._person('npc_blacksmith.glb', { targetHeight: 1.78, role: 'npc_blacksmith' })
      ]);
      aRes?.group.traverse(skipCast);
      if (aRes && this.npcRigs && this.npcRigs.asuna) {
        this.npcRigs.asuna.body.visible = false;
        this.npcRigs.asuna.root.add(aRes.group);
        this.allyNpcGlbRig = aRes;
      }
      argoRes?.group.traverse(skipCast);
      if (argoRes && this.npcRigs && this.npcRigs.argo) {
        this.npcRigs.argo.body.visible = false;
        this.npcRigs.argo.root.add(argoRes.group);
        this.argoGlbRig = argoRes;
      }
      smithRes?.group.traverse(skipCast);
      if (smithRes && this.npcRigs && this.npcRigs.blacksmith) {
        this.npcRigs.blacksmith.body.visible = false;
        this.npcRigs.blacksmith.root.add(smithRes.group);
        this.blacksmithGlbRig = smithRes;
      }
    }
  }

  /* =========================================================
   * 10. ASYNC UPGRADE: 11 SCULPTED PBR ARCHITECTURAL & MARKET .GLBs
   *     (Single-download cached, world-space weathered, zero Frame-1 stall!)
   * ========================================================= */
  async _upgradeEnvironmentModels() {
    if (this._envModelsUpgraded) return;
    this._envModelsUpgraded = true;
    // 廣場上的先來，遠處的塔和尖頂等它們都到了再載入。
    const waiting = [];
    const near = (...model) => { const res = this._model(...model); waiting.push(res); return res; };
    this._plazaModels = Promise.resolve().then(() => Promise.allSettled(waiting));
    const far = (...model) => this._plazaModels.then(() => this._model(...model));

    // 1. Baroque Three-Tier Griffin Fountain (keeps live GLSL Caustics water + GPU spray droplets!)
    near('env_fountain.glb', { targetHeight: 5.1, sinkY: 0.05, preset: 'marble' }).then((res) => {
      if (!res || !this.fountainGroup) return;
      if (this._procFountainStone) this._procFountainStone.visible = false;
      this.fountainGroup.add(res.group);
      this.renderer.shadowMap.needsUpdate = true;
      if (this.fountainWater) {
        this.fountainWater.scale.setScalar(0.52);
        this.fountainWater.position.y = 0.66;
      }
      if (this.fountainSpray) {
        this.fountainSpray.position.y = 1.45;
        this.fountainSpray.scale.set(0.75, 0.92, 0.75);
      }
    });

    // 2. Sculpted Twin-Tower Red-Roof South Gatehouse (wide open central vaulted arch to Emerald Plains!)
    near('env_south_gatehouse.glb', { targetHeight: 16.2, sinkY: 0.06, preset: 'stone' }).then((res) => {
      if (!res) return;
      this.stonework.gate = true;
      if (this._procGate) this._procGate.visible = false;
      if (this._procGateBanners) this._procGateBanners.visible = false;
      res.group.position.set(0, 0, 26.2);
      // 門樓的石色與兩側新城牆一致。
      const tinted = new Set();
      res.group.traverse(({ material }) => {
        if (material?.color && !tinted.has(material)) { tinted.add(material); material.color.multiply(new THREE.Color(1.5, 1.27, .96)); }
      });
      this.scene.add(res.group);
    });

    // 3. Sculpted Gothic Black Iron Palace crowning directly behind the Walkable Monument of Life Hall!
    //    (Zero interior clipping: half-depth 26.85m -> front edge at z=-72.65, safely behind z=-71.5 north wall while spires soar to y=56m!)
    far('env_black_iron_palace.glb', { targetHeight: 56.0, sinkY: 0.35, preset: 'iron' }).then((res) => {
      if (!res) return;
      res.group.position.set(0, 0, -99.5);
      this.scene.add(res.group);
    });

    // 4. Town of Beginnings Medieval Stone Clocktower anchoring the North-East Skyline!
    far('env_clocktower.glb', { targetHeight: 28.5, sinkY: 0.08, preset: 'stone' }).then((res) => {
      if (!res) return;
      res.group.position.set(23.5, 0, -24.8);
      res.group.rotation.y = -Math.PI * 0.24;
      this.scene.add(res.group);
    });

    // 5. Distant Gothic Multi-Tier Labyrinth Tower (z = 122) — rotated North (-Z) so its arched portal greets the road!
    far('env_labyrinth_tower.glb', { targetHeight: 62.0, sinkY: 0.4, preset: 'stone' }, group => {
      const stones = new Set();
      group.traverse(({ material }) => {
        if (material?.color && !stones.has(material)) { stones.add(material); material.color.multiply(new THREE.Color(1.75, 1.6, 1.42)); }
      });
      for (const stone of stones) hewn(stone);
    }).then((res) => {
      if (!res) return;
      this.stonework.tower = true;
      if (this._procCitadel) this._procCitadel.visible = false;
      res.group.position.set(0, 0, 122);
      const gate = buildLabyrinthGate(this.mats);
      gate.position.set(0, getTerrainHeight(0, 108), 109.9);
      gate.rotation.y = Math.PI;
      this.scene.add(gate);
      res.group.rotation.y = Math.PI;
      this.scene.add(res.group);
    });

    // 7. East Plaza Blacksmith Armory Stall (replaces procedural box counter!)
    near('env_blacksmith_stall.glb', { targetWidth: 5.8, sinkY: 0.04, preset: 'prop' }).then((res) => {
      if (!res) return;
      if (this._procStall) this._procStall.visible = false;
      res.group.position.set(14.0, 0.04, 4.8);
      res.group.rotation.y = -Math.PI * 0.5;
      this.scene.add(res.group);
    });

    // 8. West Plaza Striped Market Bread & Goods Cart beside Argo!
    near('env_market_cart.glb', { targetHeight: 3.1, sinkY: 0.04, preset: 'prop' }).then((res) => {
      if (!res) return;
      res.group.position.set(-12.8, 0.04, 6.0);
      res.group.rotation.y = Math.PI * 0.36;
      this.scene.add(res.group);
    });

    // 9. Four Sculpted Wrought-Iron Benches & Carved Stone Planters framing the Square!
    const benchSpots = [
      [-11.8, -5.5, Math.PI / 2],
      [11.8, -5.5, -Math.PI / 2],
      [-11.8, 12.2, Math.PI / 2],
      [11.8, 12.2, -Math.PI / 2]
    ];
    Promise.all(
      benchSpots.map(([bx, bz, rot]) =>
        near('env_bench_planter.glb', { targetWidth: 3.7, sinkY: 0.04, preset: 'prop' }, group => thin(group, 130)).then((res) => {
          if (!res) return false;
          res.group.position.set(bx, 0.04, bz);
          res.group.rotation.y = rot;
          this.scene.add(res.group);
          return true;
        })
      )
    ).then((okList) => {
      if (okList.some(Boolean) && this._procBenchesGroup) {
        this._procBenchesGroup.visible = false;
      }
    });

    // 10. Four Sculpted Gothic Wrought-Iron Braziers crowned with live GLSL Volumetric Flames + Warm Lights!
    const brazierSpots = [
      { x: -7.2, y: 0.04, z: -22.0, hasLight: true },
      { x:  7.2, y: 0.04, z: -22.0, hasLight: true },
      { x: -7.6, y: 0.04, z:  18.8, hasLight: false },
      { x:  7.6, y: 0.04, z:  18.8, hasLight: false },
      // 迷宮塔入口兩側的火盆，從草原上就能看見門在哪裡。
      { x: -4.9, y: getTerrainHeight(-4.9, 101.5), z: 101.5, hasLight: false },
      { x:  4.9, y: getTerrainHeight(4.9, 101.5), z: 101.5, hasLight: false }
    ];
    const emberMat = this.sight.patch(new THREE.MeshBasicMaterial({ color: 0xff6e1e }));
    brazierSpots.forEach((spot, idx) => {
      near('env_gothic_brazier.glb', { targetHeight: 2.45, sinkY: 0.05, preset: 'iron' }, group => {
        thin(group, 90);
        // 六個火盆共用同一份材質。
        if (idx === 0) group.traverse(({ isMesh, material }) => { if (isMesh) this.sight.patch(material); });
      }).then((res) => {
        if (!res) return;
        res.group.position.set(spot.x, spot.y, spot.z);
        res.group.rotation.y = idx * 0.8;
        // Mount glowing embers + animated 3-plane GLSL fire right inside the sculpted iron bowl!
        const ember = new THREE.Mesh(
          new THREE.SphereGeometry(0.42, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
          emberMat
        );
        ember.position.set(0, 1.98, 0);
        res.group.add(ember);
        if (this.mats && this.mats.fireMat) {
          [0, Math.PI / 3, (2 * Math.PI) / 3].forEach((rot) => {
            const flame = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 1.55, 2, 6), this.mats.fireMat);
            flame.position.set(0, 2.66, 0);
            flame.rotation.y = rot;
            res.group.add(flame);
          });
        }
        if (spot.hasLight) {
          this._brazierLights[idx].lit = true;
        }
        this.scene.add(res.group);
      });
    });
  }

  _initEpisode1ArrivalAtmosphere() {
    // Removed artificial permanent blue sky cylinder tubes!
    // Keep pure sunlit Episode 1 atmosphere: 18 white doves soaring gracefully above Black Iron Palace & Tudor roofs.
    this._arrivalBeams = [];
    this._doves = [];
    const wingGeo = new THREE.BufferGeometry();
    wingGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
      0, 0, 0.14,  -0.38, 0.04, -0.06,  0, 0, -0.14,
      0, 0, 0.14,   0, 0, -0.14,         0.38, 0.04, -0.06
    ]), 3));
    const doveMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc, side: THREE.DoubleSide });
    for (let i = 0; i < 18; i++) {
      const mesh = new THREE.Mesh(wingGeo, doveMat);
      this.scene.add(mesh);
      this._doves.push({
        mesh,
        cx: (Math.random() - 0.5) * 18,
        cz: -14 + (Math.random() - 0.5) * 28,
        r: 14 + Math.random() * 20,
        y: 16 + Math.random() * 14,
        speed: 0.16 + Math.random() * 0.14,
        phase: Math.random() * Math.PI * 2
      });
    }
  }

  /* =========================================================
   * PUBLIC CONTROLS
   * ========================================================= */
  startLinkStart() {
    if (this.mode === 'linking') return;
    try { this.audio.init(); } catch {}
    this.mode = 'linking';
    this.teleportBeamAlpha = 1.65;
    this.player.x = 0;
    this.player.z = 2.0;
    this.player.y = 0.20;
    this.player.yaw = Math.PI; // Faces Black Iron Palace & Teleport Plaza!
    this.camYaw = 0.0;
    this.camPitch = 0.05;
    // Pre-snap camera behind Kirito facing Black Iron Palace so eye-open reveal lands dead-center!
    const snapX = this.player.x + Math.sin(this.camYaw) * Math.cos(this.camPitch) * this.camDist;
    const snapY = this.player.y + 1.9 + Math.sin(this.camPitch) * this.camDist;
    const snapZ = this.player.z + Math.cos(this.camYaw) * Math.cos(this.camPitch) * this.camDist;
    this.camera.position.set(snapX, snapY, snapZ);
    this.camera.lookAt(this.player.x, this.player.y + 1.85, this.player.z);

    this.hud.playHyperTunnel(() => {
      this.mode = 'explore';
      this.arrivalCamTimer = this.hud.cinematic() ? 3.2 : 0;
      this.teleportBeamAlpha = this.arrivalCamTimer ? 1.9 : 0;
      if (this._arrivalBeams) {
        this._arrivalBeams.forEach(b => { b.life = -b.delay; });
      }
      // Canon Episode 1 Opening "Scale Shock" Shot: start low behind Kirito looking UP at Black Iron Palace & Floor 002 sky!
      if (this.arrivalCamTimer) {
        this.camera.position.set(this.player.x + 1.5, this.player.y + 1.0, this.player.z + 4.4);
        this.camera.lookAt(this.player.x, this.player.y + 13.5, this.player.z - 28);
      }
      this.audio.playTeleportArrive();
      this.audio.playCathedralBell?.(false);
      this.audio.startAmbience();
      this.hud.onEnterWorld();
    }, this.audio);
  }

  teleportTo(spot) {
    this.lightTrace.clear();
    const map = {
      plaza: { x: 0, z: 2.0, yaw: Math.PI, camYaw: 0.0, camPitch: 0.05, title: 'SAFE AREA · 起點之鎮 轉移門廣場', sub: 'FLOOR 001 // TOWN OF BEGINNINGS' },
      palace: { x: 0, z: -53.5, yaw: Math.PI, camYaw: 0.0, camPitch: -0.05, title: 'SANCTUARY · 黑鐵宮大殿與生命之碑', sub: 'MONUMENT OF LIFE' },
      plains: { x: -3.5, z: 50, yaw: 0, camYaw: Math.PI - 0.14, camPitch: 0.04, title: 'FIELD · 第 1 層 翡翠草原', sub: 'OUTER AREA' },
      gate: { x: 0, z: 100, yaw: 0, camYaw: Math.PI, camPitch: 0.05, title: 'DUNGEON · 第 1 層 迷宮之塔入口', sub: 'LABYRINTH CITADEL // ILLFANG BOSS CHAMBER AHEAD' }
    };
    const t = map[spot];
    if (!t) return;
    this.arrivalCamTimer = 0;
    this.view.reset();
    this.viewSlip.set(0, 0, 0);
    this.zoom = this.camDist;
    this.player.vy = 0;
    this.player.x = t.x;
    this.player.z = t.z;
    this.player.vx = 0;
    this.player.vz = 0;
    this.player.turnBank = 0;
    this.player.y = t.z < 26.5 ? 0.06 : getTerrainHeight(t.x, t.z);
    this.player.yaw = t.yaw;
    this.camYaw = t.camYaw;
    this.camPitch = t.camPitch;
    // Snap camera immediately to the chosen landmark vista so there is zero sluggish pan!
    const snapX = t.x + Math.sin(t.camYaw) * Math.cos(t.camPitch) * this.camDist;
    const snapY = this.player.y + 1.9 + Math.sin(t.camPitch) * this.camDist;
    const snapZ = t.z + Math.cos(t.camYaw) * Math.cos(t.camPitch) * this.camDist;
    this.camera.position.set(snapX, Math.max(0.8, snapY), snapZ);
    this.camera.lookAt(t.x, this.player.y + 1.85, t.z);
    const nextZone = t.z < -33.0 ? 'palace' : (t.z > 27.5 ? 'plains' : 'town');
    this.zone = nextZone;
    this.audio.setZone(nextZone === 'plains' ? 'plains' : 'town');
    this.audio.playTeleportSeal();
    this.hud.arrive(spot);
  }

  setWeapon(key) {
    if (!WEAPONS[key]) return;
    this.weaponKey = key;
    try { localStorage.setItem('sao_f001_weapon', key); } catch {}
    const oldRoot = this.playerRig.root;
    const pos = oldRoot.position.clone();
    const rot = oldRoot.rotation.y;
    this.scene.remove(oldRoot);
    disposeTree(oldRoot);
    this.playerGlbRig = null;
    this.playerRig = buildSwordsmanRig(0x171a22, 0xd8b878, key, 0x151822);
    this.playerRig.root.position.copy(pos);
    this.playerRig.root.rotation.y = rot;
    this.playerRig.root.traverse(skipCast);
    this.scene.add(this.playerRig.root);
    this._tryLoadPlayerGlb();
    this.audio.playEquipWeapon();
  }

  _targetEnvIntensity(night = 0, warning = false) {
    const envBase = this._hdrLoaded ? 1.05 : 0.85;
    return envBase * THREE.MathUtils.lerp(1.0, 0.24, Math.max(0, Math.min(1, night))) * (warning ? 0.40 : 1.0);
  }

  _skyQualityFor(pref = this.qualityPref) {
    if (pref === 'detail') return 'high';
    if (pref === 'smooth') return 'low';
    return detectQuality(this.renderer);
  }

  _nearWeatherQualityFor(pref = this.qualityPref) {
    if (pref === 'detail') return 'high';
    if (pref === 'smooth') return 'low';
    return matchMedia('(pointer:coarse)').matches ? 'mobile' : 'medium';
  }

  _weatherLightParams() {
    const night = Math.max(0, Math.min(1, this._currentNight || 0));
    const hour = night > 0.5 ? 22 : (this._currentMood === 'dusk' ? 17.5 : (this._currentMood === 'dawn' ? 6.0 : 14.5));
    const brightness = THREE.MathUtils.clamp(1.0 - night * 0.68, 0.30, 1.0);
    return { hour, brightness: Math.round(brightness * 20) / 20 };
  }

  async _initChristmasMode() {
    if (this._christmasInitStarted) return;
    this._christmasInitStarted = true;
    this.audio.setChristmasMode(true);

    if (this._dandelionMotes) this._dandelionMotes.visible = false;
    for (const lamp of this._plazaStreetLamps) lamp.visible = false;
    for (const oak of this._northCourtyardOaks) oak.visible = false;
    for (const col of this._northOakColliders) {
      const i = this.colliders.indexOf(col);
      if (i >= 0) this.colliders.splice(i, 1);
    }

    try {
      const { createNearWeather } = await import('../../shared/near-weather/near-weather.mjs');
      const { hour, brightness } = this._weatherLightParams();
      const quality = this._nearWeatherQualityFor(this.qualityPref);
      this.nearWeather = createNearWeather({
        scene: this.scene,
        camera: this.camera,
        renderer: this.renderer,
        type: 'snow',
        intensity: 0.58,
        windDeg: 300,
        windSpeed: 1.6,
        hour,
        brightness,
        quality,
        reduceMotion: this._reduceMotion,
      });
      this._lastWeatherSync = `${quality}|${this._reduceMotion}|${hour}|${brightness}`;
      this.menuDirty = true;
    } catch (err) {
      console.warn('[floor-001][christmas] near-weather failed to load:', err);
    }

    try {
      const { loadChristmasMvpProps } = await import('./christmas-mvp.js?v=5');
      this._christmasCtrl = await loadChristmasMvpProps({
        scene: this.scene,
        colliders: this.colliders,
        gltfLoader: this.gltfLoader,
        getTerrainHeight,
        mats: this.mats,
        prepare: root => {
          root.traverse(({ material }) => { if (material) this.sight.patch(material); });   // 擋住主角時變透
          return this._warm(root);
        },
        treeLights: this._treeLights,
        onShadowDirty: () => {
          this.renderer.shadowMap.needsUpdate = true;
          this.menuDirty = true;
        },
      });
      this.menuDirty = true;
    } catch (err) {
      console.warn('[floor-001][christmas] props failed to load:', err);
    }
  }

  setReduceMotion(flag) {
    this._reduceMotion = !!flag;
    if (this.nearWeather) {
      this._lastWeatherSync = '';
      this._syncNearWeatherState();
    }
  }

  _syncNearWeatherState() {
    if (!this.nearWeather) return;
    const { hour, brightness } = this._weatherLightParams();
    const quality = this._nearWeatherQualityFor(this.qualityPref);
    const key = `${quality}|${this._reduceMotion}|${hour}|${brightness}`;
    if (key === this._lastWeatherSync) return;
    this._lastWeatherSync = key;
    this.nearWeather.setOptions({ quality, reduceMotion: this._reduceMotion, hour, brightness });
  }

  setQuality(mode) {
    this.qualityPref = mode || 'auto';
    this.budget?.choose(this.qualityPref);
    this.sharedSky?.setQuality(this._skyQualityFor(this.qualityPref));
    this._syncNearWeatherState();
  }

  getSkySummary() {
    if (!this.sharedSky?.state) {
      return { mode: this.timeKey, realTime: '', moonIllum: 0, meteors: [] };
    }
    return {
      mode: this.timeKey,
      ...this.sharedSky.describe(),
      night: this.sharedSky.lighting.night,
    };
  }

  async _initSharedSky() {
    try {
      const [preset] = await Promise.all([
        loadPreset('./floor-001.json'),
        loadStarData()
      ]);
      const sky = new AincradSky({
        renderer: this.renderer,
        scene: this.scene,
        camera: this.camera,
        preset,
        quality: this._skyQualityFor(this.qualityPref),
        starMode: 'aincrad'
      });
      this.sharedSky = sky;
      if (this.legacySkyMesh) this.legacySkyMesh.visible = false;
      this._syncSharedSkyFrame(0.016, true);
      this.renderer.shadowMap.needsUpdate = true;
      this.menuDirty = true;
    } catch (err) {
      console.warn('[floor-001] fallback to local atmospheric sky:', err);
    }
  }

  _jstFallbackKey() {
    const h = ((Date.now() / 3600000 + 9) % 24 + 24) % 24;
    if (h >= 4.8 && h < 7.2) return 'dawn';
    if (h >= 7.2 && h < 16.5) return 'afternoon';
    if (h >= 16.5 && h < 18.8) return 'dusk';
    return 'night';
  }

  _applyWorldMood({
    mood = 'afternoon',
    night = 0,
    warning = false,
    sunDir,
    sunColor,
    fogColor,
    fogDensity
  }) {
    this._currentMood = mood;
    this._currentNight = night;
    this.skyUniforms.uSunDir.value.copy(sunDir);
    this.skyUniforms.uHorizon.value.copy(fogColor);
    this.skyUniforms.uSunColor.value.copy(sunColor);
    this.skyUniforms.uWarning.value = warning ? 1.0 : 0.0;

    this.scene.fog.color.copy(fogColor);
    this.scene.fog.density = fogDensity;
    this.floor2HullMat.uniforms.uFogColor.value.copy(fogColor);
    this.scene.environmentIntensity = this._targetEnvIntensity(night, warning);

    this._tuneLights({ mood, night, warning, sunDir, fogColor });

    const evening = warning ? 0.65 : Math.max(night, mood === 'dusk' ? 0.75 : (mood === 'dawn' ? 0.40 : 0));
    if (this.mats?.windowGlassMat) {
      this.mats.windowGlassMat.emissiveIntensity = 0.038 + evening * 1.48;
    }
    if (this.mats?.warmLanternMat) {
      this.mats.warmLanternMat.emissiveIntensity = 0.95 + evening * 1.65;
    }
    if (this.kayabaGroup) this.kayabaGroup.visible = warning;
    if (this.warningDomeMesh) this.warningDomeMesh.visible = warning;
  }

  _syncSharedSkyFrame(dt = 0.016, forceShadow = false) {
    if (!this.sharedSky) return;
    const ms = this.skyClock.tick(dt);
    this.sharedSky.update(ms, dt, { previewSpeed: this.skyClock.following ? 1 : this.skyClock.speed });

    const warning = this.timeKey === 'warning';
    if (warning) {
      const wp = TIME_PRESETS.warning;
      this.hemiLight.color.setHex(wp.hemiSky);
      this.hemiLight.groundColor.setHex(wp.hemiGnd);
      this.hemiLight.intensity = 0.96;
      this.sunLight.color.setHex(wp.dirColor);
      this.sunLight.intensity = wp.dirIntensity;
      this.sunLight.position.copy(wp.sunDir).multiplyScalar(110).add(this._sunOrigin);
      this._applyWorldMood({
        mood: 'warning',
        night: 0.45,
        warning: true,
        sunDir: wp.sunDir,
        sunColor: wp.sunColor,
        fogColor: wp.fogColor,
        fogDensity: wp.fogDensity
      });
      return;
    }

    this.sharedSky.applyLighting({
      sun: this.sunLight,
      hemi: this.hemiLight,
      fog: this.scene.fog,
      distance: 110,
      target: this._sunOrigin
    });

    const L = this.sharedSky.lighting;
    const st = this.sharedSky.state;
    const night = L.night;
    const elDeg = st?.lit?.sun?.el ?? 35;
    const azDeg = st?.lit?.sun?.az ?? 180;
    const mood = elDeg < 12 && elDeg > -8 ? (azDeg < 180 ? 'dawn' : 'dusk') : 'afternoon';

    // Preserve nocturnal readability for cobblestones & plains while dimming daylight IBL cleanly.
    if (night > 0.05) {
      this.hemiLight.color.r = Math.max(this.hemiLight.color.r, 0.09 * night);
      this.hemiLight.color.g = Math.max(this.hemiLight.color.g, 0.12 * night);
      this.hemiLight.color.b = Math.max(this.hemiLight.color.b, 0.21 * night);
      this.hemiLight.groundColor.r = Math.max(this.hemiLight.groundColor.r, 0.036 * night);
      this.hemiLight.groundColor.g = Math.max(this.hemiLight.groundColor.g, 0.048 * night);
      this.hemiLight.groundColor.b = Math.max(this.hemiLight.groundColor.b, 0.075 * night);
    }
    this.sunLight.intensity = Math.min(2.65, this.sunLight.intensity);

    const moonIllum = st?.lit?.moon?.illumination ?? 0.5;
    const moonBoost = L.isMoon ? (0.3 + 0.7 * moonIllum) : 0;
    const twilightWeight = elDeg < 12 && elDeg > -6 ? Math.sin(Math.min(1, Math.max(0, (elDeg + 6) / 18)) * Math.PI) : 0;

    this._tmpFog.copy(this.scene.fog.color);
    this._tmpSunColor.copy(L.keyColor);
    if (night > 0.5) {
      this._tmpSunColor.setRGB(0.14 + 0.10 * moonBoost, 0.18 + 0.12 * moonBoost, 0.30 + 0.18 * moonBoost);
    } else if (this._tmpSunColor.r + this._tmpSunColor.g + this._tmpSunColor.b < 0.05) {
      this._tmpSunColor.copy(TIME_PRESETS[mood].sunColor);
    } else {
      const lum = Math.max(0.25, Math.min(1.15, L.keyIntensity / 2.2));
      this._tmpSunColor.multiplyScalar(lum);
    }

    if (forceShadow || this._lastShadowSunDir.distanceToSquared(L.keyDir) > 0.0008) {
      this._lastShadowSunDir.copy(L.keyDir);
      this.renderer.shadowMap.needsUpdate = true;
    }

    this._applyWorldMood({
      mood,
      night,
      warning: false,
      sunDir: L.keyDir,
      sunColor: this._tmpSunColor,
      fogColor: this._tmpFog,
      fogDensity: L.fogDensity
    });
  }

  // 日出日落時刻隨季節改變。從 from 往 to 找太陽升到指定仰角的時刻。
  _setSunHeight(from, to, elevation) {
    const step = Math.sign(to - from) / 12;
    for (let h = from; (to - h) * step > 0; h += step) {
      this.skyClock.setHours(h);
      if (sunState(this.skyClock.ms).el >= elevation) return;
    }
  }

  setTimeOfDay(key) {
    const valid = new Set(['realtime', 'dawn', 'afternoon', 'dusk', 'night', 'warning']);
    if (!valid.has(key)) return;
    this.timeKey = key;
    this.menuDirty = true;

    if (key === 'realtime') this.skyClock.sync();
    else if (key === 'dawn') this._setSunHeight(4, 9, 5);
    else if (key === 'afternoon') this.skyClock.setHours(13.8);
    else if (key === 'dusk') this._setSunHeight(20, 15, 4.5);
    else if (key === 'night') this.skyClock.setHours(2.0);
    else if (key === 'warning') this.skyClock.setHours(17.75);

    if (this.sharedSky) {
      this.sharedSky._lightTimer = -1;
      this._syncSharedSkyFrame(0, true);
    } else {
      const fbKey = key === 'realtime' ? this._jstFallbackKey() : key;
      const p = TIME_PRESETS[fbKey] || TIME_PRESETS.afternoon;
      this.skyUniforms.uZenith.value.copy(p.zenith);
      this.hemiLight.color.setHex(p.hemiSky);
      this.hemiLight.groundColor.setHex(p.hemiGnd);
      this.hemiLight.intensity = key === 'night' ? 0.92 : 0.96;
      this.sunLight.color.setHex(p.dirColor);
      this.sunLight.intensity = p.dirIntensity;
      this.sunLight.position.copy(p.sunDir).multiplyScalar(110).add(this._sunOrigin);
      this.renderer.shadowMap.needsUpdate = true;
      this._applyWorldMood({
        mood: fbKey === 'night' ? 'afternoon' : fbKey,
        night: fbKey === 'night' ? 1.0 : (fbKey === 'dusk' ? 0.35 : 0.0),
        warning: fbKey === 'warning',
        sunDir: p.sunDir,
        sunColor: p.sunColor,
        fogColor: p.fogColor,
        fogDensity: p.fogDensity
      });
    }

    if (key === 'warning') {
      try {
        this.audio.init();
        this.audio.playCathedralBell?.(true);
      } catch {}
      if (this.mode === 'explore') {
        this.hud.showZoneBanner('系統警報', '全域通告 · 請返回轉移門廣場');
      }
    }
  }

  setMuted(flag) {
    this.audio.setMuted(flag);
  }

  triggerInteract() {
    if (this.mode === 'explore' && !this.blocked && this.activeInteract) {
      this.hud.interact(this.activeInteract);
    }
  }

  preview(id) {
    if (this.mode!=='explore' || this.blocked || document.hidden) return;
    if (this.lightTrace.active && this.lightTrace.age<.55) return;
    this.arrivalCamTimer=0;
    this.lightTrace.start(id,this.player,document.body.classList.contains('still'));
    this.audio.playSkillSlash?.(id);
    this.hud.preview(id);
  }

  _surfaceAt(x, z) {
    const onRoad = z >= 25.5 && z <= 108.5 && Math.abs(x - getRoadCenterX(z)) <= 2.7;
    const onFootway = Math.abs(x) >= 15.85 && Math.abs(x) < 29.35 && z > -21.5 && z < 23.5;
    if (Math.hypot(x, z - 12.2) < 5.6) return 'water';
    if (Math.hypot(x, z) < 6.0 || z <= -33.2) return 'marble';
    if ((z < -23.0 && z > -33.2) || onFootway) return 'bridge';
    if (this.christmasMode && this._christmasCtrl?.isOnStonePlatform?.(x, z)) return 'cobble';
    if (z >= 26.5 && !onRoad) return this.christmasMode ? 'snow' : 'grass';
    if (this.christmasMode && this._christmasCtrl?.isOnSnow(x, z)) return 'snow';
    return 'cobble';
  }

  jump() {
    if (this.mode === 'explore' && !this.blocked && this.player.grounded) {
      this.player.vy = 6.8;
      this.player.grounded = false;
      this.audio.playJump?.();
    }
  }

  resetInput() {
    this.keys = {};
    this.isDragging = false;
    this.stickX = this.stickZ = 0;
    this.player.vx = this.player.vz = 0;
    this.hud.resetPointers();
  }

  _bindInputs() {
    window.addEventListener('keydown', e => {
      if (this.mode !== 'explore' || this.blocked || e.altKey || e.ctrlKey || e.metaKey) return;
      const id=readSlot(e.code);
      if (id!==null) {
        if (!e.repeat) this.preview(id);
        return;
      }
      if (e.code === 'Space' && e.target.closest?.('button, a, [role=button]')) return;
      this.keys[e.code] = true;
      if (e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat) this.jump();
      }
      if (!e.repeat && e.code === 'KeyE') this.triggerInteract();
    });
    window.addEventListener('keyup', e => { this.keys[e.code] = false; });
    window.addEventListener('blur', () => this.resetInput());
    this.canvas.addEventListener('wheel', e => {
      if (this.mode !== 'explore' || this.blocked || e.ctrlKey) return;
      this.camDist = THREE.MathUtils.clamp(this.camDist + e.deltaY * 0.005, 4.2, 16.5);
    }, { passive: true });
  }

  _updateExplore(dt) {
    const p = this.player;
    this.lightTrace.update(dt,p);
    this.lightTrace.busy(this.lightTrace.active && this.lightTrace.age<.55,this.lightTrace.age/.55);
    this.zoom += (this.camDist - this.zoom) * -Math.expm1(-dt * 13);
    let mx = this.stickX || 0, mz = this.stickZ || 0;
    if (this.keys.KeyW || this.keys.ArrowUp) mz += 1;
    if (this.keys.KeyS || this.keys.ArrowDown) mz -= 1;
    if (this.keys.KeyA || this.keys.ArrowLeft) mx -= 1;
    if (this.keys.KeyD || this.keys.ArrowRight) mx += 1;
    if (this.keys.KeyQ) this.camYaw += dt * 1.8;

    const mag = Math.hypot(mx, mz);
    const sprint = mag > 0.94 && (this.stickX || this.stickZ) || this.keys.ShiftLeft || this.keys.ShiftRight;
    // Authentic RPG speeds (zero 28km/h ice-skating!): brisk athletic walk 4.6 m/s, heroic sprint 8.4 m/s
    const targetSpeed = mag > 0.01 ? (sprint ? 8.4 : 4.6) * Math.min(mag, 1) : 0;

    let desiredVx = 0, desiredVz = 0;
    if (mag > 0.01) {
      mx /= mag; mz /= mag;
      // Gentle AAA third-person camera steering when curving left/right with A/D (prevents awkward crab-walking!)
      if (!this.isDragging && Math.abs(mx) > 0.1 && mz >= 0) {
        this.camYaw -= mx * dt * 0.92;
      }
      const fwdX = -Math.sin(this.camYaw), fwdZ = -Math.cos(this.camYaw);
      const rightX = Math.cos(this.camYaw), rightZ = -Math.sin(this.camYaw);
      desiredVx = (fwdX * mz + rightX * mx) * targetSpeed;
      desiredVz = (fwdZ * mz + rightZ * mx) * targetSpeed;
    }

    // Weighty acceleration & deceleration inertia so start/stop feels grounded and physical
    const accelRate = mag > 0.01 ? 11.5 : 10.0;
    const blend = -Math.expm1(-dt * accelRate);
    p.vx += (desiredVx - p.vx) * blend;
    p.vz += (desiredVz - p.vz) * blend;

    const prevX = p.x, prevZ = p.z;
    p.x += p.vx * dt;
    p.z += p.vz * dt;

    const horizSpeed = Math.hypot(p.vx, p.vz);
    if (horizSpeed > 0.18) {
      const targetYaw = Math.atan2(p.vx, p.vz);
      let diff = targetYaw - p.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      p.yaw += diff * -Math.expm1(-dt * 15.0);
      const targetBank = THREE.MathUtils.clamp(diff * 1.4, -1, 1);
      p.turnBank += (targetBank - p.turnBank) * Math.min(1, dt * 8.0);
    } else {
      p.turnBank *= Math.max(0, 1 - dt * 10.0);
    }

    p.x = THREE.MathUtils.clamp(p.x, -66, 66);
    p.z = THREE.MathUtils.clamp(p.z, -63.5, 108);
    // Keep player inside the walkable Moat Bridge when crossing z = -23.5..-33, and inside the Hall walls when z < -33
    // 橋以外的地方碰到護城河就停下，不會被拉到橋面上。
    if (Math.abs(prevX) > 4.5 && p.z < -23.8 && p.z > -33.2) p.z = prevZ >= -23.8 ? -23.8 : -33.2;
    if (p.z < -23.8 && p.z > -33.2) {
      p.x = THREE.MathUtils.clamp(p.x, -4.4, 4.4);
    } else if (p.z <= -33.2) {
      p.x = THREE.MathUtils.clamp(p.x, -16.5, 16.5);
    }
    for (const c of this.colliders) {
      const dx = p.x - c.x, dz = p.z - c.z;
      // Houses and return walls use their rectangular footprint, leaving alleys clear.
      if (c.halfX !== undefined) {
        const overlapX = c.halfX + .38 - Math.abs(dx);
        const overlapZ = c.halfZ + .38 - Math.abs(dz);
        if (overlapX > 0 && overlapZ > 0) {
          if (overlapX < overlapZ) p.x += (Math.sign(dx) || 1) * overlapX;
          else p.z += (Math.sign(dz) || 1) * overlapZ;
        }
        continue;
      }
      const d = Math.hypot(dx, dz);
      const minD = c.r + 0.55;
      if (d < minD && d > 0.001) {
        p.x = c.x + (dx / d) * minD;
        p.z = c.z + (dz / d) * minD;
      }
    }

    const onRoad = p.z >= 25.5 && p.z <= 108.5 && Math.abs(p.x-getRoadCenterX(p.z)) <= 2.7;
    const onFootway = Math.abs(p.x) >= 15.85 && Math.abs(p.x) < 29.35 && p.z > -21.5 && p.z < 23.5;
    const plazaY = Math.hypot(p.x,p.z) < 6 ? .20 : (onFootway ? .105 : .04);
    const baseGroundY = footing(p.x, p.z, onRoad ? .08 : p.z < -23 ? .40 : p.z < 26.5 ? plazaY : getTerrainHeight(p.x,p.z), this.stonework);
    const groundY = (this.christmasMode && this._christmasCtrl?.floorHeightAt)
      ? this._christmasCtrl.floorHeightAt(p.x, p.z, baseGroundY)
      : baseGroundY;
    if (!p.grounded) {
      p.vy -= 18.5 * dt;
      p.y += p.vy * dt;
      if (p.y <= groundY) {
        const impactVy = Math.abs(p.vy);
        p.y = groundY; p.vy = 0; p.grounded = true;
        this._lastStepHalf = Math.floor(p.walkPhase / Math.PI);
        if (impactVy > 1.8) {
          this.audio.playLand?.(this._surfaceAt(p.x, p.z), impactVy);
        }
      }
    } else {
      p.y = groundY;
    }

    // Advance the gait by distance travelled after collision resolution.
    const actualMoved = Math.hypot(p.x - prevX, p.z - prevZ);
    const pace = THREE.MathUtils.clamp((horizSpeed - 4.2) / 4.2, 0, 1);
    // The captured run lasts 0.75 s. Keep normal travel near its recorded cadence.
    const cycleMeters = this.playerGlbRig?.isProceduralRig === false
      ? THREE.MathUtils.lerp(3.25, 4.65, pace)
      : THREE.MathUtils.lerp(2.05, 3.10, pace);
    if (actualMoved > 0.0005) {
      p.walkPhase += (actualMoved / cycleMeters) * Math.PI * 2;
    }
    if (p.grounded && horizSpeed > 0.55 && actualMoved > 0.004) {
      const stepHalf = Math.floor(p.walkPhase / Math.PI);
      if (stepHalf !== this._lastStepHalf) {
        this._lastStepHalf = stepHalf;
        const surface = this._surfaceAt(p.x, p.z);
        this.audio.playFootstep?.(surface, {
          sprint,
          pan: stepHalf % 2 === 0 ? -0.09 : 0.09,
        });
      }
    }

    if (this.footShadow) {
      this.footShadow.position.set(p.x, groundY + .025, p.z);
      this.footShadow.scale.setScalar(1 / (1 + Math.max(0, p.y-groundY)*.42));
    }
    this.playerRig.root.position.set(p.x, p.y, p.z);
    this.playerRig.root.rotation.y = p.yaw;
    const stride = horizSpeed > 0.25 ? Math.sin(p.walkPhase) * 0.48 : 0;
    this.playerRig.leftLeg.rotation.x = stride;
    this.playerRig.rightLeg.rotation.x = -stride;
    this.playerRig.cape.rotation.x = 0.16 + (horizSpeed > 0.25 ? (sprint ? 0.45 : 0.25) : 0.04) + Math.sin(performance.now() * 0.004) * 0.06;

    // Smooth the transition between idle and locomotion on both rigs.
    const targetAnimSpeed = THREE.MathUtils.clamp(horizSpeed / 8.2, 0, 1);
    this._animSpeed = (this._animSpeed || 0) + (targetAnimSpeed - (this._animSpeed || 0)) * Math.min(1, dt * 12);
    if (this.playerGlbRig && this.playerGlbRig.updatePose) {
      this.playerGlbRig.updatePose({
        speed: this._animSpeed,
        walkPhase: p.walkPhase,
        time: this.clock.elapsedTime,
        combatReady: false,
        attackType: this.lightTrace.active && this.lightTrace.age<.46 ? 'skill' : 'none',
        attackProg: Math.min(1,this.lightTrace.age/.46),
        turnBank: p.turnBank
      });
    }

    const newZone = p.z < -33.0 ? 'palace' : (p.z > 27.5 ? 'plains' : 'town');
    if (newZone !== this.zone) {
      this.zone = newZone;
      this.audio.setZone(newZone === 'plains' ? 'plains' : 'town');
      this.hud.setZone(newZone);
    }

    const fDist = Math.hypot(p.x, p.z - 12.2);
    this.audio.setFountainProximity(1.0 - THREE.MathUtils.smoothstep(fDist, 4.0, 26.0));

    let nearest = null, bestD = Infinity;
    for (const it of this.interactables) {
      const d = Math.hypot(p.x - it.x, p.z - it.z);
      if (d <= it.radius && d < bestD) { bestD = d; nearest = it; }
    }
    if (nearest !== this.activeInteract) {
      this.activeInteract = nearest;
      this.hud.setInteractPrompt(nearest);
    }

    if (this.arrivalCamTimer > 0 && mag < 0.01 && !this.isDragging) {
      this.arrivalCamTimer = Math.max(0, this.arrivalCamTimer - dt);
      const ease = 1.0 - Math.pow(this.arrivalCamTimer / 3.2, 2.2);
      const sweepX = p.x + Math.sin(this.camYaw) * (4.4 + ease * (this.zoom - 4.4)) + (1 - ease) * 1.4;
      const sweepY = p.y + 1.02 + ease * (0.98 + Math.sin(this.camPitch) * this.zoom);
      const sweepZ = p.z + Math.cos(this.camYaw) * (4.4 + ease * (this.zoom - 4.4));
      this.camera.position.lerp(this.cameraTarget.set(sweepX, sweepY, sweepZ), -Math.expm1(-dt * 3.8));
      // Smoothly sweeps gaze DOWN from Overhead Floor 002 & Black Iron Palace Spire to Kirito's shoulder!
      this.camera.lookAt(p.x, p.y + 1.85 + (1 - ease) * 12.2, p.z - (1 - ease) * 26);
      this.view.reset();
      this.viewSlip.set(NaN, 0, 0);
    } else {
      this.arrivalCamTimer = 0;
      if (this.viewStale) {
        this.view.setBlockers(blockersFrom(this.colliders, HALLS));
        this.viewStale = false;
      }
      const { position, opacity } = this.view.update(p, this.camYaw, this.camPitch, this.zoom, dt);
      // 開場運鏡停下的地方和這裡差一點，用半秒滑過去。
      if (Number.isNaN(this.viewSlip.x)) this.viewSlip.copy(this.camera.position).sub(position);
      this.viewSlip.multiplyScalar(Math.exp(-dt * 7));
      this.camera.position.copy(position).add(this.viewSlip);
      this.camera.lookAt(p.x, p.y + 1.85, p.z);
      this.playerRig.root.visible = opacity > .02;
    }

    this.hud.updateCoords(p.x, p.z, this.zone);
  }

  _loop(now) {
    requestAnimationFrame(this._loop);
    if (document.hidden) return;
    // Pause heavy 3D Town rendering while the full-screen LINK START sequence runs (prevents dual-WebGL GPU contention!)
    if (this._contextLost || this.mode === 'linking') return;
    // 保留選單後方的合成畫面。畫質、尺寸或場景改變時才再繪製。
    if (this.blocked && this.wasBlocked && !this.menuDirty && !this.renderer.shadowMap.needsUpdate) return;
    if (this.wasBlocked && !this.blocked) this.clock.getDelta();
    this.wasBlocked = this.blocked;
    this.menuDirty = false;
    if (this.mode === 'explore' && !this.blocked) this.budget.sample(now);
    else this.budget.reset();
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const t = this.clock.getElapsedTime();

    this.windTimeUniform.value = windClock.value = t;
    this.skyUniforms.uTime.value = t;
    this._focusShadow(this.mode === 'explore' ? this.player.z : 0);
    this._syncSharedSkyFrame(dt, false);
    this.sealMesh.rotation.z = t * 0.22;
    // Canon SAO: Teleport beam flashes cleanly on arrival and dissolves completely to 0 during exploration (NO fake permanent sky beam!)
    const targetBeam = this.mode === 'explore' ? 0.0 : 0.18;
    this.teleportBeamAlpha += (targetBeam - this.teleportBeamAlpha) * Math.min(1, dt * 1.15);
    this.beamUniforms.uAlpha.value = this.teleportBeamAlpha;
    if (this.teleportBeam) this.teleportBeam.visible = this.teleportBeamAlpha > 0.015;
    this.floor2Group.rotation.y = t * 0.0025;

    for (const c of this.npcCursors) {
      c.mesh.rotation.y = t * 1.8 + c.phase;
      c.mesh.position.y = c.baseY + Math.sin(t * 3.0 + c.phase) * 0.08;
    }

    // Idle breathing & relaxed natural posture for all real 360° PBR NPCs
    if (this.allyNpcGlbRig && this.allyNpcGlbRig.updatePose) {
      this.allyNpcGlbRig.updatePose({ speed: 0, time: t, combatReady: false });
    }
    if (this.argoGlbRig && this.argoGlbRig.updatePose) {
      this.argoGlbRig.updatePose({ speed: 0, time: t + 1.4, combatReady: false });
    }
    if (this.blacksmithGlbRig && this.blacksmithGlbRig.updatePose) {
      this.blacksmithGlbRig.updatePose({ speed: 0, time: t + 2.7, combatReady: false });
    }
    if (this._brazierLights && this._brazierLights.length) {
      const duskBoost = this.timeKey === 'warning' ? 1.5 : 1.0 + (this._currentNight || 0) * 0.9 + (this._currentMood === 'dusk' ? 0.8 : 0);
      for (const bl of this._brazierLights) {
        bl.light.intensity = !bl.lit ? 0 : (12.0 + Math.sin(t * 7.2 + bl.phase) * 2.2 + Math.cos(t * 13.1 + bl.phase) * 1.1) * duskBoost;
      }
    }

    // Animate Episode 1 Launch-Day Fellow Player Blue Teleport Pillars
    if (this._arrivalBeams) {
      for (const b of this._arrivalBeams) {
        b.life += dt;
        const cycle = b.life % 13.5;
        b.beam.visible = b.ring.visible = b.life > 0 && cycle < 2.2;
        if (b.beam.visible) {
          const env = Math.sin((cycle / 2.2) * Math.PI);
          b.beam.material.opacity = env * 0.36;
          b.beam.scale.set(0.65 + env * 0.45, 1.0, 0.65 + env * 0.45);
          b.ring.material.opacity = env * 0.72;
          b.ring.scale.setScalar(0.75 + (cycle / 2.2) * 1.6);
        } else {
          b.beam.material.opacity = 0;
          b.ring.material.opacity = 0;
        }
      }
    }

    // Animate 18 sunlit white doves soaring above the Plaza & Black Iron Palace spires
    if (this._doves) {
      for (const d of this._doves) {
        const ang = t * d.speed + d.phase;
        const nx = d.cx + Math.cos(ang) * d.r;
        const nz = d.cz + Math.sin(ang) * d.r;
        d.mesh.position.set(nx, d.y + Math.sin(t * 1.6 + d.phase) * 0.9, nz);
        d.mesh.rotation.y = -ang;
        d.mesh.scale.y = 0.4 + Math.abs(Math.sin(t * 7.5 + d.phase)) * 1.2;
      }
    }

    // Animate 20 Launch-Day Plaza Adventurers (subtle breathing, chatting turns & green SAO Color Cursors)
    if (this._plazaCrowd) {
      for (const p of this._plazaCrowd) {
        p.body.scale.y = 1.0 + Math.sin(t * 2.1 + p.phase) * 0.016;
        p.grp.rotation.y = p.baseYaw + Math.sin(t * 0.65 + p.phase) * 0.14;
        p.cur.rotation.y = t * 1.9 + p.phase;
        p.cur.position.y = 1.98 + Math.sin(t * 2.8 + p.phase) * 0.06;
      }
    }

    // Animate Episode 1 Towering Crimson Game Master Kayaba Akihiko (when WARNING sky is active!)
    if (this.kayabaGroup && this.kayabaGroup.visible) {
      this.kayabaGroup.position.y = 44 + Math.sin(t * 1.1) * 1.15;
      if (this.kayabaHalo) this.kayabaHalo.rotation.z = t * 0.28;
    }

    if (this.mode === 'orbit') {
      // Hero Episode 1 First-Impression Cinema Establishing Shot:
      // Low sweeping plaza vantage framing Teleport Seal, Living Players, 3D Sculpted Black Iron Palace Spire,
      // Soaring White Doves & Cloud-Veiled Overhead Floor 002 Steel Continent!
      const sway = document.body.classList.contains("still") ? 0 : Math.sin(t * 0.18) * 9.8;
      const dolly = document.body.classList.contains('still') ? 0 : Math.cos(t * 0.14) * 1.8;
      this.camera.position.set(sway, 3.8 + (document.body.classList.contains('still') ? 0 : Math.sin(t * 0.15) * 0.55), 20.2 + dolly);
      this.camera.lookAt(0, 14.8, -28);
    } else if (this.mode === 'explore') {
      this._updateExplore(dt);
    }

    if (this._christmasCtrl) {
      const eveningBoost = this.timeKey === 'warning' ? 0.4 : Math.max(this._currentNight || 0, this._currentMood === 'dusk' ? 0.72 : 0);
      this._christmasCtrl.update(t, eveningBoost, this._reduceMotion);
    }
    if (this.nearWeather) {
      this._syncNearWeatherState();
      this.nearWeather.update(dt);
    }

    this.gapWalls.update(this.player, dt, this.mode === 'explore' && !this.arrivalCamTimer && this.view.through());
    this.sight.update(this.player, dt, this.mode === 'explore' && !this.arrivalCamTimer);
    this.forest.update(this.camera);
    this.meadow.update(this.camera);
    if (this.cinemaPipeline) {
      try {
        this.cinemaPipeline.render(this.scene);
      } catch (error) {
        console.error(error);
        this.cinemaPipeline = null;
        this.renderer.render(this.scene, this.camera);
      }
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }
}
