// ai_assisted: true · human_reviewed: true
/**
 * SAO 100 Floors — Floor 015 Boss fight: Crassus the Tide-Breaker (斷潮重螯・克萊斯) in the drowned sluice.
 *
 * This file holds the hero, the ally, input, camera and damage. The rest of the fight lives in crassus/:
 *   stage.js  the hall, its light and water, and how a frame is drawn      hall.js   stones that can be broken
 *   body.js   the sculpted parts of Crassus, rig.js how they move          fight.js  what he decides, hits and destroys
 * What each blow does is data in boss-moves.js. Nothing here is magic: water, stone and weight.
 *
 * The page is separate from the open world, whose models and textures are all let go when it opens,
 * so the whole machine works for this one room.
 */

import { WaterMotion } from './water-motion.js';
import { detail } from './interaction-sounds.js';
import { patchProgress } from './progress.js';
import { createCombatFeel, createAilments } from './combat-kit.js';
import { BOSS_SCALE, BOSS_SIZE, GROWN, HALL } from './boss-moves.js';
import { createStage } from './crassus/stage.js';
import { prepareHall } from './arrival.js';
import { loadParts } from './crassus/load.js';
import { assembleCrassus } from './crassus/body.js';
import { createRig } from './crassus/rig.js';
import { createShed } from './crassus/shed.js';
import { createFight } from './crassus/fight.js';
import { createExit } from './crassus/exit.js';
import { HERO_MOVES, hitsBetween, clipAt, chargeMult, dodgeWay } from './hero-moves.js';
import { createDynres, enabled as dynresOn } from '../../shared/dynres/dynres.js';
import { enhanceMult } from './world-crafts.js';
import { createFpsMeter } from '../../shared/fps-meter/fps-meter.js';
import { settleBossClear } from './boss-settlement.js';
import * as THREE from 'three';
import { Floor015AudioEngine } from './audio-engine.js';
import { loadSharedGlb } from './shared-rig-loader.js';
import { loadFloor15Kirito } from './hero-kirito-loader.js';
import { createFollowCamera } from '../../shared/camera/follow-camera.js';
import { createBossCameraState } from './boss-camera.js';
import { createBossAttackFx } from './attack-fx.js';
import { finish } from './surface-finish.js';
import { stamp } from './sluice-craft.js';
import { sight } from './sight.js';
import { createFloor15Stats } from './floor-systems.js';
import { loadFloor15Model } from './world-assets.js';
import { closeFiles } from './disc/files.js';
import { LITE } from './phone-lite.js'; // 手機上縮小模型貼圖

const JUMP = { up: 7.4, fall: 22 }; // m/s off the ground, m/s² back down: 1.2 m high, two thirds of a second
const LOCK_DISTANCE = 14.5; // metres the lock-on camera stays behind the hero

export const WEAPONS = {
  hammer: {
    id: 'hammer',
    name: '風蝕精鋼戰錘',
    en: 'Weathered Steel Warhammer',
    dmgType: 'blunt',
    lightDmg: 145,
    skillDmg: 430,
    saltArmorMult: 1.45,
    exposedMult: 1.15,
    skillName: 'METEOR BREAK · 隕石碎殼擊',
    skillNameEn: 'METEOR BREAK',
    trailHex: 0xf7c976,
    trailCss: '#f8d288',
    recovery: 0.52,
    range: 4.1,
    bladeLen: 1.32,
    bladeCol: 0x9aa4b2
  },
  sword: {
    id: 'sword',
    name: '防鏽單手直劍',
    en: 'Brine-Tempered Straight Sword',
    dmgType: 'slash',
    lightDmg: 130,
    skillDmg: 395,
    saltArmorMult: 0.72,
    exposedMult: 1.25,
    skillName: 'VERTICAL SQUARE · 垂直四方斬',
    skillNameEn: 'VERTICAL SQUARE',
    trailHex: 0x6ce8ff,
    trailCss: '#7ceeff',
    recovery: 0.44,
    range: 4.0,
    bladeLen: 1.20,
    bladeCol: 0xdbe4ef
  },
  rapier: {
    id: 'rapier',
    name: '潮霧細劍',
    en: 'Tide-Mist Rapier',
    dmgType: 'pierce',
    lightDmg: 118,
    skillDmg: 415,
    saltArmorMult: 0.85,
    exposedMult: 1.38,
    skillName: 'LINEAR FLURRY · 線性連刺',
    skillNameEn: 'LINEAR FLURRY',
    trailHex: 0xffb8cc,
    trailCss: '#ffc2d4',
    recovery: 0.34,
    range: 4.25,
    bladeLen: 1.28,
    bladeCol: 0xedf2f7
  }
};

export const ARMORS = {
  coat: {
    id: 'coat',
    name: '礁霧韌革防潮大衣',
    en: 'Brine-Mist Leather Coat',
    hpMax: 1200,
    p2SpeedMult: 0.94
  },
  plate: {
    id: 'plate',
    name: '重鋼板甲',
    en: 'Heavy Steel Plate',
    hpMax: 1480,
    p2SpeedMult: 0.75
  }
};

/* =========================================================
 * PROCEDURAL PBR TEXTURES & SHARED CC0 WEBPS
 * ========================================================= */
/* =========================================================
 * SCULPTED FALLBACK HERO & WEATHERED STEEL WARHAMMER
 * ========================================================= */
function buildWarhammerMesh() {
  const g = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x8692a2, roughness: 0.30, metalness: 0.86 });
  const bronzeMat = new THREE.MeshStandardMaterial({ color: 0xb68d52, roughness: 0.32, metalness: 0.82 });
  const gripMat = new THREE.MeshStandardMaterial({ color: 0x2a241e, roughness: 0.72, metalness: 0.12 });

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.026, 1.18, 10), gripMat);
  shaft.position.y = 0.56;
  shaft.castShadow = true;
  g.add(shaft);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.036, 0.12, 10), bronzeMat);
  collar.position.y = 1.02;
  g.add(collar);

  // Heavy double-bevel coastal steel hammer head
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.42), steelMat);
  head.position.y = 1.14;
  head.castShadow = true;
  g.add(head);

  [-0.22, 0.22].forEach((zOff) => {
    const face = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.125, 0.06, 8), bronzeMat);
    face.rotation.x = Math.PI / 2;
    face.position.set(0, 1.14, zOff);
    g.add(face);
  });

  const spike = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.16, 6), steelMat);
  spike.position.y = 1.32;
  g.add(spike);

  const bands = [], studs = [];
  for (let i=0; i<20; i++) bands.push(new THREE.Matrix4().makeTranslation(0,0.04+i*0.034,0));
  stamp(g,new THREE.CylinderGeometry(0.028,0.029,0.029,12),gripMat,bands);
  for (const side of [-1,1]) {
    for (const z of [-0.135,0,0.135]) {
      studs.push(new THREE.Matrix4().makeTranslation(side*0.12,1.14,z));
    }
  }
  stamp(g,new THREE.IcosahedronGeometry(0.026),bronzeMat,studs);
  stamp(g,new THREE.BoxGeometry(0.247,0.226,0.025),bronzeMat,
    [-0.14,0.14].map(z => new THREE.Matrix4().makeTranslation(0,1.14,z)));
  finish(steelMat);
  return { group: g, bladeMat: steelMat };
}

function buildFallbackHeroRig(coatHex, trimHex, weaponSpec, isAlly = false) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const coatMat = new THREE.MeshStandardMaterial({ color: coatHex, roughness: 0.48, metalness: 0.26 });
  const leatherMat = new THREE.MeshStandardMaterial({ color: isAlly ? 0xefe9dd : 0x202630, roughness: 0.44, metalness: 0.32 });
  const trimMat = new THREE.MeshStandardMaterial({ color: trimHex, roughness: 0.24, metalness: 0.86 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xeed5c2, roughness: 0.58, metalness: 0.04 });
  const hairMat = new THREE.MeshStandardMaterial({ color: isAlly ? 0xb87446 : 0x151822, roughness: 0.62, metalness: 0.12 });

  [-0.12, 0.12].forEach((x) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.062, 0.78, 10), leatherMat);
    leg.position.set(x, 0.41, 0);
    leg.castShadow = true;
    body.add(leg);
  });

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.19, 0.64, 14), coatMat);
  torso.position.y = 1.12;
  torso.scale.set(1.08, 1, 0.78);
  torso.castShadow = true;
  body.add(torso);

  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.44, 0.70, 14, 1, true, -Math.PI * 0.82, Math.PI * 1.64), coatMat);
  skirt.material.side = THREE.DoubleSide;
  skirt.position.y = 0.48;
  skirt.rotation.y = Math.PI;
  body.add(skirt);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 14), skinMat);
  head.position.y = 1.63;
  body.add(head);

  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.162, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat);
  hair.position.set(0, 1.65, -0.02);
  body.add(hair);

  const cape = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 1.05, 4, 6), coatMat);
  cape.material.side = THREE.DoubleSide;
  cape.position.set(0, 0.96, -0.22);
  cape.rotation.x = 0.18;
  body.add(cape);

  const armPivot = new THREE.Group();
  armPivot.position.set(0.32, 1.32, 0.06);
  body.add(armPivot);

  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.46, 8), leatherMat);
  arm.position.set(0, -0.22, 0.12);
  arm.rotation.x = 0.65;
  armPivot.add(arm);

  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0, -0.34, 0.34);
  weaponPivot.rotation.x = Math.PI * 0.36;
  armPivot.add(weaponPivot);

  const bladeMat = new THREE.MeshStandardMaterial({
    color: weaponSpec.bladeCol,
    roughness: 0.16,
    metalness: 0.92,
    emissive: 0x000000,
    emissiveIntensity: 0
  });
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.05, weaponSpec.bladeLen, 0.02), bladeMat);
  blade.position.y = weaponSpec.bladeLen * 0.5 + 0.1;
  blade.castShadow = true;
  weaponPivot.add(blade);

  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.04, 0.06), trimMat);
  guard.position.y = 0.08;
  weaponPivot.add(guard);

  const bladeTip = new THREE.Object3D();
  bladeTip.position.set(0, weaponSpec.bladeLen + 0.12, 0);
  weaponPivot.add(bladeTip);
  const bladeBase = new THREE.Object3D();
  bladeBase.position.set(0, 0.12, 0);
  weaponPivot.add(bladeBase);

  return { root, body, cape, armPivot, weaponPivot, blade, bladeMat, bladeTip, bladeBase };
}

/* =========================================================
 * HIGH-DETAIL ARTICULATED BOSS RIG: CRASSUS THE TIDE-BREAKER
 * (8.6m x 5.4m Crustacean Titan, Breakable Salt Chest Plates,
 *  Asymmetric Crusher Hammer Claw & Saw-Tooth Claw, Bronze Chain)
 * ========================================================= */
/* =========================================================
 * MAIN FLOOR 015 3D BOSS ENGINE
 * ========================================================= */
/** Crassus put together from his sculpted parts, at his size in the hall: body, joints, and the shell he leaves behind. The creature library points here. */
function buildCrassusBossRig(parts, scene, { water, still, ground }) {
  const crab = assembleCrassus(parts), stand = new THREE.Group(); // the rig works in the model's own metres, the group makes him large
  crab.uniforms.uWater = water;
  stand.scale.setScalar(BOSS_SCALE);
  stand.add(crab.root);
  const rig = createRig(crab, { still, grow: BOSS_SCALE }), shed = createShed(parts, crab, { cells: LITE ? 24 : 46, grow: BOSS_SCALE, ground });
  scene.add(stand, shed.group);
  return { crab, rig, shed };
}

export class Floor015BossGame {
  constructor({ canvas, hud, enhance, hero = 'kirito' }) {
    this.enhance = enhance;
    this.hero = hero; // chosen in the field, saved with the world
    this.canvas = canvas;
    this.hud = hud;
    this.audio = new Floor015AudioEngine();

    this.state = 'menu'; // menu | playing | victory | defeat
    this.weaponKey = 'hammer';
    this.armorKey = 'coat';
    this.ironman = false;
    this.lockOn = true;

    this.arenaRadius = HALL.walk;
    this.clock = new THREE.Clock();
    this.elapsedFight = 0;
    this.hitstopTimer = 0;
    this.feel = createCombatFeel({ limits: { move: 0.3, roll: 0.024, decay: 1.5 } });

    // Telemetry stats
    this.parryCount = 0;
    this.switchCount = 0;
    this.pillarStuckCount = 0;

    this.keys = {};
    this.bridgeMoves = { forward: false, back: false, left: false, right: false };
    this.touchMove = { x: 0, z: 0 };
    this.statsSys = null;
    this.derivedStats = null;
    this.staminaState = null;
    this.playerAvatar = null;
    this._bossCamBody = null;
    this._newBossCam();
    this.followCam = createFollowCamera({
      distance: 7.4,
      height: 2.3,
      minDistance: 1.8,
      wallGap: 0.45,
      bodyMargin: 0.45,
      probeRadius: 0.22,
      easeOut: 5.5,
      follow: 12.0,
      fadeStart: 1.4,
      fadeEnd: 0.6,
      cast: (origin, dir, far) => this._castArenaRay(origin, dir, far)
    });
    this._initSharedStats();
    this.inputBuffer = { type: null, expire: 0 };

    // Performance, Quality & Zero-GC Scratch Pool
    // Default to 'balanced' for universal WebGL2 reliability (no MSAA DepthTexture FBO blank screen).
    this.qualityMode = 'balanced';
    this._qualityPinned = false;
    this._disposed = false;
    this._rafId = 0;
    this._contextLost = false;
    this._onContextLost = null;
    this._onContextRestored = null;
    this.currentFps = 60;
    this._fpsFrames = 0;
    this._fpsAccum = 0;
    this._lowFpsStreak = 0;
    this._tmpProj = new THREE.Vector3();
    this._tmpCamFwd = new THREE.Vector3();
    this._tmpCamRight = new THREE.Vector3();
    this._tmpDesiredPos = new THREE.Vector3();
    this._tmpDesiredLook = new THREE.Vector3();
    this._shardGeo = new THREE.TetrahedronGeometry(0.24, 0);

    this.shatterShards = [];
    this._lookAt = new THREE.Vector3();
    this.stillPicture = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.cine = null;       // a camera shot of one of the great moments
    this.fight = null;      // there once Crassus has been read from disk
    this._meetings = 0;     // the long awakening is only shown the first time

    this._initRenderer();
    this._initScene();
    this._initEntities();
    this._initVfx();
    this._bindInput();
    this.setQuality(this.qualityMode, true);
    this._resetState();
    this.entryReady = prepareHall(this, this._loadBoss(), this._loadSharedCharacterGlbs()).then(result => {
      if (!this._disposed) {
        this.hallReady = true;
        if (this._wantsStart) this.startFight();
      }
      return result;
    });

    window.__f015Game = this;
  }

  startPreview() {
    this.clock.getDelta();
    this._loop();
  }

  _initRenderer() {
    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        antialias: false, // the frame smooths its own picture
        powerPreference: 'high-performance'
      });
    } catch {
      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        antialias: false,
        powerPreference: 'default'
      });
    }
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
    this.dynres = createDynres({ // S25: lowers resolution by itself while frames are slow
      on: dynresOn(new URLSearchParams(location.search).get('dynres')),
      floor: LITE ? 0.6 : 0.75, // below that the hall looks blurred on a desktop screen
      low: 18, high: 20, // a steady 60 has frames of up to 17.8 ms: it must count as calm, or the picture never gets sharp again
      apply: () => this._applySize()
    });
    this.fpsMeter = createFpsMeter({ getScale: () => this.dynres.scale });
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this._onContextLost = (e) => {
      e.preventDefault();
      this._contextLost = true;
    };
    this._onContextRestored = () => {
      this._contextLost = false;
      this.setQuality('balanced', true);
    };
    this.canvas.addEventListener('webglcontextlost', this._onContextLost, false);
    this.canvas.addEventListener('webglcontextrestored', this._onContextRestored, false);
  }

  setQuality(mode = 'cinema', silent = false) {
    if (!['cinema', 'balanced', 'fast'].includes(mode)) mode = 'cinema';
    this.qualityMode = mode;
    this.attackFx?.setQuality?.(mode);
    if (!silent) this._qualityPinned = true;
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, { cinema: 1.5, balanced: 1.25, fast: 1 }[mode]);
    this.stage.setMode(mode);
    this._applySize();
    this.hud.onQualityChange?.(mode);
  }

  _applySize() {
    this.renderer.setPixelRatio(this.pixelRatio * (this.dynres?.scale ?? 1));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  setTouchMove(x, z) {
    this.touchMove.x = THREE.MathUtils.clamp(x, -1, 1);
    this.touchMove.z = THREE.MathUtils.clamp(z, -1, 1);
  }

  triggerTouchAction(kind) {
    if (this.state !== 'playing') return;
    this.audio.ensure();
    if (kind === 'attack') this._queueAction('attack');
    else if (kind === 'skill') this._queueAction('skill');
    else if (kind === 'parry') this._queueAction('parry');
    else if (kind === 'dodge') this._queueAction('dodge');
    else if (kind === 'jump') this.triggerJump();
    else if (kind === 'climb') this.triggerJump();
    else if (kind === 'switch') this._triggerSwitch();
    else if (kind === 'crystal') this._useCrystal();
  }

  _initScene() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 220);
    this.camera.position.set(0, 4.2, 21.5);
    this.camLook = new THREE.Vector3(0, 2.8, -5.0);
    this.stage = createStage({ renderer: this.renderer, scene: this.scene, camera: this.camera, mode: this.qualityMode, lite: LITE });
    this.exit = createExit(this.stage);
    this.heroLight = new THREE.PointLight(0xdfe9f2, 17, 8, 1.6);
    this.scene.add(this.heroLight);

    window.addEventListener('resize', () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this._applySize();
    });
  }

  /** How deep the water stands where people walk. */
  get waterLevel() { return this.stage.frame.u.water.value; }
  /** Columns that still stand and can hide or stop somebody. Once the floor has gone they are out of reach above. */
  get pillars() { return this.stage.hall.fallen.on ? [] : this.stage.hall.columns; }

  _newBossCam() {
    this.bossCam = createBossCameraState({ arenaRadius: this.arenaRadius, maxCamY: 27, lockDist: LOCK_DISTANCE, freeDist: 11.5, freePitch: 0.26 });
  }

  _setBlockers(columns) {
    this.followCam.clearBlockers();
    for (const c of columns) this.followCam.addBlocker({ a: [c.x, 0, c.z], b: [c.x, 16, c.z], radius: c.r + 0.3 });
  }

  _initEntities() {
    this.playerRig = buildFallbackHeroRig(0x161b26, 0x9fb8cc, WEAPONS[this.weaponKey], false);
    this.scene.add(this.playerRig.root);

    this.allyRig = buildFallbackHeroRig(0xf0ebe2, 0xc92a42, WEAPONS.rapier, true);
    this.scene.add(this.allyRig.root);

    this._bossCamBody = this.followCam.addBody({ capsules: [{ a: [0, 1.6, -13], b: [0, 10.4, -13], radius: 6.4 }] });

    // Heal crystal aura cylinder
    this.healAura = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 0.95, 2.4, 16, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x34e0a1, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })
    );
    this.stage.fx.add(this.healAura);
  }

  /** Crassus and the two stone wardens. Until they are here the fight cannot begin. */
  async _loadBoss() {
    try {
      const parts = await loadParts(['crassus_body', 'crassus_shell', 'crassus_claws', 'warden']);
      if (this._disposed) return;
      const hall = this.stage.hall;
      hall.raise(parts);
      Object.assign(this, buildCrassusBossRig(parts, this.scene, { water: this.stage.frame.u.water, still: this.stillPicture, ground: () => (hall.fallen.on ? hall.lift - HALL.deep : 0) }));
      this.fight = createFight(this, this.stage, this.crab, this.rig, this.shed);
      this._resetState();
      this.fight.show(1 / 60, 0);
    } catch (err) {
      console.error('[Floor015 Boss] Crassus could not be loaded:', err);
      this.hud.showCallout(this._say('Boss 模型讀取失敗，請重新整理頁面', 'The Boss could not be loaded. Please reload the page.'), '#fb7185');
    }
  }

  async _initSharedStats() {
    try {
      const resp = await fetch('../../shared/stats/stats-rules.json');
      if (!resp.ok) return;
      const rules = await resp.json();
      this.statsSys = createFloor15Stats(rules);
      this.derivedStats = this.statsSys.derive({
        level: 27,
        weaponId: this.weaponKey,
        hasBoots: true,
        hasCoat: this.armorKey === 'coat',
        durabilityPct: 100
      });
      this.staminaState = this.statsSys.createStamina(this.derivedStats);
      const game = this;
      this.ailments = createAilments({
        rules,
        lang: () => (document.documentElement.lang === 'en' ? 'en' : 'zh'),
        vitals: { get now() { return game.player.hp; }, get max() { return game.player.hpMax; }, hurt(n) { game.player.hp -= n; } }
      });
    } catch {}
  }

  _castArenaRay(origin, dir, far) {
    const step = 0.65;
    for (let d = step; d <= far; d += step) {
      const sx = origin.x + dir.x * d;
      const sy = origin.y + dir.y * d;
      const sz = origin.z + dir.z * d;
      if (Math.hypot(sx, sz) > (this.arenaRadius < HALL.walk ? HALL.well + 1.8 : HALL.radius - 1.2)) return d;
      if (sy < 0.4) return d;
    }
    return Infinity;
  }

  resetInput() {
    this.keys = {};
    this.bridgeMoves.forward = false;
    this.bridgeMoves.back = false;
    this.bridgeMoves.left = false;
    this.bridgeMoves.right = false;
    if (this.player) this.player.held = false;
    this.touchMove.x = 0;
    this.touchMove.z = 0;
  }

  /** Attack held down: the string rolls into a charge. */
  holdAttack(on) { this.player.held = !!on && this.state === 'playing'; }
  triggerCharge() { if (this.state === 'playing') this._queueAction('charge'); }
  triggerSecond() { if (this.state === 'playing') this._queueAction('second'); }
  triggerAttack() { if (this.state === 'playing') this._queueAction('attack'); }
  triggerSkill() { if (this.state === 'playing') this._queueAction('skill'); }
  triggerParry() { if (this.state === 'playing') this._queueAction('parry'); }
  triggerSwitch() { if (this.state === 'playing') this._triggerSwitch(); }
  triggerCrystal() { if (this.state === 'playing') this._useCrystal(); }
  triggerDodge() { if (this.state === 'playing') this._queueAction('dodge'); }
  triggerJump() {
    if (this.state !== 'playing') return;
    this._queueAction('jump');
  }

  _ensureWeaponGlb(key) {
    if (key === 'hammer') return Promise.resolve(null);
    this._weaponGlbs ??= {};
    if (this._weaponGlbs[key] !== undefined) return Promise.resolve(this._weaponGlbs[key]);
    this._weaponGlbPending ??= {};
    if (this._weaponGlbPending[key]) return this._weaponGlbPending[key];
    let loader = null;
    if (key === 'sword') loader = loadSharedGlb('weapon_straight_sword.glb', { targetHeight: 1.20, role: 'weapon_sword' });
    else if (key === 'rapier') loader = loadSharedGlb('weapon_rapier.glb', { targetHeight: 1.25, role: 'weapon_rapier' });
    else if (key === 'falchion') loader = loadFloor15Model('tide_cleaver.glb', { targetHeight: 1.25, sinkY: 0, envMapIntensity: 1.38 }).then((w) => (w?.group ? w : null));
    if (!loader) return Promise.resolve(null);
    return (this._weaponGlbPending[key] = loader.catch(() => null).then((glb) => {
      this._weaponGlbs[key] = glb || null;
      if (!this._disposed && glb && this.weaponKey === key && this.playerGlbRig) this._attachPlayerWeaponToGlb();
      return glb || null;
    }));
  }

  async _loadSharedCharacterGlbs() {
    this._weaponGlbs ??= {};
    const needSelected = this.weaponKey !== 'hammer' && this.weaponKey !== 'rapier';
    const [avatar, allyGlb, rapierGlb] = await Promise.all([
      loadFloor15Kirito({ form: 'combat', targetHeight: 1.74, weaponPreset: 'elucidator', character: this.hero }).catch(() => null),
      loadSharedGlb('ally_rapier_fencer.glb', { targetHeight: 1.64, role: 'ally' }),
      this._ensureWeaponGlb('rapier'),
      needSelected ? this._ensureWeaponGlb(this.weaponKey) : null
    ]);

    if (avatar && avatar.group) {
      this.playerRig.body.visible = false;
      this.playerAvatar = avatar;
      this.playerGlbRig = avatar;
      this.playerRig.root.add(avatar.group);
      this._attachPlayerWeaponToGlb();
    } else {
      const playerGlb = await loadSharedGlb('player_swordsman.glb', { targetHeight: 1.74, role: 'player' });
      if (playerGlb) {
        this.playerRig.body.visible = false;
        this.playerGlbRig = playerGlb;
        this.playerRig.root.add(playerGlb.group);
        this._attachPlayerWeaponToGlb();
      }
    }

    if (allyGlb) {
      this.allyRig.body.visible = false;
      this.allyGlbRig = allyGlb;
      this.allyRig.root.add(allyGlb.group);
      if (rapierGlb && allyGlb.rightHandBone) {
        const clone = rapierGlb.group.clone(true);
        clone.rotation.set(Math.PI * 0.44, 0, 0);
        allyGlb.rightHandBone.add(clone);
      }
    }
  }

  _attachPlayerWeaponToGlb() {
    if (!this.playerGlbRig || !this.playerGlbRig.rightHandBone) return;
    this._heldWeapon?.removeFromParent();

    const spec = WEAPONS[this.weaponKey];
    const holder = new THREE.Group();
    this._heldWeapon = holder;

    // A hero with a sword of their own fights with that one; it waits in its scabbard while another weapon is out
    const own = this.playerGlbRig.ownWeapon, theirs = own && this.weaponKey === 'sword' ? own : null;
    if (theirs) {
      own.mesh.position.set(0, 0, 0);
      own.mesh.quaternion.identity();
      holder.add(own.mesh);
    } else own?.sheathe();
    if (theirs) { /* already in the holder */ } else if (this.weaponKey === 'hammer') {
      const wh = buildWarhammerMesh();
      holder.add(wh.group);
    } else {
      const glb = this._weaponGlbs?.[this.weaponKey];
      if (glb) {
        holder.add(glb.group.clone(true));
      } else {
        if (this._weaponGlbs?.[this.weaponKey] === undefined) this._ensureWeaponGlb(this.weaponKey);
        const fallbackBlade = new THREE.Mesh(
          new THREE.BoxGeometry(0.05, spec.bladeLen, 0.02),
          new THREE.MeshStandardMaterial({ color: spec.bladeCol, roughness: 0.18, metalness: 0.92 })
        );
        fallbackBlade.position.y = spec.bladeLen * 0.5;
        holder.add(fallbackBlade);
      }
    }

    // Rebind Sword Skill trail tip & base directly to the active held weapon!
    const tip = new THREE.Object3D();
    tip.position.set(0, theirs ? theirs.length : spec.bladeLen + 0.05, 0);
    holder.add(tip);
    const base = new THREE.Object3D();
    base.position.set(0, 0.16, 0);
    holder.add(base);
    this.playerRig.bladeTip = tip;
    this.playerRig.bladeBase = base;

    if (this.playerGlbRig.holdWeapon) this.playerGlbRig.holdWeapon(holder, theirs ? theirs.grip : this.weaponKey === 'hammer' ? 0.2 : 0.13);
    else {
      holder.rotation.set(Math.PI * 0.44, 0, 0);
      this.playerGlbRig.rightHandBone.add(holder);
    }
    this.playerGlbRig.fitBlade?.(tip);
  }

  _initVfx() {
    // S33 shared sword-trail + Boss arena attack VFX controller
    this.attackFx = createBossAttackFx({ THREE, scene: this.stage.fx, camera: this.camera, quality: this.qualityMode });
  }

  _bindInput() {
    window.addEventListener('keydown', (e) => {
      if (e.isComposing || e.keyCode === 229 || e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) return;
      if (e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
        this.keys[e.code] = true;
      }
      if (this.state !== 'playing' || e.repeat) return;
      // WASD, ShiftLeft, Space, KeyF, Escape are owned by shared action-bridge (bindKeyboard) in boss.html
      if (e.code === 'KeyE') {
        this._queueAction('skill');
      } else if (e.code === 'KeyR') {
        this._queueAction('second');
      } else if (e.code === 'KeyQ') {
        this._triggerSwitch();
      } else if (e.code === 'Tab') {
        e.preventDefault();
        this.lockOn = !this.lockOn;
        this.hud.setLockOn(this.lockOn);
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
    });
    window.addEventListener('blur', () => this.resetInput());

    this.canvas.addEventListener('mousedown', (e) => {
      if (this.state !== 'playing') return;
      if (e.button === 0) { this._queueAction('attack'); this.holdAttack(true); }
      else if (e.button === 2) this._queueAction('parry');
    });

    window.addEventListener('mouseup', (e) => { if (e.button === 0) this.holdAttack(false); });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  setWeapon(key) {
    if (!WEAPONS[key]) return;
    if (this.weaponKey !== key && this.state === 'playing') this.audio.draw(key);
    this.weaponKey = key;
    const spec = WEAPONS[key];
    this.attackFx?.clear();
    this.playerRig.blade.scale.set(1, spec.bladeLen / 1.2, 1);
    this.playerRig.bladeMat.color.setHex(spec.bladeCol);
    this._attachPlayerWeaponToGlb();
  }
  setArmor(key) {
    if (!ARMORS[key]) return;
    this.armorKey = key;
    if (this.player) {
      this.player.hpMax = ARMORS[key].hpMax;
      this.player.hp = this.player.hpMax;
    }
  }

  setIronman(flag) {
    this.ironman = !!flag;
  }

  setMuted(flag) {
    this.audio.setMuted(flag);
  }

  _resetState() {
    const armor = ARMORS[this.armorKey];
    this.elapsedFight = 0;
    this.hitstopTimer = 0;
    this.feel.clear();
    this.ailments?.clear();
    this.parryCount = 0;
    this.switchCount = 0;
    this.pillarStuckCount = 0;

    this.waterMotion = new WaterMotion();
    this.player = {
      x: 0,
      y: 0,
      z: 25,
      yaw: Math.PI,
      hp: armor.hpMax,
      hpMax: armor.hpMax,
      crystals: 3,
      action: 'idle',
      timer: 0,
      invuln: 0,
      parryWindow: 0,
      switchCooldown: 0,
      move: null, kind: '', moveK: 0, part: 0, // the move from hero-moves.js being played, and how far (0–1)
      air: 0, airV: 0,                         // height above whatever the hero stands on
      chain: 0, chainLeft: 0,                  // next step of the light string, and how long it is remembered
      held: false, chargeT: 0, chargeAuto: false,
      secondCd: 0, counterLeft: 0, riposteLeft: 0, struggle: 0,
      dodgeX: 0, dodgeZ: 1,
      onPlatform: false, falling: false,
      vx: 0,
      vz: 0,
      walkPhase: 0
    };

    this.ally = {
      x: -4.2,
      y: 0,
      z: 18.0,
      yaw: Math.PI,
      aggroTimer: 0,
      attackCd: 0.6,
      slashTimer: 0,
      walkPhase: 0
    };

    this.boss = {
      x: 0,
      y: 0,
      z: -11,
      size: BOSS_SIZE,
      yaw: 0,
      hp: 42000,
      hpMax: 42000,
      saltArmor: 6000,
      saltArmorMax: 6000,
      saltBroken: false,
      phase: 1,
      state: 'stalk', // stalk | windup | strike | recover | stagger | claw_stuck | flood_cast | dead
      attackType: 'maul',
      timer: 1.5,
      hitApplied: false,
      target: 'player',
      lastTide: false, untouchable: false, poise: 0,
      queue: [], count: 0, lastString: '', stateDur: 1, under: false, deadT: 0, rigState: 'sleep'
    };
    this.arenaRadius = HALL.walk;
    this._newBossCam();
    this.followCam.reset(); // a new fight starts with the view already behind the hero
    this.playerAvatar?.stopMove?.();
    if (this.fight) this.fight.reset();
    else this.stage.clear();
    this.exit.hide();
    this.attackFx?.clear();

    this.playerRig.root.position.set(this.player.x, 0, this.player.z);
    this.playerRig.root.rotation.y = this.player.yaw;
    this.allyRig.root.position.set(this.ally.x, 0, this.ally.z);
  }

  startFight() {
    if (!this.hallReady) { // still reading: begin as soon as he is here
      this._wantsStart = true;
      this.hud.showCallout(this._say('大廳準備中…', 'Preparing the hall…'), '#7de8ff');
      return;
    }
    this._wantsStart = false;
    this._resetState();
    this.state = 'playing';
    this.audio.ensure();
    this.audio.playBronzeBell(82.41);
    this.audio.startBgm(1);
    this.hud.onStart();
    if (!this._meetings++) this.fight.wake();
    else { this.boss.rigState = null; this.boss.timer = 1.2; this.audio.boss.event('roar'); }
    this.hud.showBanner(
      this._say('沉潮海蝕石閘廳', 'THE DROWNED SLUICE'),
      this._say('斷潮重螯・克萊斯', 'Crassus the Tide-Breaker')
    );
  }

  _queueAction(type) {
    if (this.fight?.scene?.name === 'wake') { this.fight.skip(); return; }
    if (this.player.action === 'held') { this.player.struggle++; return; }
    this.inputBuffer = { type, expire: performance.now() + (type === 'dodge' || type === 'parry' ? 160 : 260) };
  }

  _consumeBuffer() {
    if (!this.inputBuffer.type || performance.now() > this.inputBuffer.expire) return;
    const p = this.player;
    if (p.air > 0) return; // feet first; a key pressed just before landing still counts
    const act = this.inputBuffer.type;
    // A move may be left once its last blow is out; a charge can always be dropped for a dodge or a parry
    const free = p.action === 'idle' || (p.action === 'move' && p.moveK >= (p.move.next ?? 1)) || (p.action === 'charge' && act !== 'attack' && act !== 'jump');
    if (!free) return;
    this.inputBuffer.type = null;

    const spec = WEAPONS[this.weaponKey];
    if (act === 'dodge') {
      this._startDodge(p);
    } else if (act === 'jump') {
      p.action = 'idle';
      p.air = 0.001;
      p.airV = JUMP.up; this.audio.jump(false, this.waterLevel > p.y + .05);
      if (this.waterLevel > p.y + .05) detail(this.audio, 'lift');
      this.playerAvatar?.playAction?.('Jump', { fadeIn: 0.08, duration: 2 * JUMP.up / JUMP.fall, loop: false });
    } else if (act === 'attack') {
      if (p.riposteLeft > 0) this._startMove(HERO_MOVES.riposte, 'riposte');
      else if (p.counterLeft > 0) this._startMove(HERO_MOVES.counter, 'counter');
      else {
        const chain = HERO_MOVES.light[this.weaponKey];
        if (p.chainLeft <= 0) p.chain = 0;
        this._startMove(chain[p.chain], 'light');
        p.chain = (p.chain + 1) % chain.length;
      }
    } else if (act === 'skill') {
      this._startMove(HERO_MOVES.skill[this.weaponKey], 'skill');
      this.hud.showCallout(this._say(spec.skillName, spec.skillNameEn || spec.skillName), spec.trailCss);
    } else if (act === 'second') {
      if (p.secondCd > 0) {
        this.hud.showCallout(this._say(`冷卻中 ${p.secondCd.toFixed(1)} 秒`, `Ready in ${p.secondCd.toFixed(1)} s`), '#94a3b8');
        return;
      }
      const move = HERO_MOVES.second[this.weaponKey];
      p.secondCd = move.cd;
      this._startMove(move, 'second');
      if (move.invuln) p.invuln = Math.max(p.invuln, move.invuln);
    } else if (act === 'charge') {
      this._startCharge(true);
    } else if (act === 'parry') {
      p.action = 'parry';
      p.timer = 0.42;
      p.parryWindow = 0.30;
      this._faceBoss(p);
      this.playerAvatar?.playAction?.('Parry', { fadeIn: 0.05, duration: 0.36, loop: false });
    }
  }

  _say(zh, en) { return document.documentElement.lang === 'en' ? en : zh; }

  _startMove(move, kind) {
    const p = this.player;
    Object.assign(p, { action: 'move', move, kind, moveK: 0, part: 0, timer: move.dur });
    p.counterLeft = p.riposteLeft = 0;
    this._faceBoss(p);
    this.audio.beginStroke(kind, this.weaponKey, move);
    if (move.name) this.hud.showCallout(this._say(move.name, move.en), WEAPONS[this.weaponKey].trailCss);
    if (move.step >= 1.4) {
      this.attackFx?.onFootworkDust({
        x: p.x, y: p.y, z: p.z,
        vx: Math.sin(p.yaw) * 4.5, vz: Math.cos(p.yaw) * 4.5,
        style: 'step', waterLevel: this.waterLevel, onPlatform: p.onPlatform
      });
    }
    if (this.playerAvatar?.playMove) this.playerAvatar.playMove(move);
    else this.playerAvatar?.playAction?.(clipAt(move, 0)[0], { fadeIn: 0.06, duration: move.dur });
  }

  _startCharge(auto = false) {
    const p = this.player;
    p.action = 'charge';
    p.chargeT = auto ? HERO_MOVES.charge.hold : 0;
    p.chargeAuto = auto;
    this.playerAvatar?.holdPose?.(HERO_MOVES.charge.pose);
  }

  _startDodge(p) {
    const { x, z, mag } = this._moveIntent();
    const facing = this.lockOn ? Math.atan2(this.boss.x - p.x, this.boss.z - p.z) : p.yaw;
    const fx = Math.sin(facing), fz = Math.cos(facing);
    const way = mag > 0.01 ? dodgeWay(x * fx + z * fz, z * fx - x * fz) : 'back';
    p.dodgeX = mag > 0.01 ? x : -fx;
    p.dodgeZ = mag > 0.01 ? z : -fz;
    p.yaw = way === 'forward' ? Math.atan2(p.dodgeX, p.dodgeZ) : facing;
    p.action = 'dodge';
    p.timer = 0.34;
    p.invuln = 0.38;
    this.audio.playDodge(way === 'forward' && this.waterLevel > p.y + .05);
    p.dodgeWay = way;
    this.attackFx?.onFootworkDust({
      x: p.x, y: p.y, z: p.z,
      vx: p.dodgeX * 6.0, vz: p.dodgeZ * 6.0,
      style: way === 'forward' ? 'roll' : 'step',
      waterLevel: this.waterLevel, onPlatform: p.onPlatform
    });
    const move = HERO_MOVES.dodge[way];
    if (this.playerAvatar?.playMove) this.playerAvatar.playMove(move);
    else this.playerAvatar?.playAction?.(move.clip, { fadeIn: 0.06, duration: move.dur });
  }

  /** Where the stick or the keys point, in the world. */
  _moveIntent() {
    let mx = this.touchMove.x, mz = -this.touchMove.z;
    if (this.bridgeMoves.forward || this.keys.ArrowUp) mz -= 1;
    if (this.bridgeMoves.back || this.keys.ArrowDown) mz += 1;
    if (this.bridgeMoves.left || this.keys.ArrowLeft) mx -= 1;
    if (this.bridgeMoves.right || this.keys.ArrowRight) mx += 1;
    const mag = Math.hypot(mx, mz);
    const f = this.camera.getWorldDirection(this._tmpCamFwd);
    f.y = 0;
    f.normalize();
    if (mag > 0.01) { mx /= mag; mz /= mag; }
    return { x: -f.z * mx - f.x * mz, z: f.x * mx - f.z * mz, mag };
  }

  _triggerSwitch() {
    const p = this.player;
    if (p.switchCooldown > 0 || this.boss.state === 'dead') return;
    p.switchCooldown = 10.0;
    this.switchCount++;
    this.boss.target = 'ally';
    this.ally.aggroTimer = 5.8;
    this.audio.playSwitchCall();
    this._spawnSparks(this.ally.x, this.ally.y + 1.3, this.ally.z, 0x7de8ff, 34, 7.2);
    this.hud.showCallout(this._say('SWITCH! — 細劍隊友接手仇恨！', 'SWITCH! — Rapier ally takes aggro!'), '#7de8ff');
  }

  _useCrystal() {
    const p = this.player;
    if (p.crystals <= 0 || p.hp >= p.hpMax) return;
    p.crystals--;
    p.hp = Math.min(p.hpMax, p.hp + 480);
    this.audio.playCrystalHeal();
    this.healAura.material.opacity = 0.85;
    this._spawnSparks(p.x, p.y + 1.1, p.z, 0x34e0a1, 36, 5.4);
    this.hud.showCallout('HEALING CRYSTAL +480 HP', '#34e0a1');
  }

  _faceBoss(ent) {
    ent.yaw = Math.atan2(this.boss.x - ent.x, this.boss.z - ent.z);
  }

  /* =========================================================
   * VFX SPAWNERS (SHARED GEOMETRY & MATERIAL POOLS — ZERO LEAKS!)
   * ========================================================= */
  _spawnSparks(x, y, z, colorHex, count = 28, speed = 7.5) {
    this.attackFx?.spawnSparks(x, y, z, colorHex, count, speed);
  }

  _spawnPolygonShatter(x, y, z, spread = 1.6) {
    const palette = [0x7de8ff, 0xe8f6ff, 0x38bdf8, 0xd4b47c];
    const shardCount = Math.round((this.qualityMode === 'fast' ? 40 : 68) * (spread > 4 ? 2.4 : 1));
    for (let i = 0; i < shardCount; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: palette[i % palette.length],
        transparent: true,
        opacity: 0.94,
        toneMapped: false,
        side: THREE.DoubleSide
      });
      const m = new THREE.Mesh(this._shardGeo, mat);
      m.scale.setScalar(0.75 + Math.random() * 1.15);
      m.position.set(x + (Math.random() - 0.5) * spread, y + 0.8 + Math.random() * spread * 0.8, z + (Math.random() - 0.5) * spread);
        this.stage.fx.add(m);
      this.shatterShards.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 4.2,
        vy: 1.5 + Math.random() * 4.6,
        vz: (Math.random() - 0.5) * 4.2,
        life: 1.5 + Math.random() * 1.4
      });
    }
  }

  _projectToScreen(x, y, z) {
    const v = this._tmpProj.set(x, y, z).project(this.camera);
    return {
      x: (v.x * 0.5 + 0.5) * window.innerWidth,
      y: (-v.y * 0.5 + 0.5) * window.innerHeight,
      visible: v.z < 1 && v.z > -1
    };
  }

  /* =========================================================
   * PHASE TRANSITIONS & SALT ARMOR SHATTER
   * ========================================================= */
  /** The crust of salt bursts off shell and claws. */
  _shatterSaltArmor(silent = false) {
    const b = this.boss;
    if (b.saltBroken) return;
    b.saltBroken = true;
    b.saltArmor = 0;
    this.crab.setSalt(false);
    this.stage.hall.chips(b.x, 5.5, b.z, 26, 11, { size: 1.3 });
    this.stage.spray.dust(b.x, 4.5, b.z, 6, 1.2);
    this.audio.playSaltCrack(true, 'armour_off');
    if (silent) return;
    this.feel.emit('heavy');
    b.state = 'stagger';
    b.timer = b.stateDur = 2;
    b.queue = [];
    b.y = 0;
    b.under = false;
    this.hud.showCallout(this._say('鹽甲粉碎 — 腹縫弱點暴露', 'SALT ARMOUR SHATTERED — the belly seam is open'), '#fde68a');
  }

  _triggerPhase2() {
    if (!this.boss.saltBroken) this._shatterSaltArmor(true);
    this.audio.boss.hush();
    this.fight.flood();
  }

  _triggerPhase3() {
    this.audio.boss.hush();
    this.fight.moult();
  }

  /** S20: a weapon enhanced at Klaus's smithy hits as hard here as it does outside. */
  _enhanced() { return enhanceMult(this.enhance?.(this.weaponKey) || 0); }

  _damageBoss(amount, isSkill = false, finisher = isSkill) {
    if (this.boss.state === 'dead' || this.boss.untouchable) return;
    const spec = WEAPONS[this.weaponKey];
    let mult = 1.0;
    let style = isSkill ? 'skill' : 'normal';
    let armoredDeflect = false;

    if (this.boss.state === 'claw_stuck') {
      mult = 1.95;
      style = 'break';
    } else if (this.boss.state === 'stagger') {
      mult = 1.75;
      style = 'break';
    } else if (!this.boss.saltBroken) {
      // Phase 1 Salt Crust Armor resists slash, weak to Blunt/Hammer & Sword Skills!
      const armorDmg = Math.round(amount * spec.saltArmorMult * (isSkill ? 1.45 : 1.0));
      this.boss.saltArmor = Math.max(0, this.boss.saltArmor - armorDmg);
      if (spec.dmgType === 'slash' && !isSkill) {
        mult = 0.65;
        armoredDeflect = true;
      } else {
        mult = spec.saltArmorMult >= 1.2 ? 1.2 : 0.9;
      }
      if (this.boss.saltArmor <= 0) {
        this._shatterSaltArmor(false);
      }
    } else {
      mult = spec.exposedMult;
    }

    const dmg = Math.round(amount * mult);
    this.boss.hp = Math.max(0, this.boss.hp - dmg);
    this.audio.playHit(isSkill || style === 'break', armoredDeflect, style === 'break');
    this.attackFx?.onBossHit({
      player: this.player,
      boss: this.boss,
      weaponKey: this.weaponKey,
      colorHex: spec.trailHex,
      isSkill,
      finisher,
      armoredDeflect,
      saltBroken: this.boss.saltBroken,
      isBreak: style === 'break'
    });
    this.hitstopTimer = this.feel.land({ heavy: finisher, crit: finisher && style === 'break' });
    this.rig.hit(this.player.x, this.player.z, finisher ? 2.6 : 1);
    this.crab.uniforms.uFlash.value = finisher ? 0.8 : 0.4;
    if (!this.boss.saltBroken && finisher) this.stage.hall.chips(this.player.x * 0.4 + this.boss.x * 0.6, 2.2, this.player.z * 0.4 + this.boss.z * 0.6, 4, 6);

    const pt = this._projectToScreen(this.boss.x + (Math.random() - 0.5) * 1.4, this.boss.y + 8.5, this.boss.z);
    if (pt.visible && this.hud.spawnDamage) {
      this.hud.spawnDamage(pt.x, pt.y, dmg, armoredDeflect ? 'armor' : style);
    }

    if (this._turnPhase()) return;
    if (this.boss.hp <= 0) this._handleVictory();
    else if (style !== 'break') this.fight.poise(dmg * 0.5);
  }

  /** His mind, his claws and what they break: crassus/fight.js. */
  _updateBoss(dt) {
    this.fight.update(dt);
  }

  /** The fight moves on when his HP has fallen far enough, whoever struck. */
  _turnPhase() {
    const b = this.boss, left = b.hp / b.hpMax;
    if (b.hp <= 0 || b.untouchable) return false;
    if (b.phase === 1 && left <= 0.60) this._triggerPhase2();
    else if (b.phase === 2 && left <= 0.25) this._triggerPhase3();
    else return false;
    return true;
  }

  _handleVictory() {
    this.boss.state = 'dead';
    this.audio.boss.hush();
    this.audio.boss.event('died');
    this.state = 'victory';
    this.boss.deadT = 0;
    this.boss.queue = [];
    if (this.player.action === 'held') this._letGo();
    this.player.action = 'idle';
    this.playerAvatar?.stopMove?.();
    this.fight.end();
    this.audio.stopBgm();

    // One transaction on the shared save; a save that cannot be read is left untouched.
    const health = { hp: this.player.hp, hpMax: this.player.hpMax };
    patchProgress((w) => settleBossClear(w, health)).then((r) => { if (!r.ok) this.hud.onSaveFailed?.(); });

    const rank = (this.elapsedFight < 270 && (this.parryCount >= 2 || this.pillarStuckCount >= 1))
      ? 'S'
      : (this.elapsedFight < 420 ? 'A' : 'B');

    setTimeout(() => {
      this.hud.onVictory({
        timeSec: this.elapsedFight,
        parries: this.parryCount,
        switches: this.switchCount,
        pillarStucks: this.pillarStuckCount,
        rank
      });
    }, 4600);
  }

  _shatterBoss() {
    this.crab.root.visible = false;
    this.audio.playPolygonShatter();
    this.audio.finishFight();
    this._spawnPolygonShatter(this.boss.x, this.boss.y + 0.5, this.boss.z, 8);
    this.exit.show();
    this.playerAvatar?.smile?.(3);
    this.playerAvatar?.playAction?.('Victory', { fadeIn: 0.16, loop: false });
  }

  /** After the last blow: Crassus rears, collapses and breaks into light, and the hero breathes out. */
  _updateAftermath(dt) {
    const b = this.boss, was = b.deadT;
    b.deadT += dt;
    b.y = Math.max(0, b.y - 14 * dt);
    if (was < 1.25 && b.deadT >= 1.25) this.fight.crash(b.x, b.z);
    if (this.crab.root.visible) this.crab.uniforms.uGone.value = Math.max(0, (b.deadT - 2.1) / 1.1);
    if (was < 3.1 && b.deadT >= 3.1) this._shatterBoss();
    this.playerAvatar?.update?.(dt, { speed: 0, walkPhase: this.player.walkPhase, time: this.elapsedFight + b.deadT, wade: 0, grounded: true });
  }

  _damagePlayer(amount, parryable = true) {
    if (this.player.invuln > 0 || this.state !== 'playing' || this.boss.untouchable) return false;

    if (parryable && this.player.parryWindow > 0) {
      this.parryCount++;
      this.player.parryWindow = 0;
      this.player.invuln = 0.55;
      this.player.action = 'idle';
      this.player.riposteLeft = HERO_MOVES.riposte.within;
      this.boss.queue = [];
      this.playerAvatar?.playAction?.('ParryDeflect', { fadeIn: 0.03, duration: 0.42, loop: false });
      this.rig.hit(this.player.x, this.player.z, 4);
      this.fight.parried();
      this.hitstopTimer = this.feel.land({ crit: true });
      this.feel.emit('parry');
      this.boss.state = 'stagger';
      this.boss.timer = this.boss.stateDur = 2.2;
      this.boss.under = false;
      this.audio.playParryClang();
      this.audio.boss.hush();
      this.audio.boss.event('parried');
      this.attackFx?.onPerfectParry(this.player, this.boss, this.playerRig);
      this.hud.showCallout(this._say('PERFECT PARRY — 彈反破防 ×1.75', 'PERFECT PARRY — Guard broken ×1.75'), '#fde68a');
      return false;
    }

    this.player.hp = Math.max(0, this.player.hp - amount);
    this.player.invuln = 0.62;
    this.feel.emit('hurt');
    this.playerAvatar?.hurt?.();
    if (this.player.action === 'idle') this.playerAvatar?.playAction?.('HitStagger', { fadeIn: 0.04, duration: 0.4, loop: false });
    this.audio.playHurt();
    this._spawnSparks(this.player.x, this.player.y + 1.2, this.player.z, 0xe13d52, 26, 6.2);

    const pt = this._projectToScreen(this.player.x, this.player.y + 1.9, this.player.z);
    if (pt.visible && this.hud.spawnDamage) {
      this.hud.spawnDamage(pt.x, pt.y, amount, 'hurt');
    }

    if (this.player.hp <= 0) {
      this.state = 'defeat'; this.audio.boss.reset();
      this.audio.stopBgm();
      this.audio.playPolygonShatter();
      this._spawnPolygonShatter(this.player.x, this.player.y, this.player.z);
      this.hud.onDefeat(this.ironman);
    }
    return true;
  }

  /* =========================================================
   * WHERE PEOPLE MAY STAND
   * ========================================================= */
  /** Nobody stands inside the crab: whoever is under the shell or among its legs is eased out to its edge. */
  _keepOffBoss(ent, dt) {
    const b = this.boss;
    if (b.state === 'dead' || b.under || ent.action === 'held' || ent.action === 'dodge' || (ent.action === 'move' && ent.move?.through) || b.y > 4) return;
    const dx = ent.x - b.x, dz = ent.z - b.z, s = Math.sin(b.yaw), c = Math.cos(b.yaw);
    const side = dx * c - dz * s, ahead = dx * s + dz * c + 0.6 * BOSS_SIZE; // the shell's middle lies a little behind its feet
    const r = Math.hypot(side / (3.7 * BOSS_SIZE), ahead / (3.0 * BOSS_SIZE));
    if (r >= 1) return;
    const k = r > 0.05 ? (1 / r - 1) * (1 - Math.exp(-dt * 12)) : 0, x = side * k, z = r > 0.05 ? ahead * k : 3 * dt;
    ent.x += x * c + z * s;
    ent.z += -x * s + z * c;
  }

  _constrainEntity(ent, radius = 0.55) {
    const dist = Math.hypot(ent.x, ent.z), maxR = this.arenaRadius - radius;
    if (dist > maxR) {
      ent.x = (ent.x / dist) * maxR;
      ent.z = (ent.z / dist) * maxR;
    }
    for (const p of this.pillars) {
      if (!p.intact) continue;
      const dx = ent.x - p.x, dz = ent.z - p.z, d = Math.hypot(dx, dz), minD = p.r + radius;
      if (d < minD && d > 0.001) {
        ent.x = p.x + (dx / d) * minD;
        ent.z = p.z + (dz / d) * minD;
      }
    }
  }

  /* =========================================================
   * PLAYER, ALLY & CRASSUS 3-PHASE UPDATE LOOPS
   * ========================================================= */
  _updatePlayer(dt) {
    const p = this.player;
    const spec = WEAPONS[this.weaponKey];
    const armor = ARMORS[this.armorKey];
    if (p.invuln > 0) p.invuln -= dt;
    if (p.parryWindow > 0) p.parryWindow -= dt;
    if (p.switchCooldown > 0) p.switchCooldown -= dt;

    for (const n of ['chainLeft', 'secondCd', 'counterLeft', 'riposteLeft']) if (p[n] > 0) p[n] -= dt;
    if (p.action === 'held' && this.boss.state !== 'grab') this._letGo();
    this._consumeBuffer();

    const { x: wx, z: wz, mag } = this.cine ? { x: 0, z: 0, mag: 0 } : this._moveIntent();

    // The sea drags at the knees, rubble at the feet
    const surfY = Math.max(this.stage.hall.walkAt(p.x, p.z), this.waterLevel > 0.5 ? -0.2 : -9); // rubble fills the craters once they are under water
    const inMud = surfY < -0.16; // broken slabs give no good footing
    const inKneeWater = this.waterLevel >= 0.7;

    let speedMult = 1.0;
    if (inKneeWater) speedMult = armor.p2SpeedMult;

    if (p.action === 'idle') {
      if (mag > 0.01) {
        const targetVx = wx * 8.2 * speedMult;
        const targetVz = wz * 8.2 * speedMult;
        const accel = inMud ? 4.2 : 16.0;
        p.vx += (targetVx - p.vx) * Math.min(1, dt * accel);
        p.vz += (targetVz - p.vz) * Math.min(1, dt * accel);
        p.yaw = Math.atan2(wx, wz);
      } else {
        const damp = inMud ? 3.5 : 14.0;
        p.vx *= Math.max(0, 1 - damp * dt);
        p.vz *= Math.max(0, 1 - damp * dt);
        if (this.lockOn) this._faceBoss(p);
      }
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      this.playerRig.armPivot.rotation.set(0, 0, 0);
      this.playerRig.bladeMat.emissiveIntensity = 0;
    } else {
      p.timer -= dt;
      if (p.action === 'dodge') {
        const dodgeSpd = 14.5 * speedMult;
        p.x += p.dodgeX * dodgeSpd * dt;
        p.z += p.dodgeZ * dodgeSpd * dt;
        this.playerRig.body.rotation.x = 0.55;
        this._rollDustTimer = (this._rollDustTimer || 0) - dt;
        if (p.dodgeWay === 'forward' && this._rollDustTimer <= 0) {
          this._rollDustTimer = 0.065;
          this.attackFx?.onFootworkDust({
            x: p.x, y: p.y, z: p.z,
            vx: p.dodgeX * dodgeSpd, vz: p.dodgeZ * dodgeSpd,
            style: 'roll', waterLevel: this.waterLevel, onPlatform: p.onPlatform
          });
        }
      } else if (p.action === 'move') {
        this._stepMove(dt, spec);
      } else if (p.action === 'charge') {
        p.timer = 1;
        p.chargeT += dt;
        this._faceBoss(p);
        const full = HERO_MOVES.charge.full, was = p.chargeT - dt;
        const justFull = was < full && p.chargeT >= full;
        this.attackFx?.onChargeHold(p, this.weaponKey, this.playerRig, p.chargeT / full, justFull);
        if (justFull) {
          this.audio.playCharge();
        }
        if (p.chargeAuto ? p.chargeT >= full : !p.held) {
          p.chargeMult = chargeMult(p.chargeT);
          this._startMove(HERO_MOVES.charge.release, 'charge');
          this.hud.showCallout(this._say(HERO_MOVES.charge.name, HERO_MOVES.charge.en), spec.trailCss);
        }
      } else if (p.action === 'held') {
        p.timer = 1;
        const b = this.boss;
        const c = this.rig.claws, rate = Math.min(1, dt * 14); // between the two claws, lifted off his feet
        p.x += ((c[0].tip.x + c[1].tip.x) / 2 - p.x) * rate;
        p.z += ((c[0].tip.z + c[1].tip.z) / 2 - p.z) * rate;
        p.air = Math.max(0.01, p.air + (Math.max(0.05, (c[0].tip.y + c[1].tip.y) / 2 - 1) - p.air) * rate);
        p.airV = 0;
        p.yaw = b.yaw + Math.PI;
      } else if (p.action === 'parry') {
        this.playerRig.armPivot.rotation.set(-1.1, -0.7, 0.85);
        this.playerRig.bladeMat.emissive.setHex(0xfde68a);
        this.playerRig.bladeMat.emissiveIntensity = p.parryWindow > 0 ? 2.5 : 0.2;
      } else if (p.action === 'recovery') {
        this.playerRig.armPivot.rotation.set(0.3, 0.4, 0);
        this.playerRig.bladeMat.emissiveIntensity = 0.12;
      }

      if (p.timer <= 0) {
        this.playerRig.body.rotation.x = 0;
        if (p.action === 'dodge') p.counterLeft = HERO_MOVES.counter.within;
        if (p.action === 'move' && (p.kind === 'skill' || p.kind === 'second')) {
          p.action = 'recovery';
          p.timer = spec.recovery;
        } else {
          p.action = 'idle';
        }
      }
    }

    p.y = THREE.MathUtils.lerp(p.y, surfY, 1 - Math.exp(-dt * 16));
    const jumping = p.air > 0;
    if (jumping && p.action !== 'held') {
      p.airV -= JUMP.fall * dt;
      p.air = Math.max(0, p.air + p.airV * dt);
    }
    this._constrainEntity(p);
    this._keepOffBoss(p, dt);
    const stride = mag * 6 * speedMult;
    this.waterMotion.update(this.audio, p, p.y + p.air, this.waterLevel, jumping ? p.airV : 0, stride, dt);
    if (jumping && !p.air && !this.waterMotion.wet) this.audio.jump(true, false);
    this.playerRig.root.position.set(p.x, p.y + p.air, p.z);
    this.playerRig.root.rotation.y = p.yaw;
    this.playerRig.cape.rotation.x = 0.18 + (mag > 0 ? 0.35 : 0.05) + Math.sin(this.elapsedFight * 5.2) * 0.06;

    // Drive shared 11-bone Kirito GLB skeleton!
    if (mag > 0.01 && p.action === 'idle' && !p.air) {
      const foot = Math.floor(p.walkPhase / Math.PI);
      p.walkPhase += dt * (11.5 * speedMult);
      if (Math.floor(p.walkPhase / Math.PI) !== foot && !this.waterMotion.step(this.audio, stride)) this.audio.playStep(false);
    }
    const targetSpd = (mag > 0.01 && p.action === 'idle') ? 0.85 * speedMult : (p.action === 'dodge' ? 1.0 : 0);
    this._pAnimSpeed = (this._pAnimSpeed || 0) + (targetSpd - (this._pAnimSpeed || 0)) * Math.min(1, dt * 12);
    if (this.playerAvatar?.update) {
      this.playerAvatar.update(dt, {
        speed: this._pAnimSpeed,
        walkPhase: p.walkPhase,
        time: this.elapsedFight,
        wade: inKneeWater ? 0.8 : 0,
        grounded: p.air <= 0 && !p.falling,
        target: this.lockOn && this.boss.state !== 'dead' && !this.boss.under ? this._lookAt.set(this.boss.x, this.boss.y + 7.2, this.boss.z) : null
      });
    } else if (this.playerGlbRig && this.playerGlbRig.updatePose) {
      let atkType = 'none', atkProg = 0;
      if (p.action === 'move') { atkType = p.kind === 'light' ? 'attack' : 'skill'; atkProg = p.moveK; }
      else if (p.action === 'parry') { atkType = 'parry'; atkProg = 1; }
      this.playerGlbRig.updatePose({
        speed: this._pAnimSpeed,
        walkPhase: p.walkPhase,
        time: this.elapsedFight,
        combatReady: true,
        attackType: atkType,
        attackProg: atkProg,
        wading: inKneeWater ? 0.8 : 0
      });
    }

    // Sample S33 blade trail strictly AFTER character/weapon bone pose update (zero 1-frame lag)
    this.attackFx?.samplePlayer(p, this.weaponKey, this.playerRig, dt, this.waterLevel, this.boss);
  }

  /** One frame of an attack: the step into it, each blow as it lands, and the roll into the next one. */
  _stepMove(dt, spec) {
    const p = this.player, m = p.move, b = this.boss, from = p.moveK;
    p.moveK = Math.min(1, from + dt / m.dur);
    const k = p.moveK, glow = this.attackFx?.suppressBladeGlow?.(p, this.weaponKey) ? 0 : (p.kind === 'light' ? 1.4 : 3.2);
    this.playerRig.armPivot.rotation.set(-0.7, (p.chain % 2 ? 1 : -1) * (1.6 - k * 3.2), 0.3);
    this.playerRig.bladeMat.emissive.setHex(spec.trailHex);
    this.playerRig.bladeMat.emissiveIntensity = glow;

    const end = Math.min(0.95, m.hits.at(-1)[0] + 0.06), pace = (t) => { const u = THREE.MathUtils.clamp((t - 0.08) / (end - 0.08), 0, 1); return u * u * (3 - 2 * u); };
    const flat = Math.hypot(b.x - p.x, b.z - p.z);
    if (m.through || flat > 3.0) {
      const d = m.step * (pace(k) - pace(from));
      p.x += Math.sin(p.yaw) * d;
      p.z += Math.cos(p.yaw) * d;
    }

    const part = clipAt(m, k)[4];
    if (part !== p.part) { p.part = part; if (!m.through) this._faceBoss(p); }

    const strong = p.kind !== 'light';
    for (const hit of hitsBetween(m, from, k)) {
      const hitIdx = m.hits.indexOf(hit);
      const last = hit === m.hits.at(-1); this.audio.followStroke(this.weaponKey, hitIdx, last, m);
      if (m.quake) {
        const x = p.x + Math.sin(p.yaw) * 1.5, z = p.z + Math.cos(p.yaw) * 1.5;
        const quakeScale = m.id === 'anchor_drop' ? ([0.72, 0.96, 1.48][hitIdx] || 1.0) : (last ? 1.25 : 0.85);
        this.attackFx?.onHammerQuake({
          x, y: p.y, z,
          waterLevel: this.waterLevel,
          onPlatform: p.onPlatform,
          scale: quakeScale,
          isFinal: last,
          colorHex: spec.trailHex
        });
        if (last) this.feel.emit('heavy');
      } else {
        this.attackFx?.onMoveHitAccent({
          player: p,
          weaponKey: this.weaponKey,
          kind: p.kind,
          isFinal: last,
          waterLevel: this.waterLevel
        });
      }
      if (!this.fight.reachable(p.x, p.z, spec.range + GROWN + (strong ? 3.2 : 2.6), spec.range * (strong ? 0.75 : 0.6))) continue;
      const base = p.kind === 'skill' || p.kind === 'second' ? spec.skillDmg : spec.lightDmg;
      this._damageBoss(base * hit[1] * (p.kind === 'charge' ? p.chargeMult : 1) * this._enhanced(), strong, last && (strong || m.heavy));
      if (this.state !== 'playing') return;
    }
    if (p.kind === 'light') p.chainLeft = 0.55;
    if (p.kind === 'light' && p.held && k >= m.next) this._startCharge();
  }

  _letGo() {
    const p = this.player, b = this.boss;
    p.action = 'idle';
    p.struggle = 0;
    p.invuln = Math.max(p.invuln, 0.9);
    p.vx = Math.sin(b.yaw) * 9;
    p.vz = Math.cos(b.yaw) * 9;
    this.playerAvatar?.stopMove?.();
  }

  _updateAlly(dt) {
    const a = this.ally;
    if (this.boss.state === 'dead') return;
    if (a.aggroTimer > 0) {
      a.aggroTimer -= dt;
      if (a.aggroTimer <= 0) this.boss.target = 'player';
    }
    if (a.attackCd > 0) a.attackCd -= dt;

    {
      const dx = this.boss.x - a.x;
      const dz = this.boss.z - a.z;
      const dist = Math.hypot(dx, dz) || 1;
      const desired = (a.aggroTimer > 0 ? 5.2 : 8.4) + GROWN + (this.boss.state === 'windup' ? 3 : 0); // steps back when he winds up
      const speed = a.aggroTimer > 0 ? 11.2 : 6.4;
      if (dist > desired + 0.5) {
        a.x += (dx / dist) * speed * dt;
        a.z += (dz / dist) * speed * dt;
      } else if (dist < desired - 0.6) {
        a.x -= (dx / dist) * 4.2 * dt;
        a.z -= (dz / dist) * 4.2 * dt;
      } else {
        a.x += (-dz / dist) * 3.4 * dt;
        a.z += (dx / dist) * 3.4 * dt;
      }
      a.y = this.stage.hall.walkAt(a.x, a.z);
    }

    const dx = this.boss.x - a.x;
    const dz = this.boss.z - a.z;
    const dist = Math.hypot(dx, dz);
    a.yaw = Math.atan2(dx, dz);
    this._constrainEntity(a, 0.5);
    this._keepOffBoss(a, dt);
    this.allyRig.root.position.set(a.x, a.y, a.z);
    this.allyRig.root.rotation.y = a.yaw;

    const strikeReach = 6.6 + GROWN;
    if (dist < strikeReach && a.attackCd <= 0 && !this.boss.untouchable && !this.boss.under && this.boss.y < 2) {
      a.attackCd = (a.aggroTimer > 0 || this.boss.state === 'claw_stuck') ? 1.05 : 2.1;
      a.swing = ((a.swing || 0) + 1) % 3;
      a.slashDur = a.slashTimer = a.swing === 2 ? 0.5 : 0.32;
      this.rig.hit(a.x, a.z, 0.6);
      if (this.player.action === 'held') this.player.struggle += 2;
      this.allyRig.armPivot.rotation.set(-0.9, 0.2, 0);
      this.attackFx?.triggerAllyThrust(a, this.boss, this.allyRig);
      this.attackFx?.onAllyHit(a, this.boss);
      const allyDmg = this.boss.state === 'claw_stuck' ? 92 : (a.aggroTimer > 0 ? 64 : 36);
      this.boss.hp = Math.max(1, this.boss.hp - allyDmg);
      const pt = this._projectToScreen(this.boss.x - 0.5, this.boss.y + 7, this.boss.z);
      if (pt.visible && this.hud.spawnDamage) this.hud.spawnDamage(pt.x, pt.y, allyDmg, 'ally');
      this._turnPhase();
    } else {
      this.allyRig.armPivot.rotation.x *= 0.88;
    }

    a.walkPhase += dt * (a.aggroTimer > 0 ? 13.0 : 9.5);
    if (a.slashTimer > 0) a.slashTimer = Math.max(0, a.slashTimer - dt);
    if (this.allyGlbRig && this.allyGlbRig.updatePose) {
      this.allyGlbRig.updatePose({
        speed: 0.78,
        walkPhase: a.walkPhase,
        time: this.elapsedFight,
        combatReady: true,
        attackType: a.slashTimer > 0 ? (a.swing === 2 ? 'skill' : 'attack') : 'none',
        attackProg: a.slashTimer > 0 ? (1 - a.slashTimer / (a.slashDur || 0.32)) : 0,
        wading: this.waterLevel >= 0.7 ? 0.75 : 0
      });
    }
  }

  /* =========================================================
   * WATER LEVEL, SLUICE TORRENTS & VFX UPDATE
   * ========================================================= */
  _updateEnvironmentAndVfx(dt, t) {
    this.fight ? this.fight.show(dt, t) : this.stage.update(dt, t);
    this.exit.update(dt, t, this.stage.hall.lift);
    if (this.healAura.material.opacity > 0) {
      this.healAura.position.set(this.player.x, this.player.y + 1.25, this.player.z);
      this.healAura.rotation.y += dt * 4.8;
      this.healAura.material.opacity = Math.max(0, this.healAura.material.opacity - dt * 1.15);
    }

    // Polygon Shatter shards
    for (let i = this.shatterShards.length - 1; i >= 0; i--) {
      const sh = this.shatterShards[i];
      sh.life -= dt;
      sh.mesh.position.x += sh.vx * dt;
      sh.mesh.position.y += sh.vy * dt;
      sh.mesh.position.z += sh.vz * dt;
      sh.mesh.rotation.x += dt * 4.5;
      sh.mesh.rotation.y += dt * 3.2;
      sh.mesh.material.opacity = Math.min(1, sh.life * 0.72);
      if (sh.life <= 0) {
        this.stage.fx.remove(sh.mesh);
        sh.mesh.material?.dispose();
        this.shatterShards.splice(i, 1);
      }
    }
    this.attackFx?.update(dt, this.camera, this.waterLevel);
  }

  _updateCamera(dt, t) {
    if (this.state === 'menu') {
      const a = t * 0.13;
      this.camera.position.set(Math.sin(a) * 19, 3.2, Math.cos(a) * 19 - 4);
      this.camera.lookAt(0, 4.4, -9);
      return;
    }

    const cine = this.stillPicture ? null : this.cine, fov = cine ? cine.fov : 55;
    this._fov = cine ? fov : 55 + ((this._fov ?? 55) - 55) * Math.exp(-dt * 5);
    if (cine) {
      cine.t += dt;
      const from = cine.from(cine.t), to = cine.to(cine.t);
      this.camera.position.set(...from);
      { // a planned shot still has to stand clear of the stone and above the water, wherever the fight has moved to
        const p = this.camera.position, d = Math.hypot(p.x, p.z), most = this.arenaRadius - 1;
        if (d > most) { p.x *= most / d; p.z *= most / d; }
        for (const c of this.stage.hall.columns) if (c.intact) { const dx = p.x - c.x, dz = p.z - c.z, e = Math.hypot(dx, dz) || 1; if (e < 3.4) { p.x = c.x + dx / e * 3.4; p.z = c.z + dz / e * 3.4; } }
        p.y = Math.max(p.y, this.waterLevel + 0.9, this.stage.hall.walkAt(p.x, p.z) + 0.8);
      }
      this.camera.lookAt(...to);
      this._showHeroThrough(false);
      this._shakeView(dt);
      return;
    }

    const py = this.playerRig.root.position.y;
    const bossAlive = this.boss.state !== 'dead';
    if (this._bossCamBody?.capsules?.[0]) {
      this._bossCamBody.capsules[0].a = [this.boss.x, this.boss.y + 1.6, this.boss.z];
      this._bossCamBody.capsules[0].b = [this.boss.x, this.boss.y + 10.4, this.boss.z];
    }

    let followPos = null;
    if (this.lockOn && bossAlive) {
      const yaw = Math.atan2(this.player.x - this.boss.x, this.player.z - this.boss.z);
      this.followCam.setOptions({
        distance: LOCK_DISTANCE,
        height: py + 2.1 - this.player.y
      });
      followPos = this.followCam.update({ x: this.player.x, y: this.player.y, z: this.player.z }, yaw, 0.24, dt).position;
    }

    const camState = this.bossCam.step({
      player: this.player,
      boss: this.boss,
      lockOn: this.lockOn,
      bossAlive,
      followPos,
      playerVisualY: py
    }, dt);

    this.camera.position.set(camState.position.x, camState.position.y, camState.position.z);
    this.camLook.set(camState.lookAt.x, camState.lookAt.y, camState.lookAt.z);
    const bossNear = Math.hypot(this.player.x - this.boss.x, this.player.z - this.boss.z) < 12 + GROWN;
    this._showHeroThrough(!this.lockOn && bossAlive && bossNear);

    this.camera.lookAt(this.camLook);
    this._shakeView(dt);
    sight.update(this.playerRig.root.position, dt, this.state === 'playing');
  }

  /** The shared shake keeps the lens at the width it first saw; a wider or closer shot is added on top. */
  _shakeView(dt) {
    this.feel.apply(this.camera, dt);
    this.camera.fov += this._fov - 55;
    this.camera.updateProjectionMatrix();
  }

  /** What is left of a dissolved shell in front of the hero shows him as a flat blue shape. */
  _showHeroThrough(on) {
    if (on && this.playerAvatar && !this._heroGhost) {
      const body = [];
      this.playerRig.root.traverse((m) => { if (m.isSkinnedMesh) body.push(m); });
      if (!body.length) return;
      this._heroGhostMat = new THREE.MeshBasicMaterial({ color: 0x3cc4ee, depthFunc: THREE.GreaterDepth, depthWrite: false, fog: false, toneMapped: false });
      this._heroGhost = body.map((m) => {
        const g = new THREE.SkinnedMesh(m.geometry, this._heroGhostMat);
        g.bind(m.skeleton, m.bindMatrix);
        g.frustumCulled = false;
        g.renderOrder = 1; // after the arena and the Boss, before the hero, so he never tints himself
        m.renderOrder = 2;
        m.add(g);
        return g;
      });
    }
    for (const g of this._heroGhost || []) g.visible = on;
    // The held weapon also comes after the shape, or the hero would shine blue through his own blade
    if (this._heroGhost && this._ghostWeapon !== this._heldWeapon) {
      this._ghostWeapon = this._heldWeapon;
      this._heldWeapon?.traverse((m) => { if (m.isMesh) m.renderOrder = 2; });
    }
  }

  _loop() {
    if (this._disposed) return;
    this._rafId = requestAnimationFrame(() => this._loop());
    if (document.hidden || this._contextLost) {
      this.clock.getDelta();
      return;
    }
    const delta = this.clock.getDelta();
    const rawDt = Math.min(delta, 0.05);
    const now = performance.now();
    this.fpsMeter?.tick(now);
    if (this.state === 'playing' && delta < 0.5) this.dynres.sample(now, delta * 1000);
    else this.dynres.reset(now);
    const t = this.clock.getElapsedTime();

    if (delta > 0 && delta < 0.5) {
      this._fpsFrames++;
      this._fpsAccum += delta;
      if (this._fpsAccum >= 1.2) {
        this.currentFps = Math.round(this._fpsFrames / this._fpsAccum);
        this._fpsFrames = 0;
        this._fpsAccum = 0;
        if (this.state === 'playing' && !this._qualityPinned && this.qualityMode === 'cinema') {
          if (this.currentFps < 26) {
            this._lowFpsStreak++;
            if (this._lowFpsStreak >= 3) {
              this._lowFpsStreak = 0;
              this.setQuality('balanced', true);
              this.hud.showCallout(this._say('⚡ 自動切換「平衡 60fps」提升戰鬥流暢度', '⚡ Auto-switched to Balanced 60fps for smoother combat'), '#7de8ff');
            }
          } else {
            this._lowFpsStreak = 0;
          }
        }
      }
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= rawDt;
      this.stage.render();
      return;
    }

    if (this.state === 'playing') {
      this.elapsedFight += rawDt; this.audio.spatial(this.player, this.boss, this.camera, this.pillars, this.hero);
      this._updatePlayer(rawDt);
      this._updateAlly(rawDt);
      this._updateBoss(rawDt);
      this.ailments?.step(rawDt);
    } else if (this.state === 'victory') this._updateAftermath(rawDt);
    this._updateEnvironmentAndVfx(rawDt, t);
    this._updateCamera(rawDt, t);

    if (this.hud.updateReticle) {
      if (this.state === 'playing' && this.lockOn && this.boss.state !== 'dead') {
        const rp = this._projectToScreen(this.boss.x, this.boss.y + 6.6, this.boss.z);
        this.hud.updateReticle(rp.x, rp.y, rp.visible && !this.cine, this.boss.state === 'stagger' || this.boss.state === 'claw_stuck');
      } else {
        this.hud.updateReticle(0, 0, false, false);
      }
    }

    this.hud.sync(this.player, this.boss, this.elapsedFight, {
      waterLevel: Math.max(0, this.waterLevel),
      climbCountdown: 0,
      intactPillars: this.pillars.filter((p) => p.intact).length,
      fps: this.currentFps,
      ailments: this.ailments?.chips()
    });
    { // a little light of his own, from the side of the eye, so that the hero reads against black water
      const c = this.camera.position, h = this.playerRig.root.position, d = Math.hypot(c.x - h.x, c.z - h.z) || 1;
      this.heroLight.position.set(h.x + (c.x - h.x) / d * 2.2, h.y + 3, h.z + (c.z - h.z) / d * 2.2);
    }
    if (this.crab) {
      const u = this.crab.uniforms;
      u.uHero.value.copy(this.playerRig.root.position).y += 1.1;
      u.uClear.value = this.state === 'playing' && !this.cine ? this.camera.position.distanceTo(u.uHero.value) : 0;
    }
    this.stage.render();
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    if (this._rafId) cancelAnimationFrame(this._rafId);
    if (this._onContextLost) this.canvas?.removeEventListener?.('webglcontextlost', this._onContextLost);
    if (this._onContextRestored) this.canvas?.removeEventListener?.('webglcontextrestored', this._onContextRestored);
    this.audio?.dispose?.();
    this.fpsMeter?.dispose();
    closeFiles();
    this.attackFx?.dispose();
    for (const g of this._heroGhost || []) g.removeFromParent();
    this._heroGhost = null;
    this._heroGhostMat?.dispose();
    this.playerAvatar?.dispose?.();
    this.shed?.dispose();
    this.crab?.dispose();
    this.exit?.dispose();
    this.stage?.dispose();
    this.followCam?.clearBlockers?.();
    this.renderer?.dispose?.();
    try { this.renderer?.forceContextLoss?.(); } catch {}
  }
}
