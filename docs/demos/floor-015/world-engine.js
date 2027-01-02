// ai_assisted: true · human_reviewed: false
/**
 * SAO 100 Floors — Floor 015 Full Playable 3D Open-World Engine
 * Combines Floor 001's PBR 3D RPG immersion + Floor 080's full-floor survival & orbit telemetry
 * with ALL Floor 015 lore: 12h dynamic tide (0m <-> 18m), 45/20/5m E2 bells, 68->132Hz steel gauge,
 * rideable high-altitude cableway, 5 NPCs, 5 quests (incl. @bruceko Lotti), 5 monster species,
 * 6 canonical items, tavern rumors, and seamless Boss Chamber portal -> ./boss.html.
 */
import { contact, swingSurface, footwork } from './impact-sounds.js';
import { detail } from './interaction-sounds.js';
import { surfaceAtFeet, WaterMotion } from './water-motion.js';
import { guardEye } from './disc/scene-cliffs.js';
import { liftFor } from './camera-lift.js';
import { prepareWorld, trackAsset } from './arrival.js';
import { Tread } from './disc/tread.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { createFloor15PostPipeline, BLOOM_LAYER } from './world-post.js';
import { buildFloor15Ecology } from './world-ecology.js';
import { createTownKit, createFlames } from './world-town.js';
import { CORE_SOLIDS } from './core-solids.js';
import { SPAWN, arrivalSpot } from './town-plan.js';
import { createFlora } from './world-flora.js';
import { skyMoved, weatherBlend, caveWeight, eveningWeight } from './fjord-light.js';
import { Skylight, skylight } from './world-skylight.js';
import { WalkerShadows } from './world-walkers.js';
import { installFloor15Grade, setGradeMood, updateGrade } from './world-grade.js';
import { loadSharedGlb } from './shared-rig-loader.js';
import { loadFloor15Kirito } from './hero-kirito-loader.js';
import { HEROES, heroId } from './hero-cast.js';
import { createFollowCamera } from '../../shared/camera/follow-camera.js';
import { sight } from './sight.js';
import { hostAlmanac, bindAlmanac, HOLIDAY_NAMES } from './almanac.js';
import { createInteractTargets } from '../../shared/interact/target.js';
import { AincradClock, validatePreset } from '../../shared/sky/sky-core.js';
import { AincradSky, loadSkyData, loadPreset } from '../../shared/sky/sky-render.js';
import { createNearWeather } from '../../shared/near-weather/near-weather.mjs';
import { createSkySource } from '../../shared/near-weather/sky-source.mjs';
import { devMode } from './progress.js';
import { createFrameGovernor } from './frame-governor.js';
import { createCombatFeel, createWarnings, createBurst } from './combat-kit.js';
import { createFloorTravel } from './world-travel.js';
import { footContact } from './foot-contact.js';
import { createBrineholdCrowd } from './world-crowd.js';
import { RIGGED_NPCS, loadRiggedNpc } from './npc-rigged.js';
import { personaForTownCrowd } from './npc-persona.js';
import { createSmithy, enhanceLevel, enhanceMult, yieldOf, FISHING_SPOT } from './world-crafts.js';
import { createFpsMeter } from '../../shared/fps-meter/fps-meter.js';
import {
  createLightSlots, createInstanceCuller, createSmallMeshCuller, applyObliqueClip, updateVisibleMatrices
} from './world-perf.js';
import {
  createFloor15Stats,
  createFloor15Exploration,
  createFloor15QuestLog,
  createFloor15LifeSkills,
  createFloor15Shops,
  createFloor15Stalls,
  createFloor15Puzzle
} from './floor-systems.js';
import { Floor015WorldAudio, pursuitActive } from './world-audio.js';
import {
  WEAPONS, ITEMS, MATERIALS, LANDMARKS, TIDE_PHASES, WEATHERS,
  MONSTER_DEFS, NPC_DEFS, loadPersistedState, persistState, payReward, onRewardRepeat,
  fieldRewards, settleWorldField, worldExpNeed
} from './world-data.js';
import {
  isEn, say, WEAPON_EN, MATERIAL_EN, WEATHER_EN, LIGHTING_EN, PHASE_EN, LANDMARK_EN, OUTER_PLACE_NAMES_EN, trFrozen, trShrineLabel
} from './i18n-en.js';
import {
  createFloor15Materials, createFloor15HeightTexture, getFloor15Height, analyticFloor15Height, solidAt, getFloor15WalkableHeight, getFloor15Surface,
  buildFloor15Terrain, buildWorldArchitecture, buildNpcRig, buildMonsterRig, makeFloatingLabel, loadFloor15Model, loadExternalModel,
  isOnWalkableRamp, stairHeightAt, WALKABLE_RAMPS, getFloor15ModelLoader, injectWorldWeathering, setOuterSurface
} from './world-assets.js';
import { buildFloor15Scene } from './world-scene.js';
import { NICHES, NICHE_FLOOR_Y, HOLLOW, nicheById, deckHeightAt, deckBlocksAt, GATE_STAIRS } from './world-gorge.js';
import { buildFloor15MapFill } from './world-fill.js';
import { DiscWorld, WALK_R } from './disc/index.js';
import { closeFiles, withFileUrl } from './disc/files.js';
import { PlaceTitles, placeAt } from './place-titles.js';
import { outside, deckAt, sealField, field } from './disc/field.js';
import { castCliff } from './disc/cliff.js';
import { SoftShadows, calmCasters } from './disc/soft-shadows.js';
import { WaterSplash } from './disc/splash.js';
import { buildCircularDiscVista, buildExpandedWorldDistricts } from './world-expansion.js';
import {
  SWORD_SKILLS, SWORD_SKILL_MAP, DEFAULT_EQUIPPED_SKILLS,
  createSwordSkillFx, createTrainingDummies
} from './world-combat-fx.js';
import { createWorldAttackFx } from './attack-fx.js';
import { createNpcRegistry, PRIO, NERYS_RADIUS } from './npc-walk.js';
import { createCoreNpcLife, CORE_WALK_ROLES } from './npc-core.js';
import { loadNpcModel } from './npc-loader.js';
import { npcUrl, LITE } from './phone-lite.js';
import { HERO_MOVES } from './hero-moves.js';
import { WEAPON_PROFILES, WORLD_SKILL_FX, WORLD_ARC_SECONDS, WORLD_LIGHT_ARCS, arcBlade } from './attack-fx-config.js';

const PBR_BASE = new URL('../floor-001/textures/pbr/', import.meta.url).href;

/**
 * v4.0 Zero-GC Attack Token Pool (Int16Array):
 * Guarantees at most `maxTokens` (2) nearby monsters wind up & attack simultaneously;
 * remaining aggro'd enemies circle/flank dynamically.
 */
class ZeroGcAttackTokenPool {
  constructor(maxTokens = 2) {
    this.holderSlots = new Int16Array(maxTokens).fill(-1);
  }
  requestToken(enemyIdx) {
    let freeSlot = -1;
    for (let i = 0; i < this.holderSlots.length; i++) {
      if (this.holderSlots[i] === enemyIdx) return true;
      if (this.holderSlots[i] === -1 && freeSlot === -1) freeSlot = i;
    }
    if (freeSlot !== -1) {
      this.holderSlots[freeSlot] = enemyIdx;
      return true;
    }
    return false;
  }
  releaseToken(enemyIdx) {
    for (let i = 0; i < this.holderSlots.length; i++) {
      if (this.holderSlots[i] === enemyIdx) this.holderSlots[i] = -1;
    }
  }
  countActive() {
    let n = 0;
    for (let i = 0; i < this.holderSlots.length; i++) {
      if (this.holderSlots[i] !== -1) n++;
    }
    return n;
  }
}

/**
 * v4.0 Zero-GC SoA TypedArray Particle Pool (1 InstancedMesh Draw Call):
 * Powers physical ground-bouncing parry/hit sparks AND SAO polygon shatter crystals.
 */
class ZeroGcVfxParticlePool {
  constructor(scene, capacity = 240) {
    this.capacity = capacity;
    this.active = new Uint8Array(capacity);
    this.kind = new Uint8Array(capacity); // 0 = spark (gravity + bounce), 1 = shatter crystal (float up + spin)
    this.px = new Float32Array(capacity);
    this.py = new Float32Array(capacity);
    this.pz = new Float32Array(capacity);
    this.vx = new Float32Array(capacity);
    this.vy = new Float32Array(capacity);
    this.vz = new Float32Array(capacity);
    this.life = new Float32Array(capacity);
    this.maxLife = new Float32Array(capacity);
    this.scale = new Float32Array(capacity);
    this.rot = new Float32Array(capacity);
    this.cursor = 0;
    this._dummy = new THREE.Object3D();
    this._col = new THREE.Color();

    const geo = new THREE.OctahedronGeometry(0.14, 0);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.layers.enable(BLOOM_LAYER);

    // Initialize all instances hidden off-scale
    this._dummy.scale.set(0, 0, 0);
    this._dummy.updateMatrix();
    this._col.setHex(0x7deaff);
    for (let i = 0; i < capacity; i++) {
      this.mesh.setMatrixAt(i, this._dummy.matrix);
      this.mesh.setColorAt(i, this._col);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    scene.add(this.mesh);
  }

  spawnSparks(x, y, z, count = 28, colorHex = 0xffd166, speedScale = 1.0) {
    this._col.setHex(colorHex);
    for (let n = 0; n < count; n++) {
      const i = this.cursor;
      this.cursor = (this.cursor + 1) % this.capacity;
      this.active[i] = 1;
      this.kind[i] = 0;
      this.px[i] = x + (Math.random() - 0.5) * 0.35;
      this.py[i] = y + (Math.random() - 0.5) * 0.35;
      this.pz[i] = z + (Math.random() - 0.5) * 0.35;
      const a = Math.random() * Math.PI * 2;
      const spd = (3.4 + Math.random() * 7.8) * speedScale;
      this.vx[i] = Math.cos(a) * spd;
      this.vy[i] = (2.8 + Math.random() * 5.8) * speedScale;
      this.vz[i] = Math.sin(a) * spd;
      this.life[i] = this.maxLife[i] = 0.34 + Math.random() * 0.36;
      this.scale[i] = 0.55 + Math.random() * 0.75;
      this.rot[i] = Math.random() * Math.PI * 2;
      this.mesh.setColorAt(i, this._col);
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  spawnShatter(x, y, z, count = 22) {
    for (let n = 0; n < count; n++) {
      const i = this.cursor;
      this.cursor = (this.cursor + 1) % this.capacity;
      this.active[i] = 1;
      this.kind[i] = 1;
      this.px[i] = x + (Math.random() - 0.5) * 0.85;
      this.py[i] = y + 0.4 + Math.random() * 1.1;
      this.pz[i] = z + (Math.random() - 0.5) * 0.85;
      this.vx[i] = (Math.random() - 0.5) * 5.8;
      this.vy[i] = 2.2 + Math.random() * 4.4;
      this.vz[i] = (Math.random() - 0.5) * 5.8;
      this.life[i] = this.maxLife[i] = 0.75 + Math.random() * 0.45;
      this.scale[i] = 1.15 + Math.random() * 1.05;
      this.rot[i] = Math.random() * Math.PI * 2;
      this._col.setHex(n % 3 === 0 ? 0xffffff : (n % 2 === 0 ? 0x7deaff : 0x38bdf8));
      this.mesh.setColorAt(i, this._col);
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  update(dt, groundFn) {
    let dirty = false;
    const d = this._dummy;
    for (let i = 0; i < this.capacity; i++) {
      if (!this.active[i]) continue;
      dirty = true;
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.active[i] = 0;
        d.scale.set(0, 0, 0);
        d.updateMatrix();
        this.mesh.setMatrixAt(i, d.matrix);
        continue;
      }
      const frac = this.life[i] / this.maxLife[i];
      if (this.kind[i] === 0) {
        // Physical spark: gravity + ground bounce + velocity streak stretch
        this.vy[i] -= 18.5 * dt;
        this.px[i] += this.vx[i] * dt;
        this.py[i] += this.vy[i] * dt;
        this.pz[i] += this.vz[i] * dt;
        const gy = groundFn(this.px[i], this.pz[i]) + 0.06;
        if (this.py[i] < gy) {
          this.py[i] = gy;
          this.vy[i] = Math.abs(this.vy[i]) * 0.42;
          this.vx[i] *= 0.72;
          this.vz[i] *= 0.72;
        }
        const s = this.scale[i] * frac;
        d.position.set(this.px[i], this.py[i], this.pz[i]);
        d.rotation.set(this.rot[i] + this.life[i] * 9, this.rot[i], 0);
        d.scale.set(s * 0.45, s * 2.1, s * 0.45);
      } else {
        // SAO polygon shatter crystal: buoyant drift + tumble
        this.vy[i] += 1.4 * dt;
        this.vx[i] *= Math.max(0.2, 1.0 - 1.8 * dt);
        this.vz[i] *= Math.max(0.2, 1.0 - 1.8 * dt);
        this.px[i] += this.vx[i] * dt;
        this.py[i] += this.vy[i] * dt;
        this.pz[i] += this.vz[i] * dt;
        this.rot[i] += dt * 7.5;
        const s = this.scale[i] * Math.min(1, frac * 1.4);
        d.position.set(this.px[i], this.py[i], this.pz[i]);
        d.rotation.set(this.rot[i], this.rot[i] * 1.3, this.rot[i] * 0.7);
        d.scale.set(s, s * 1.35, s * 0.55);
      }
      d.updateMatrix();
      this.mesh.setMatrixAt(i, d.matrix);
    }
    if (dirty) this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

/** Tower-clock hour of the clear-day mood: the sun stands in the south-east and lights the west cliff. */
const DODGE_TIME = HERO_MOVES.dodge.forward.dur; // seconds a roll lasts, and nothing hits meanwhile
const FINE = !LITE && (navigator.deviceMemory ?? 4) >= 8; // room for shadow maps of 4096
const FAR_SHADOW_R = 430; // half the width of the town-wide shadow, metres
const SKY_CLEAR = { crisp_fjord_sun: 1, brine_valley_fog: 0.5, squall_showers: 0.12, gale_overcast: 0.2 };
const NIGHT_HOUR = 21.5, CLEAR_DAY_HOUR = 13.5; // the sun stands to the south-west and strikes the clock gate the player faces on arrival

/** Named places of the central gorge (the outer ring keeps its own list) */
const CORE_PLACES = Object.values(LANDMARKS).filter((l) => !l.disc);

/** Only these blows leave a figure in the air; plain cuts and slams already show as the blade arc, sparks and dust. */
const hasSign = (glyph) => glyph === 'beam' || glyph === 'square' || glyph === 'star';

export class Floor015WorldEngine {
  constructor({ canvas, callbacks }) {
    this.canvas = canvas;
    this.cb = callbacks || {};
    this.state = loadPersistedState();
    this.audio = new Floor015WorldAudio();

    this.clock = new THREE.Clock();
    this.elapsed = 0;
    this.started = false;
    this.paused = false;
    this._wasPaused = false;
    this.menuDirty = false;

    // Tide & Weather Simulation (starts at 1.2h = Low Tide so players can immediately explore!)
    this.tideHours = 1.2;
    this.timeScale = 30; // 30x: 1 game hour = 2 real minutes (smoother surge pacing)
    this.weatherIdx = 0;
    this.weatherAuto = true;   // false once the player picks a weather by hand
    this.almanac = null;
    this.towerDay = null;      // { id, holidays, season } from the almanac
    this.lastBellFired = -1;
    this.waterY = 0.25;
    this.pillarHz = 68;
    this.tidePhase = TIDE_PHASES[0];

    // Camera Mode: 'third' (playable 3rd-person RPG) | 'first' (1st-person immersive walkthrough) | 'orbit' (full-floor overview)
    this.camMode = 'third';
    this.playCamMode = 'third';
    this.camYaw = -Math.PI * 0.50; // Face EAST across Brinehold plaza toward Cableway & Salt Fjord
    this.camPitch = 0.28;
    this.camDist = 9.5;
    this.dragging = false;
    this.lastPtr = { x: 0, y: 0 };

    // Player Kinematics & Combat
    this.keys = {};
    this.bridgeMoves = { forward: false, back: false, left: false, right: false };
    this.bridgeSprint = false;
    this.touchMove = { x: 0, z: 0 };
    this.statsSys = null;
    this.derivedStats = null;
    this._derivedStatsKey = '';
    this.staminaState = null;
    this.playerAvatar = null;
    this._bossFollowBodies = [];
    this.aincradClock = new AincradClock();
    this.aincradClock.setHours(CLEAR_DAY_HOUR);
    this.aincradSky = null;
    this._skyFill = new THREE.Color(0x8fb6ea);
    this._lateFill = new THREE.Color(0x95bce4);
    this._mixedFill = new THREE.Color();
    this._overcastFill = new THREE.Color(0xa9b8c4);
    this._clear = 1; // 1 = clear sky, 0 = closed cloud; follows the weather
    this._lowSun = new THREE.Color(1, 0.56, 0.25);
    this._breakSun = new THREE.Color(0xffe9cc);
    this._lateSun = new THREE.Color(0xffedda);
    this._mixedSun = new THREE.Color();
    this._shadowDir = new THREE.Vector3();
    this.skySource = null;
    this.nearWeather = null;
    this.smithy = createSmithy(this.state);
    this.exploration = createFloor15Exploration({ storage: devMode ? null : undefined });
    this.questLog = createFloor15QuestLog({
      flags: (name) => this.state.world_flags?.[name],
      memoryOnly: devMode
    });
    this.lifeSkills = createFloor15LifeSkills({
      hour: () => this.aincradClock.time.hours,
      onEffect: (ev) => this._applyLifeSkillEffect(ev)
    });
    if (this.state.lifeSkills) {
      try { this.lifeSkills.load(this.state.lifeSkills); } catch {}
    }
    this.cb.onRewardRepeat ??= () => this.cb.onToast?.(say('這份獎勵已經領過了，不會重複發放。', 'This reward was already claimed, so it is not paid again.'), 'info');
    onRewardRepeat(() => { this.cb.onRewardRepeat(); this._emitHud(); });
    const shopPersist = (s) => { persistState(s); return true; };
    this.shops = {
      ...createFloor15Shops({ state: this.state, persist: shopPersist }),
      ...createFloor15Stalls({ state: this.state, persist: shopPersist })
    };
    this.interactTargets = createInteractTargets({
      margin: 0.5,
      range: 4.5,
      blocked: () => !this.started || this.paused || !this.isPlayCam()
    });
    this._initSharedStats();
    this.followCam = createFollowCamera({
      distance: 9.5,
      height: 1.85,
      minDistance: 0.03, // Allow retraction under narrow overhangs.
      wallGap: 0.45,
      bodyMargin: 0.45,
      probeRadius: 0.22,
      easeOut: 6.0,
      follow: 14.0,
      fadeStart: 1.6,
      fadeEnd: 0.8,
      cast: (origin, dir, far) => this._castCameraRay(origin, dir, far)
    });
    this._camIdle = { px: 1e9, py: 1e9, pz: 1e9, yaw: 1e9, pitch: 1e9, dist: 1e9, h: 1e9, cut: false, discReady: false, lastArm: -1, at: -1e9 };
    this.playerPos = new THREE.Vector3(SPAWN.x, 32.10, SPAWN.z);
    this.playerVel = new THREE.Vector3();
    this.playerYaw = Math.PI * 0.5;
    this.playerRadius = 0.48;
    this._colScratch = { x: 0, z: 0, hit: false };
    this.colliders = [];
    this._colGrid = new Map();
    this._colGridCount = 0;
    this._colStamp = 0;
    this.landmarkLabels = [];
    this._mirrorSaveVis = [];
    this._oreDummy = new THREE.Object3D();
    this._oreSpecs = [];
    this._oreRockIm = null;
    this._oreGlintIm = null;
    this.weaponMeshes = {};
    this.onGround = true;
    this.waterMotion = new WaterMotion();
    this.onNiche = null; // { id, x, y, z } when standing atop a +20m Shelter Niche!
    this.ridingCage = null; // { cage, side, destSide, departed }
    this.waitingForCage = null; // { side, stationX, stationZ }
    this.stepTimer = 0;
    this.attackCd = 0;
    this.skillCd = 0;
    this.dodgeTimer = 0;
    this._dodgeDashTimer = 0;
    this._dodgeDashDir = new THREE.Vector3(0, 0, 1);
    this._contextLost = false;
    this._onContextLost = null;
    this._onContextRestored = null;
    this.attackAnim = 0;
    this.comboStep = 0;
    // SAO Sword Skill HUD & Multi-Hit Choreography State
    this.skillCooldowns = { dash: 0, main: 0, guard: 0, burst: 0 };
    this.burstEnergy = 40;
    this.guardTimer = 0;
    this.guardParryWindow = 0;
    this.comboHits = 0;
    this.comboTotalDmg = 0;
    this.comboResetTimer = 0;
    this.activeSkillTimeline = null;
    this._trailColorHex = 0x5ab8ff;
    this._tmpHilt = new THREE.Vector3();
    this._tmpTip = new THREE.Vector3();
    this._tmpGlyphPos = new THREE.Vector3();
    this._tmpGlyphDir = new THREE.Vector3();
    this._tmpQuat = new THREE.Quaternion();
    // v4.0 Four-Stage Combat State Machine + 120ms Input Buffer + Hitstop + Directional Shake + Switch!
    this.combatPhase = 'idle'; // 'idle' | 'startup' | 'active' | 'post_motion_delay' | 'recovery'
    this.combatPhaseTimer = 0;
    this.activeSkillSpec = null;
    this.bufferedInput = null; // { isSkill, expiresAt }
    this.hitstopTimer = 0;
    this.feel = createCombatFeel({ limits: { move: 0.16, roll: 0.02, decay: 1.6 } });
    this.lastFoeAt = -99;
    this.travel = createFloorTravel(this);
    this.fpsMeter = createFpsMeter({ getScale: () => (this.renderer ? this.renderer.getPixelRatio() / (window.devicePixelRatio || 1) : null) });
    this.burst = createBurst({ lang: () => (document.documentElement.lang === 'en' ? 'en' : 'zh') });
    this._hitMonstersThisSwing = new Set();
    this.switchCd = 0;
    this.switchBuffTimer = 0; // 2.5s 1.35x Switch! flank bonus
    this.counterBuffTimer = 0; // 3.0s 1.35x Perfect Dodge Counter bonus
    this.attackTokenPool = new ZeroGcAttackTokenPool(2);
    this._surfaceScratch = { zone: 'brinehold', zoneZh: '主城：索橋鎮・布萊恩港（+32m 安全圈）', safe: true, surface: 'basalt', surfaceZh: '防滑玄武岩板', friction: 0.76, effFriction: 0.76 };
    this.currentSurface = this._surfaceScratch;
    this.lastZoneId = 'brinehold';
    this.placeTitles = new PlaceTitles();
    this._rafId = 0;
    this._disposed = false;
    this._hasEnvIBL = false;
    this._envRT = null;

    // Performance, Quality & Zero-GC Scratch Pool
    // Default to 'balanced' (direct native AA + shadows + mirror reflection) for 100% WebGL2 driver reliability;
    // users can opt into 'cinema' (DepthTexture post-pipeline) anytime in Settings / Observatory.
    this.qualityMode = 'balanced';
    this._qualityPinned = false;
    this.currentFps = 60;
    this._fpsFrames = 0;
    this._fpsAccum = 0;
    this._lowFpsStreak = 0;
    this._lastPromptLabel = null;
    this._lastAudioTick = -1;
    this._tmpTarget = new THREE.Vector3();
    this._tmpCamDesired = new THREE.Vector3();
    this._tmpFwd = new THREE.Vector3();
    this._tmpToM = new THREE.Vector3();
    this._tmpMobFwd = new THREE.Vector3();
    this._tmpProj = new THREE.Vector3();
    this._moodFogColor = new THREE.Color(0x7ca2c0);
    this._fenFogColor = new THREE.Color(0x96b3ba);
    this._resLowCol = new THREE.Color(0x38bdf8);
    this._resMidCol = new THREE.Color(0xf59e0b);
    this._resHighCol = new THREE.Color(0xff3355);
    this._resCurCol = new THREE.Color(0x38bdf8);
    this._resonancePhase = 0;
    this._fenFactor = 0;
    this._surgeFactor = 0;
    this.terrainUniforms = null;
    this.ecology = null;
    this._rainWetness = 0;
    this._perfStats = {
      fps: 60,
      drawCalls: 0,
      mainDrawCalls: 0,
      triangles: 0,
      geometries: 0,
      textures: 0,
      programs: 0,
      dpr: 1,
      shadowMapSize: 1024,
      qualityMode: this.qualityMode,
      ecology: null
    };
    if (typeof window !== 'undefined') window.__floor015Stats = this._perfStats;
    this._sharedShardGeo = new THREE.TetrahedronGeometry(0.24, 0);
    this._sharedSlimeGeo = new THREE.CircleGeometry(3.5, 16);
    this._sharedSlimeMat = new THREE.MeshBasicMaterial({ color: 0x3b8b7c, transparent: true, opacity: 0.45 });

    this.npcs = [];
    this.npcRegistry = createNpcRegistry();
    this.talkingNpcId = null; // set by the talk box, so the one who speaks moves like it
    this.monsters = [];
    this.interactables = [];
    this._interactCandidates = [];
    this._interactPool = [];
    this._cableInteractables = null;
    this._lastOpenedChestCount = -1;
    this.slimePatches = [];
    this.vfxList = [];
    this.activeInteractable = null;
    this.reflectedDetails = [];
    this.disc = null; // outer Ø 8.6 km disc, streamed in after the first frame
    this._shadowDirty = true;
    this._lastShadowX = 1e9;
    this._lastShadowZ = 1e9;

    this._initRenderer();
    this.mats = createFloor15Materials();
    this.mats.ground.load(this.renderer); // decoded by workers while the world is built
    this._initScene();
    this._initPlayer();
    this._initWorld();
    this.skyReady = this._initSharedSkyAndWeather();
    this._initAlmanac();
    this._initVfxPools();
    this._initFrameCost();
    this._initEvents();
    this.setQuality(this.qualityMode, true);
    this._syncWorldFlagsVisuals();
    this._attachQaRig();
    this.entryReady = this._startWhenCompiled();
  }

  _initRenderer() {
    installFloor15Grade();
    setGradeMood('afternoon');
    try {
      this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
    } catch {
      this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false, powerPreference: 'default' });
    }
    // GLSL validation reads every program log back and stalls the page; keep it for ?dev only.
    this.renderer.debug.checkShaderErrors = devMode;
    this.renderer.toneMapping = THREE.AgXToneMapping ?? THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.9;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.info.autoReset = false;
    this.drs = createFrameGovernor(this.renderer, (w, h, ratio) => {
      this.postPipeline?.setSize(w, h, ratio);
      this.menuDirty = true;
    });
    this.drs.configure(1.0);
    this._onContextLost = (e) => {
      e.preventDefault();
      this._contextLost = true;
    };
    this._onContextRestored = () => {
      this._contextLost = false;
      this._shadowDirty = true;
      this.useCinemaPipeline = false;
      this.setQuality('balanced', true);
    };
    this.canvas.addEventListener('webglcontextlost', this._onContextLost, false);
    this.canvas.addEventListener('webglcontextrestored', this._onContextRestored, false);
  }

  /** Fixed light count, per-instance culling and visible-only matrix updates (see world-perf.js). */
  _initFrameCost() {
    updateVisibleMatrices(this.scene);
    this.updateFootContact = footContact(this);
    this.lightSlots = createLightSlots(this.scene, 0);
    this.lightSlots.update(0, this.playerPos, true);
    this.instanceCuller = createInstanceCuller(this.scene);
    this.smallMeshCuller = createSmallMeshCuller(this.scene);
    this._culledGeometries = -1;
    this._cullGen = 0;
    this._cullState = { cam: null, h: 0, gen: -1, x: 1e9, y: 1e9, z: 1e9, fx: 0, fy: 0, fz: 1, ux: 0, uy: 1, uz: 0 };
    // Runs inside every render() of the world: main view, sea reflection, post pipeline and QA rig.
    this.scene.onBeforeRender = (renderer, _scene, camera, target) => {
      const h = target ? target.height : renderer.domElement.height;
      const e = camera.matrixWorld.elements;
      const cx = e[12], cy = e[13], cz = e[14];
      const ux = e[4], uy = e[5], uz = e[6];
      const fx = e[8], fy = e[9], fz = e[10];
      const st = this._cullState;
      const dx = cx - st.x, dy = cy - st.y, dz = cz - st.z;
      const dotF = fx * st.fx + fy * st.fy + fz * st.fz;
      const dotU = ux * st.ux + uy * st.uy + uz * st.uz;
      if (st.cam === camera && st.h === h && st.gen === this._cullGen
        && (dx * dx + dy * dy + dz * dz) <= 0.0225 && dotF >= 0.9999875 && dotU >= 0.9999875) {
        return;
      }
      st.cam = camera; st.h = h; st.gen = this._cullGen;
      st.x = cx; st.y = cy; st.z = cz;
      st.fx = fx; st.fy = fy; st.fz = fz;
      st.ux = ux; st.uy = uy; st.uz = uz;
      this.instanceCuller.cull(camera, h);
      this.smallMeshCuller.cull(camera, h);
    };
  }

  // Keep the render loop and simulation idle behind the cover. A first
  // synchronous draw must succeed before the title controls are enabled.
  startPreview() {
    this._shown = true;
    this.clock.getDelta();
    this._animate();
  }

  _startWhenCompiled() {
    this.programsReady = this.warmupShaders().then(() => {
      if (this._disposed) return;
      this._running = true;
      this._updateCamera(0);
      this.townCrowd = createBrineholdCrowd(this);
      this.townCrowd.preload();
    });
    return prepareWorld(this, async progress => {
      if (this._disposed) return null;
      this.disc = new DiscWorld(this);
      const d = await this.disc.load(progress);
      if (d && !this._disposed) {
        sealField();
        setOuterSurface((x, z, y, w, out) => d.surface(x, z, y, w, out));
      }
      return d;
    });
  }

  _ensurePostPipeline() {
    if (!this.postPipeline && this.renderer && this.scene && this.camera) {
      this.postPipeline = createFloor15PostPipeline(this.renderer, this.scene, this.camera);
      this.postPipeline?.setMood(this.lightingMood || 'afternoon');
      this.postPipeline?.setSize(window.innerWidth, window.innerHeight, this.renderer.getPixelRatio());
    }
    return this.postPipeline;
  }

  async warmupShaders() {
    await Promise.race([this._envReady, new Promise((resolve) => setTimeout(resolve, 6000))]);
    if (this._disposed || this._contextLost) return;
    let built;
    do {
      built = !!this.useCinemaPipeline;
      await this.buildShaders(built);
    } while (built !== !!this.useCinemaPipeline && !this._disposed); // the saved quality setting may arrive meanwhile
  }

  setQuality(mode = 'cinema', silent = false) {
    if (!['cinema', 'balanced', 'fast'].includes(mode)) mode = 'cinema';
    this.qualityMode = mode;
    if (!silent) this._qualityPinned = true;
    const applyShadowConfig = (size, halfExtent, farSize) => {
      if (!this.sun) return;
      if (this.sun.shadow.mapSize.x !== size) {
        this.sun.shadow.mapSize.set(size, size);
        if (this.sun.shadow.map) {
          this.sun.shadow.map.dispose();
          this.sun.shadow.map = null;
        }
      }
      this.sun.shadow.camera.left = -halfExtent;
      this.sun.shadow.camera.right = halfExtent;
      this.sun.shadow.camera.top = halfExtent;
      this.sun.shadow.camera.bottom = -halfExtent;
      this.sun.shadow.camera.updateProjectionMatrix();
      this._shadowHalfExtent = halfExtent;
      if (this.farSun && farSize && this.farSun.shadow.mapSize.x !== farSize) {
        this.farSun.shadow.mapSize.set(farSize, farSize);
        if (this.farSun.shadow.map) {
          this.farSun.shadow.map.dispose();
          this.farSun.shadow.map = null;
        }
        if (this._farAt) this._farAt.x = 1e9;
      }
    };
    if (mode === 'cinema') {
      this.drs?.configure(1.25, 2_600_000);
      applyShadowConfig(FINE ? 4096 : 2048, 124, FINE ? 4096 : 2048);
      this.useMirrorReflection = false;
      this._ensurePostPipeline();
    } else if (mode === 'balanced') {
      // Windows display scaling (125 %, 150 %) makes one CSS pixel cover more than one screen pixel: draw them all, up to 1080p in total.
      this.drs?.configure(1.0, 2_100_000, 2);
      applyShadowConfig(LITE ? 1024 : 2048, 88, LITE ? 1024 : 2048);
      if (!LITE && !this._postTooSlow) this._ensurePostPipeline(); // bloom, light shafts and contact shade are part of the normal picture on a computer
      this.useMirrorReflection = false;
    } else {
      this.drs?.configure(0.85);
      this.useMirrorReflection = false;
    }
    // Shadow support is part of every compiled shader: switching it off in play rebuilt 50+ programs in one frame
    // (the page froze for 13-24 s once the outer disc is in). Fast mode keeps the shaders, fades the shadow out and skips the pass.
    this._shadowPass = mode !== 'fast';
    if (this.sun) this.sun.shadow.intensity = this._shadowPass ? 1 : 0;
    const film = mode === 'cinema' || (mode === 'balanced' && !LITE && !this._postTooSlow);
    this.postPipeline?.setSamples?.(mode === 'cinema' ? 4 : 2);
    this._setPipeline(film && !!this.postPipeline && !this.postPipeline.isBroken?.());
    if (this.waterUniforms?.uUseMirror) this.waterUniforms.uUseMirror.value = this.useMirrorReflection ? 1.0 : 0.0;
    this.disc?.setQuality(mode);
    this.worldAttackFx?.setQuality(mode);
    this._shadowDirty = true;
    this._cullGen = (this._cullGen || 0) + 1;
    this._refStamp = -1000;
    this.menuDirty = true;
    this.cb.onQualityChange?.(mode);
    if (!silent) {
      const labels = isEn() ? {
        cinema: '🎬 Cinema (4× MSAA Contact AO + Grading + Sea Reflections)',
        balanced: '⚡ Balanced (AgX Tone Mapping + Sea Reflections 60fps)',
        fast: '🪶 Fast / Battery (Best Smoothness on Mobile / Integrated GPU)'
      } : {
        cinema: '🎬 電影畫質（4× MSAA Contact AO + 柔光調色 + 即時海面倒影）',
        balanced: '⚡ 平衡高幀（AgX 色調映射 + 海面倒影 60fps）',
        fast: '🪶 極速省電（行動裝置／內顯最高流暢度）'
      };
      const later = !!this.useCinemaPipeline !== this.cinemaWanted
        ? say('，著色器在背景準備，十秒左右換上', ' — shaders compiling in background (~10s)')
        : '';
      this.cb.onToast?.(say(`⚙ 畫質模式已切換：${labels[mode]}${later}`, `⚙ Quality set to ${labels[mode]}${later}`), 'info');
    }
  }

  /**
   * The cinema pipeline draws the world into its own linear target, and three.js needs a separate build of every shader
   * for that. In play those builds run in the background and the picture changes over once they are ready; building
   * them inside a frame froze the page for 15-26 s.
   */
  _setPipeline(cinema) {
    const token = this._pipelineToken = (this._pipelineToken || 0) + 1;
    this.cinemaWanted = cinema;
    const apply = () => {
      this.useCinemaPipeline = cinema;
      const linOut = cinema ? 1.0 : 0.0;
      if (this.skyUniforms?.uLinearOut) this.skyUniforms.uLinearOut.value = linOut;
      if (this.waterUniforms?.uLinearOut) this.waterUniforms.uLinearOut.value = linOut;
      this._refStamp = -1000;
      this.menuDirty = true;
    };
    if (!this._running || cinema === !!this.useCinemaPipeline) { apply(); return; }
    this.buildShaders(cinema, null, { shownOnly: true }).then(() => {
      if (token !== this._pipelineToken || this._disposed) return;
      apply();
      this.buildShaders(cinema); // whatever is hidden right now, before it is first shown
    });
  }

  /**
   * Builds the shaders `root` (default: the whole floor) needs on one pipeline and resolves when the driver has finished.
   * In play the work is handed over a few milliseconds per frame, objects on show first. Behind the arrival screen the steps are longer.
   */
  async buildShaders(cinema, root = null, { slice = this._shown ? 6 : this._running ? 60 : 1e9, shownOnly = false } = {}) {
    const r = this.renderer, shown = [], hidden = [], nothing = () => {};
    const collect = (o, on) => {
      on = on && o.visible;
      if (o.material) (on ? shown : hidden).push(o);
      for (const c of o.children) collect(c, on);
    };
    for (const o of root ? [root] : [this.scene, this.disc && !this.disc.group.parent ? this.disc.group : null]) if (o) collect(o, true);
    const list = shownOnly ? shown : shown.concat(hidden), nextFrame = () => new Promise((resolve) => setTimeout(resolve, 16));
    for (let i = 0; i < list.length;) {
      if (this._disposed || this._contextLost) return;
      const prev = r.getRenderTarget(), until = performance.now() + slice;
      try {
        r.setRenderTarget(cinema && this.postPipeline ? this.postPipeline.target : null);
        // compile() only walks its first argument, so a plain list keeps lights inside `root` from being counted twice
        do {
          const part = list.slice(i, i += slice < 1e9 ? 1 : list.length);
          r.compile({ traverse: (f) => part.forEach(f), traverseVisible: nothing }, this.camera, this.scene);
        } while (i < list.length && performance.now() < until);
      } catch { /* a program that fails here is built on first use */ } finally { r.setRenderTarget(prev); }
      if (i < list.length) await nextFrame();
    }
    const left = new Set(r.info.programs), latest = performance.now() + 30000;
    while (left.size && performance.now() < latest && !this._disposed && !this._contextLost) {
      for (const q of left) if (!r.info.programs.includes(q) || q.isReady()) left.delete(q); // a released program never reports ready
      if (left.size) await nextFrame();
    }
  }

  /** Maps shared aincrad-ui quality preference ('auto' | 'detail' | 'smooth') */
  setQualityPreference(pref = 'auto', silent = true) {
    if (pref === 'detail') {
      this._qualityPinned = true;
      this.setQuality('cinema', silent);
    } else if (pref === 'smooth') {
      this._qualityPinned = true;
      this.setQuality('fast', silent);
    } else {
      this._qualityPinned = false;
      this._lowFpsStreak = 0;
      this.setQuality('balanced', silent);
      this._qualityPinned = false;
    }
  }

  _makeFjordCumulusStrip() {
    const canvas = document.createElement('canvas');
    canvas.width = 2048;
    canvas.height = 512;
    const c = canvas.getContext('2d');
    let seed = 3781;
    const R = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const pi = Math.PI;
    function puff(x, y, r, lift) {
      const clampedR = Math.min(r, Math.max(8, Math.min(y - 24, 446 - y)));
      if (clampedR < 10) return;
      const g = c.createRadialGradient(x - clampedR * 0.28, y - clampedR * 0.58, clampedR * 0.14, x, y, clampedR);
      g.addColorStop(0, lift ? '#fffef5' : '#dce9fb');
      g.addColorStop(0.46, lift ? '#fff6e8' : '#bdd4f2');
      g.addColorStop(0.86, lift ? '#aebfd9' : '#7f9fcb');
      g.addColorStop(1, 'rgba(182,211,245,0)');
      c.fillStyle = g;
      c.beginPath();
      c.arc(x, y, clampedR, 0, 2 * pi);
      c.fill();
    }
    for (let i = 0; i < 18; i++) {
      const x = ((i + 0.18 * R()) * 2048) / 18;
      const h = 44 + 108 * Math.pow(R(), 1.38);
      const y = 365 + R() * 34;
      const w = 52 + R() * 58;
      for (let k = 0; k < 28; k++) {
        const f = Math.pow(k / 32, 0.82);
        const px = x + w * (R() - 0.5) * (1.55 - 0.82 * f) + f * 14;
        const py = y - h * f;
        const r = (0.44 + R() * 0.48) * Math.min(w * 0.62, h * 0.52);
        for (const dx of [0, -2048, 2048]) {
          if (px + dx < -r * 2 || px + dx > 2048 + 2 * r) continue;
          puff(px + dx, py, r, f > 0.66);
          for (let j = 0; j < 5; j++) {
            const a = R() * 2 * pi;
            puff(px + dx + r * Math.cos(a) * 0.68, py + r * Math.sin(a) * 0.58, r * (0.14 + 0.24 * R()), Math.sin(a) < -0.1 || f > 0.56);
          }
        }
      }
    }
    // Guarantee clean transparent bottom & top edges so ClampToEdge never streaks vertically
    c.globalCompositeOperation = 'destination-in';
    const mask = c.createLinearGradient(0, 0, 0, 512);
    mask.addColorStop(0.0, 'rgba(255,255,255,0)');
    mask.addColorStop(0.10, 'rgba(255,255,255,1)');
    mask.addColorStop(0.84, 'rgba(255,255,255,1)');
    mask.addColorStop(0.95, 'rgba(255,255,255,0)');
    mask.addColorStop(1.0, 'rgba(255,255,255,0)');
    c.fillStyle = mask;
    c.fillRect(0, 0, 2048, 512);
    c.globalCompositeOperation = 'source-over';

    const strip = new THREE.CanvasTexture(canvas);
    strip.wrapS = THREE.RepeatWrapping;
    strip.wrapT = THREE.ClampToEdgeWrapping;
    return strip;
  }

  _makeFjordSeabedTexture() {
    let seed = 8115;
    const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const n = 1024;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = n;
    const c = canvas.getContext('2d');
    c.fillStyle = '#4c7e7c';
    c.fillRect(0, 0, n, n);
    const cols = ['#285e5f', '#9cb497', '#567562', '#7a967e'];
    for (let j = 0; j < 520; j++) {
      const x = R() * n;
      const y = R() * n;
      const col = cols[j % 4];
      for (let k = 0; k < 10; k++) {
        const s = 3 + R() * 11;
        const a = R() * Math.PI * 2;
        const d = R() * 30;
        const u = x + Math.cos(a) * d;
        const v = y + Math.sin(a) * d;
        const g = c.createRadialGradient(u - 0.24 * s, v + 0.28 * s, 0.05 * s, u, v, s);
        g.addColorStop(0, '#cfcda0');
        g.addColorStop(0.38, col);
        g.addColorStop(0.76, '#213f42');
        g.addColorStop(1, 'rgba(33,63,66,0)');
        c.fillStyle = g;
        c.beginPath();
        c.ellipse(u, v, s, s * (0.55 + R() * 0.45), R() * Math.PI, 0, Math.PI * 2);
        c.fill();
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 4;
    return tex;
  }

  _initScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xb4c2cc);
    this.scene.fog = new THREE.FogExp2(0x7f9fc2, 0.0068);
    this._moodFogColor.setHex(0x7f9fc2);

    this.camera = new THREE.PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.35, 12000);
    this.camera.position.set(-60, 58, 60); // the title view, see _updateCamera

    this.orbit = new OrbitControls(this.camera, this.canvas);
    this.orbit.enableDamping = true;
    this.orbit.enabled = false;
    this.camera.lookAt(38, 23, -56); // after OrbitControls, which turns the camera to its own target
    this.orbit.maxDistance = 950;
    this.orbit.minDistance = 16;
    this.orbit.target.set(0, 14, 0);

    this.lightingMood = 'afternoon';

    // Floor 015 dedicated 2K 5500K Salt-Fjord HDRI via relative path (PMREM environment + skybox background)
    let envSettled;
    this._envReady = new Promise((resolve) => { envSettled = resolve; });
    const f15HdriUrl = './assets/textures/floor15_fjord_sky.hdr';
    const applyEnvHdri = (hdr, intensity = 0.88, setAsBackground = true) => {
      try {
        const pmrem = new THREE.PMREMGenerator(this.renderer);
        const envRT = pmrem.fromEquirectangular(hdr);
        if (this._envRT) this._envRT.dispose();
        this._envRT = envRT;
        this.scene.environment = envRT.texture;
        this.scene.environmentIntensity = intensity;
        this._hasEnvIBL = true;
        if (setAsBackground && !this.aincradSky) {
          this.scene.background = envRT.texture;
          this.scene.backgroundIntensity = 0.90;
          this.scene.backgroundBlurriness = 0.014;
          if (this.skyMesh && this.lightingMood === 'afternoon') {
            this.skyMesh.visible = false;
          }
        }
        hdr.dispose();
        pmrem.dispose();
      } catch {
        hdr.mapping = THREE.EquirectangularReflectionMapping;
        this.scene.environment = hdr;
        this.scene.environmentIntensity = intensity * 0.9;
        this._hasEnvIBL = true;
        if (setAsBackground) {
          this.scene.background = hdr;
          if (this.skyMesh && this.lightingMood === 'afternoon') {
            this.skyMesh.visible = false;
          }
        }
      }
    };
    const rgbeLoader = new RGBELoader();
    withFileUrl(f15HdriUrl, (url) => rgbeLoader.loadAsync(url), { now: true }).then(
      // Use 2K Fjord HDRI strictly for rich PMREM IBL reflections while keeping our seamless horizon-matched sky dome!
      (hdr) => { applyEnvHdri(hdr, 0.62, false); envSettled(); },
      (err) => {
        if (err?.name === 'AbortError') { envSettled(); return; } // The player left the floor.
        rgbeLoader.load(`${PBR_BASE}aincrad_sky_1k.hdr`, (hdr) => { applyEnvHdri(hdr, 0.72, false); envSettled(); }, undefined, envSettled);
      }
    );

    // v4.1 Nordic Coastal Fjord Lighting (IMG_0154..IMG_0157):
    // Cool 5500K crisp Nordic daylight contrasting warm amber harbor lanterns & sluice braziers
    this.hemi = new THREE.HemisphereLight(0xa9bccb, 0x3b3a36, 1.02);
    this.scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight(0xeaf3ff, 2.95);
    this.sun.position.set(110, 96, 148);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.autoUpdate = false;
    this.sun.shadow.needsUpdate = true;
    this.sun.shadow.camera.near = 20;
    this.sun.shadow.camera.far = 420;
    const d = 124;
    this.sun.shadow.camera.left = -d;
    this.sun.shadow.camera.right = d;
    this.sun.shadow.camera.top = d;
    this.sun.shadow.camera.bottom = -d;
    // The bias is a share of the 400 m depth range: a large one lets the sun in behind doors and under sills.
    this.sun.shadow.normalBias = FINE ? 0.075 : 0.09;
    this.sun.shadow.bias = -0.00006;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);

    // Shadow of the whole town at a coarse grain (see FAR_SHADOW in world-grade.js). It gives no light of its own and is
    // drawn again only after a long walk or a change of the sun, never per frame.
    this.farSun = new THREE.DirectionalLight(0x000000, 0);
    this.farSun.castShadow = true;
    this.farSun.shadow.mapSize.set(LITE ? 1024 : 2048, LITE ? 1024 : 2048);
    this.farSun.shadow.autoUpdate = false;
    Object.assign(this.farSun.shadow.camera, { left: -FAR_SHADOW_R, right: FAR_SHADOW_R, top: FAR_SHADOW_R, bottom: -FAR_SHADOW_R, near: 20, far: 1400 });
    this.farSun.shadow.camera.userData.far = true;
    this.farSun.shadow.normalBias = 0.5;
    this.farSun.shadow.bias = -0.0009;
    this.scene.add(this.farSun, this.farSun.target);
    if (!LITE) this.skylight = new Skylight(this.renderer);

    // Shared sky uniforms (used by water, vista, mood lighting & fallback dome).
    // On WebGL2, AincradSky renders the sky directly, so skip painting the 2048×512 legacy cumulus canvas!
    this.skyUniforms = {
      uCumulus: { value: null },
      uNoise: { value: this.mats.noiseField },
      uTime: { value: 0 },
      uDusk: this.mats.duskUniform,
      uWarn: { value: 0.0 },
      uLinearOut: { value: 0.0 },
      uZenith: { value: new THREE.Color(0x3a546b) },
      uMidSky: { value: new THREE.Color(0x7490a6) },
      uHorizon: { value: new THREE.Color(0xb8c6d0) },
      uSunDir: { value: new THREE.Vector3(0.52, 0.42, 0.74).normalize() },
      uSunCol: { value: new THREE.Color(0xedf4ff) }
    };
    this.skyMesh = null;
    const hasWebGL2 = typeof WebGL2RenderingContext !== 'undefined'
      && this.renderer.getContext?.() instanceof WebGL2RenderingContext;
    if (!hasWebGL2) this._ensureLegacySkyMesh();

    // Post-pipeline is lazily allocated only when cinema mode is enabled (0 MB VRAM in default balanced/fast).
    this.postPipeline = null;

    // Planar mirror reflection is disabled by default (PMREM + heightfield sky fallback); keep a 1x1 dummy sampler.
    this.mirrorRT = null;
    this._mirrorDummyTex = new THREE.DataTexture(new Uint8Array([140, 168, 192, 255]), 1, 1, THREE.RGBAFormat);
    this._mirrorDummyTex.needsUpdate = true;
    this.mirrorCam = this.camera.clone();
    this.mirrorVP = new THREE.Matrix4();
    this.mirrorClip = new THREE.Plane(new THREE.Vector3(0, 1, 0), -this.waterY);
    this._priorCamMat = new THREE.Matrix4();
    this._refStamp = -1000;
    this._refWaterY = -999;
    this._refMood = '';
    this._refCamDir = new THREE.Vector3();
    this._refLookTarget = new THREE.Vector3();
    this.useMirrorReflection = false;

    // Floor-041 Five-in-One Circular Fjord Ocean Surface (R=336m disc + 512x512 heightmap!)
    this._heightMapTex = createFloor15HeightTexture(512);
    this.waterUniforms = {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      uTime: { value: 0 },
      uWaterLevel: { value: this.waterY },
      uSurge: { value: 0 },
      uDusk: this.mats.duskUniform,
      uLinearOut: { value: 0.0 },
      uUseMirror: { value: 0.0 },
      uMirrorEncoded: { value: 1.0 },
      uWindDir: { value: new THREE.Vector2(8.0, 1.2).normalize() },
      uHeightMap: { value: this._heightMapTex },
      uNoise: { value: this.mats.noiseField },
      uShelf: { value: this._makeFjordSeabedTexture() },
      uMirror: { value: this._mirrorDummyTex },
      uMirrorVP: { value: this.mirrorVP },
      uDeepCol: { value: new THREE.Color('#0C3552') },
      uShallowCol: { value: new THREE.Color('#1F6370') },
      uFoamCol: { value: new THREE.Color('#CFDDE2') },
      uZenithCol: this.skyUniforms.uZenith,
      uHorizonCol: this.skyUniforms.uHorizon,
      uSunDir: this.skyUniforms.uSunDir,
      uSunCol: this.skyUniforms.uSunCol
    };
    const waterGeo = new THREE.PlaneGeometry(2, 2, 96, 96);
    waterGeo.rotateX(-Math.PI / 2);
    const wpAttr = waterGeo.attributes.position;
    for (let i = 0; i < wpAttr.count; i++) {
      const sx = wpAttr.getX(i);
      const sz = wpAttr.getZ(i);
      const dx = sx * Math.sqrt(Math.max(0, 1 - 0.5 * sz * sz));
      const dz = sz * Math.sqrt(Math.max(0, 1 - 0.5 * sx * sx));
      wpAttr.setXYZ(i, dx * 336, 0, dz * 336);
    }
    waterGeo.computeVertexNormals();
    waterGeo.computeBoundingSphere();
    const waterMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      fog: true,
      uniforms: this.waterUniforms,
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform float uSurge;
        uniform vec2 uWindDir;
        varying vec3 vWorldPos;
        varying float vCrest;
        #include <fog_pars_vertex>

        void main() {
          vec3 p = position;
          float t = uTime * (1.0 + uSurge * 0.55);
          float d1 = dot(p.xz, uWindDir);
          float d2 = dot(p.xz, vec2(-0.34, 0.94));
          float w1 = sin(d1 * 0.14 + t * 1.35) * 0.13;
          float w2 = sin(d2 * 0.19 - t * 1.75) * 0.09;
          float bore = sin(p.z * 0.16 + uTime * 3.8) * 0.22 * uSurge;
          float h = (w1 + w2) * (1.0 + uSurge * 1.2) + bore;
          p.y += h;
          vCrest = h;

          vec4 wp = modelMatrix * vec4(p, 1.0);
          vWorldPos = wp.xyz;
          vec4 mvPosition = viewMatrix * wp;
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime, uWaterLevel, uSurge, uDusk, uLinearOut, uUseMirror, uMirrorEncoded;
        uniform vec2 uWindDir;
        uniform sampler2D uHeightMap, uNoise, uShelf, uMirror;
        uniform mat4 uMirrorVP;
        uniform vec3 uDeepCol, uShallowCol, uFoamCol, uZenithCol, uHorizonCol, uSunDir, uSunCol;

        varying vec3 vWorldPos;
        varying float vCrest;
        #include <fog_pars_fragment>

        void main() {
          vec2 a = vWorldPos.xz;
          float d = length(cameraPosition - vWorldPos);
          vec3 V = (cameraPosition - vWorldPos) / max(d, 0.001);
          float t = uTime;

          // Exact per-pixel fjord depth from baked 512x512 Ø 680m heightfield
          vec2 hUv = clamp((a + 340.0) / 680.0, 0.002, 0.998);
          vec3 fjord = texture2D(uHeightMap, hUv).rgb;
          float openSea = max(fjord.b, smoothstep(0.9, 1.7, uWaterLevel));
          float terrainY = fjord.r;
          float waterDepth = max(0.0, uWaterLevel - terrainY);

          // 1. Dual-octave scrolling swell & capillary wave displacement (Floor 041 pattern)
          vec2 uv = a * vec2(0.011, 0.028);
          vec2 q = texture2D(uNoise, uv + vec2(t * 0.016, t * 0.010)).rg
                 + texture2D(uNoise, -uv * 1.74 + vec2(-0.011 * t, 0.021 * t)).gb - 1.0;
          float ripple = sin(a.y * 4.5 + q.x * 4.2 + a.x * 1.25 + t * 1.25)
                       + sin(a.y * 3.2 - a.x * 1.05 + t * 0.85 + q.y * 3.8);
          vec3 detailWave = texture2D(uNoise, a * vec2(0.068, 0.19) + vec2(0.022 * t, -0.013 * t) + q * 0.052).rgb - 0.5;
          float distFade = 1.0 - smoothstep(22.0, 120.0, d);

          // 2. Refracted 1024px Fjord Seabed Parallax + Deep/Shallow Beer-Lambert Optical Gradient
          vec2 bedUv = (a * 0.012 + q * 0.014 - V.xz * 0.015);
          vec3 bed = texture2D(uShelf, bedUv).rgb;
          float depthExt = smoothstep(0.05, 1.3, waterDepth + q.y * 0.55 + bed.g * 0.30);
          // Slate-green shallows over a dark channel
          vec3 ocean = mix(vec3(0.235, 0.500, 0.430), vec3(0.006, 0.070, 0.112), 1.0 - exp(-waterDepth * vec3(0.62, 0.20, 0.17)));
          // Silt clouds and weed beds under the surface, tens of metres wide
          float cloudB = texture2D(uNoise, a * 0.0062 + 0.31).r * 0.65 + texture2D(uNoise, a * 0.019 + 0.7).g * 0.35;
          ocean *= mix(vec3(0.62, 0.74, 0.80), vec3(1.30, 1.22, 1.08), smoothstep(0.32, 0.68, cloudB));
          ocean += vec3(0.045, 0.072, 0.074) * (q.x + q.y) + vec3(0.018, 0.027, 0.029) * ripple * 0.35 * (0.35 + 0.65 * distFade);

          float clear = (1.0 - smoothstep(0.25, 2.6, waterDepth)) * min(1.0, abs(V.y) * 1.45 + 0.22);
          ocean = mix(ocean, vec3(0.07, 0.15, 0.14) + sqrt(max(bed, vec3(0.0))) * vec3(0.38, 0.40, 0.33), clear * 0.68);

          // 3. 3x3 Matrix 3-Iteration 3D Dynamic Caustics across shallow tidal flats (early-out in deep/distant water)
          if (waterDepth < 2.6 && d < 120.0 && clear > 0.005) {
            vec2 refr = a * 0.48 + q * 0.36;
            vec3 w = vec3(refr, t * 0.21);
            mat3 roll = mat3(-2.0, -1.0, 2.0, 3.0, -2.0, 1.0, 1.0, 2.0, 2.0);
            float caustic = 1.0;
            for (int k = 0; k < 3; k++) {
              w = roll * w * (k == 0 ? 0.71 : 1.13);
              caustic = min(caustic, length(0.5 - fract(w)));
            }
            ocean += vec3(0.20, 0.25, 0.21) * pow(max(0.0, 1.0 - caustic), 4.6) * clear * (0.25 + 0.75 * distFade) * (1.0 - 0.55 * uDusk);
          }

          // 4. Real-Time Planar Reflection (mirrorRT) + Fine Capillary Breakup + Fresnel Blend
          vec3 mir;
          // The cliffs and quays of the fjord stand in the height map: walk the mirrored ray through it.
          vec3 bounceDir = reflect(-V, normalize(vec3((detailWave.r - 0.5) * 0.22 + q.x * 0.10, 1.0, (detailWave.g - 0.5) * 0.22 + q.y * 0.10))); bounceDir.y = abs(bounceDir.y);
          if (uUseMirror > 0.5) {
            vec4 ref = uMirrorVP * vec4(vWorldPos.x, uWaterLevel, vWorldPos.z, 1.0);
            vec2 mUv = ref.xy / max(ref.w, 0.001) * 0.5 + 0.5;
            vec3 mirA = texture2D(uMirror, clamp(mUv + vec2(q.x * 0.022, 0.048 * q.y + 0.004 * ripple), 0.002, 0.998)).rgb;
            vec2 shift = vec2(0.009, 0.036) * detailWave.rg * (0.45 + distFade);
            vec3 mirB = texture2D(uMirror, clamp(mUv + shift + vec2(0.010 * q.x, 0.022 * q.y), 0.002, 0.998)).rgb;
            vec3 mirGamma = vec3(uMirrorEncoded > 0.5 ? 1.0 : 0.455);
            mir = mix(pow(max(mirA, vec3(0.001)), mirGamma), pow(max(mirB, vec3(0.001)), mirGamma), 0.52);
          } else {
            mir = mix(uHorizonCol, uZenithCol, smoothstep(0.0, 0.6, bounceDir.y));
            float walk = 4.0;
            for (int i = 0; i < 7; i++) {
              vec3 at = vWorldPos + bounceDir * walk; vec2 huv = (at.xz + 340.0) / 680.0; if (max(abs(huv.x - 0.5), abs(huv.y - 0.5)) > 0.495) break;
              float top = texture2D(uHeightMap, huv).r;
              if (top > at.y) {
                float bed = texture2D(uNoise, vec2((at.x + at.z) * 0.004, at.y * 0.045)).r, face = 0.62 + 0.38 * smoothstep(0.0, 24.0, at.y);
                vec3 rock = mix(vec3(0.40, 0.35, 0.29), vec3(0.72, 0.64, 0.51), smoothstep(0.3, 0.7, bed)) * face; mir = mix(mir, rock, 0.8 * smoothstep(0.0, 30.0, top - at.y) * (1.0 - smoothstep(90.0, 240.0, walk))); break;
              }
              walk *= 1.68;
            }
          }

          // Fresnel on the rippled surface: clear when looking down, a mirror of the sky towards the horizon
          vec3 facet = normalize(vec3((detailWave.r - 0.5) * 0.62 + q.x * 0.26, 1.0, (detailWave.g - 0.5) * 0.62 + q.y * 0.26));
          // Cat's paws: gusts roughen the sheet in long patches, the rest lies smooth and mirrors the sky.
          float gust = smoothstep(0.42, 0.62, texture2D(uNoise, a * vec2(0.0085, 0.0034) + uWindDir * t * 0.004).b * 0.7 + texture2D(uNoise, a * vec2(0.031, 0.012) - uWindDir * t * 0.006).r * 0.3);
          float fres = mix(0.16, 0.03, gust) + 0.97 * pow(1.0 - clamp(abs(dot(V, facet)), 0.0, 1.0), mix(2.6, 4.0, gust));
          vec3 col = mix(ocean * vec3(0.62, 0.80, 0.86), mir * vec3(0.90, 0.97, 1.0), clamp(0.05 + fres * 0.95, 0.0, 1.0));

          // 5. Tide-Aware Shoreline Breaker Foam, Surge Whitecaps & Distance-Attenuated Sun Glitter
          float foamN = texture2D(uNoise, a * 0.095 + uWindDir * t * 0.045).g;
          float breaker = 0.42 + 0.18 * sin(a.x * 0.9 + a.y * 0.7 + t * 1.15 + q.y * 2.8) + q.x * 0.32;
          float shoreSeam = 1.0 - smoothstep(0.02, 0.13, abs(waterDepth - breaker));
          float shoreBand = 1.0 - smoothstep(0.04, 1.75 + uSurge * 1.6, waterDepth);
          float surgeCaps = smoothstep(0.18, 0.52, vCrest + (foamN - 0.5) * 0.35) * (0.14 + uSurge * 0.72);
          float foam = clamp(max((shoreSeam * 0.42 + smoothstep(0.30, 0.70, foamN + q.x * 0.25) * 0.58) * shoreBand * openSea, surgeCaps * openSea), 0.0, 0.94);
          // White water: surge breaking on cliffs, sea stacks and masonry, plus thin streaks along the current
          float lace = texture2D(uNoise, a * 0.21 + q * 0.10 - uWindDir * t * 0.03).r;
          float surf = fjord.g * (0.80 + 0.20 * sin(t * 1.1 + a.x * 0.31 + a.y * 0.23));
          float wash = smoothstep(0.98 - surf * 0.62, 1.22 - surf * 0.44, foamN + lace * 0.62) * smoothstep(0.02, 0.35, surf) * openSea;
          float lane = texture2D(uNoise, a * vec2(0.041, 0.013) + vec2(q.x * 0.05, t * 0.006)).b;
          float streaks = smoothstep(0.60, 0.72, lane) * smoothstep(0.52, 0.70, lace) * smoothstep(0.35, 1.1, waterDepth) * 0.20;
          foam = clamp(max(foam, max(wash * 0.92, streaks)), 0.0, 0.94);
          // Foam is a net of bubbles: it tears open as it thins, instead of lying on the water like a ribbon.
          float net = texture2D(uNoise, a * 0.47 + q * 0.16 + uWindDir * t * 0.02).r * 0.6 + texture2D(uNoise, a * 1.13 - q * 0.1).g * 0.4;
          foam *= smoothstep(0.62 - foam * 0.42, 0.80 - foam * 0.36, net + 0.12);
          // Every wave has a side turned to the sun and one turned away.
          vec3 sunN = normalize(uSunDir); col *= 1.0 + clamp((dot(facet, sunN) - sunN.y) * 2.1, -0.34, 0.60) * (0.45 + 0.55 * gust);
          col = mix(col, uFoamCol, foam * 0.92);
          vec3 half_ = normalize(V + normalize(uSunDir)); float glint = max(dot(facet, half_), 0.0);
          col += vec3(1.0, 0.93, 0.80) * (pow(glint, 700.0) * 14.0 + pow(glint, 90.0) * 0.80 * (0.5 + gust)) * (1.0 - foam) * (1.0 - 0.6 * uDusk);

          // Sun Star Glitter & Capillary Sparkle
          float star = smoothstep(1.52, 1.96, ripple + q.y * 1.2) * smoothstep(0.02, 0.24, q.x + 0.16);
          float glitter = smoothstep(0.15, 0.28, detailWave.g + detailWave.b * 0.48 + 0.026 * ripple);
          col += star * vec3(1.0, 0.97, 0.86) * exp(-d * 0.024) * 0.16 * (1.0 - 0.45 * uDusk);
          col += vec3(0.86, 0.95, 0.96) * glitter * (0.040 + 0.10 * distFade) * (1.0 - 0.50 * uDusk);

          // Rich twilight indigo-sapphire water + distance-attenuated golden sunset reflection path
          float sunTrack = pow(max(dot(normalize(-V.xz + vec2(1e-4)), normalize(uSunDir.xz + vec2(1e-4))), 0.0), 5.0);
          vec3 nightWater = mix(ocean * vec3(0.24, 0.36, 0.58), mir * vec3(0.72, 0.65, 0.85), 0.44 + fres * 0.38);
          nightWater += vec3(1.0, 0.56, 0.22) * smoothstep(0.55, 1.35, ripple + q.y * 1.4) * (0.14 + 0.62 * sunTrack) * (0.18 + 0.82 * distFade);
          nightWater += vec3(1.0, 0.72, 0.38) * glitter * (0.18 + 0.42 * sunTrack) * distFade;
          nightWater = mix(nightWater, uFoamCol * vec3(0.76, 0.72, 0.86), foam * 0.82);
          col = mix(col, nightWater, clamp(uDusk, 0.0, 1.0));

          // Soft dry-shore alpha feathering (eliminates rectangular heightmap texel edges on salt flats!)
          float edgeStart = mix(0.24, 0.02, openSea);
          float edgeAlpha = smoothstep(edgeStart, edgeStart + 0.34, waterDepth);
          float alpha = clamp(mix(0.42, 0.985, depthExt) + foam * 0.16, 0.0, 0.985) * edgeAlpha;

          vec3 outCol = max(vec3(0.0), col);
          // Display encoding comes before fog: three.js passes the fog colour already encoded on this path.
          gl_FragColor = vec4(uLinearOut < 0.5 ? outCol : pow(outCol, vec3(2.2)), alpha);
          #include <fog_fragment>
        }
      `
    });
    this.waterMesh = new THREE.Mesh(waterGeo, waterMat);
    this.waterMesh.position.y = this.waterY;
    this.waterMesh.renderOrder = 2;
    this.scene.add(this.waterMesh);

    // Tidal Bore White Foam Wall (sweeps through fjord during rising_surge!)
    this.boreMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(1.5, 2.2, 86, 12),
      new THREE.MeshStandardMaterial({ color: 0xe6f7ff, emissive: 0x38bdf8, emissiveIntensity: 0.35, transparent: true, opacity: 0.72, roughness: 0.3 })
    );
    this.boreMesh.rotation.z = Math.PI / 2;
    this.boreMesh.visible = false;
    this.scene.add(this.boreMesh);

    // Rain / Squall Particle Streaks
    const rainCount = 420;
    const rainPos = new Float32Array(rainCount * 6);
    this._rainPts = [];
    for (let i = 0; i < rainCount; i++) {
      this._rainPts.push({ x: (Math.random() - 0.5) * 90, y: Math.random() * 40, z: (Math.random() - 0.5) * 90 });
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
    this.rainLines = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0xcbe8ff, transparent: true, opacity: 0.45 }));
    this.rainLines.visible = false;
    this.scene.add(this.rainLines);
  }

  _initPlayer() {
    this.playerGroup = new THREE.Group();
    this.playerGroup.position.copy(this.playerPos);
    this.scene.add(this.playerGroup);

    // Fallback sleek swordsman silhouette while shared Floor 001 GLB loads asynchronously
    const fallback = new THREE.Group();
    const coat = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 1.35, 10), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.48 }));
    coat.position.y = 0.82; coat.castShadow = true;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 10), new THREE.MeshStandardMaterial({ color: 0xf1d5c2, roughness: 0.6 }));
    head.position.y = 1.66;
    fallback.add(coat, head);
    this.playerGroup.add(fallback);
    this.playerFallback = fallback;
    this.playerRig = null;

    // Load official Shared Avatar v2 (46-bone kirito-anims.glb + automatic 11-bone fallback)
    this.walkPhase = 0;
    this._weaponKit = {}; // the floor's own weapons, whoever carries them
    this._heroLoad = 0;
    const mountWeaponOnRig = (rig, id, group, rx = Math.PI * 0.46, px = 0, py = -0.02, pz = 0.06) => {
      if (rig.holdWeapon) {
        this._weaponKit[id] = group;
        this._holdWeapon(id);
        return;
      }
      const sock = rig.rightHandSocket || rig.rightHandBone;
      if (!sock) return;
      group.rotation.set(rx, 0, 0);
      group.position.set(px, py, pz);
      sock.add(group);
      group.visible = this.state.weaponId === id;
      this.weaponMeshes[id] = group;
      this.menuDirty = true;
    };
    const buildHammerMesh = () => {
      const hammerG = new THREE.Group();
      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(0.026, 0.032, 1.05, 8),
        new THREE.MeshStandardMaterial({ color: 0x4b3828, roughness: 0.72 })
      );
      shaft.position.y = 0.36;
      const head = new THREE.Mesh(
        new THREE.BoxGeometry(0.30, 0.19, 0.21),
        new THREE.MeshStandardMaterial({ color: 0x67778a, roughness: 0.34, metalness: 0.84 })
      );
      head.position.y = 0.86;
      const capL = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.12, 0.06, 8),
        new THREE.MeshStandardMaterial({ color: 0xc2944f, roughness: 0.30, metalness: 0.86 })
      );
      capL.rotation.z = Math.PI / 2;
      capL.position.set(-0.16, 0.86, 0);
      const capR = capL.clone();
      capR.position.x = 0.16;
      hammerG.add(shaft, head, capL, capR);
      return hammerG;
    };
    this.heroReady = loadFloor15Kirito({
      form: 'combat',
      targetHeight: 1.78,
      weaponPreset: 'elucidator',
      character: this.state.character
    })
      .then((avatar) => {
        if (!avatar || !avatar.group) return;
        fallback.visible = false;
        this.playerAvatar = avatar;
        this.playerRig = avatar;
        this.playerGroup.add(avatar.group);
        this._syncPlayerAvatarVisibility();
        this.menuDirty = true;
        if (avatar.character && avatar.character !== this.state.character) this._heroMissing();
        this._holdWeapon('sword');
        // Hide built-in preset mesh only when Floor 015 mounts its own weapons
        if (avatar.sockets?.rightHandSocket) {
          for (const ch of avatar.sockets.rightHandSocket.children) ch.visible = false;
        }
        mountWeaponOnRig(avatar, 'hammer', buildHammerMesh(), Math.PI * 0.46, 0, -0.02, 0.05);
        const sword = loadSharedGlb('weapon_straight_sword.glb', { targetHeight: 1.24, role: 'weapon_sword' }).then((w) => {
          if (w?.group) mountWeaponOnRig(avatar, 'sword', w.group, Math.PI * 0.46, 0, -0.02, 0.06);
        }).catch(() => {});
        const rapier = loadSharedGlb('weapon_rapier.glb', { targetHeight: 1.26, role: 'weapon_rapier' }).then((w) => {
          if (w?.group) mountWeaponOnRig(avatar, 'rapier', w.group, Math.PI * 0.48, 0, -0.02, 0.07);
        }).catch(() => {});
        // Use Floor 015's own Hunyuan3D Meshopt PBR Tide-Cleaver Falchion!
        const cleaver = loadFloor15Model('tide_cleaver.glb', { targetHeight: 1.25, sinkY: 0, envMapIntensity: 1.38 }).then((w) => {
          if (w?.group) {
            mountWeaponOnRig(avatar, 'falchion', w.group, Math.PI * 0.44, 0, -0.04, 0.05);
          } else {
            return loadSharedGlb('weapon_nodachi.glb', { targetHeight: 1.32, role: 'weapon_nodachi', tintHex: 0x7dd3fc, tintStrength: 0.28 }).then((fb) => {
              if (fb?.group) mountWeaponOnRig(avatar, 'falchion', fb.group, Math.PI * 0.46, 0, -0.02, 0.06);
            }).catch(() => {});
          }
        }).catch(() => {});
        return Promise.all([sword, rapier, cleaver]);
      })
      .catch(() => {
        // Fallback to legacy 11-bone rig if Shared Avatar v2 fails to load
        return loadSharedGlb('player_swordsman.glb', { targetHeight: 1.78, role: 'player' })
          .then((rig) => {
            if (!rig || !rig.group) return;
            fallback.visible = false;
            this.playerRig = rig;
            this.playerGroup.add(rig.group);
            this._syncPlayerAvatarVisibility();
            this.menuDirty = true;
            mountWeaponOnRig(rig, 'hammer', buildHammerMesh(), Math.PI * 0.46, 0, -0.02, 0.05);
          })
          .catch(() => {});
      });
  }

  /** Puts one weapon of the kit into the hero's fist. A hero with a sword of their own carries that one instead of the floor's. */
  _holdWeapon(id) {
    const hero = this.playerAvatar, own = id === 'sword' ? hero?.ownWeapon : null, mesh = own?.mesh || this._weaponKit[id];
    if (!mesh || !hero?.holdWeapon) return;
    if (own) this._weaponKit.sword?.removeFromParent();
    this.weaponMeshes[id] = mesh;
    if (own && this.state.weaponId !== id) { own.sheathe(); mesh.visible = true; }
    else {
      hero.holdWeapon(mesh, own ? own.grip : id === 'hammer' ? 0 : 0.13);
      mesh.visible = this.state.weaponId === id;
    }
    this.menuDirty = true;
  }

  _heroMissing() {
    this.state.character = 'kirito';
    this.cb.onToast?.(say('⚠ 角色模型載入失敗，先由桐人上場。', '⚠ That hero could not be loaded, so Kirito takes the field.'), 'warn');
  }

  /** Changes the playable hero on the spot; the one on screen stays until the next one is ready. Resolves to true when done. */
  async chooseHero(id) {
    const want = heroId(id), turn = ++this._heroLoad;
    if (this.heroLoading === want || (!this.heroLoading && this.playerAvatar?.character === want)) return false;
    this.heroLoading = want;
    const next = await loadFloor15Kirito({ form: this.playerAvatar?.getState?.().form || 'combat', targetHeight: 1.78, weaponPreset: 'elucidator', character: want }).catch(() => null);
    if (turn !== this._heroLoad || this._disposed) { next?.dispose?.(); return false; }
    this.heroLoading = null;
    if (!next?.group || next.character !== want) {
      next?.dispose?.();
      this.cb.onToast?.(say('⚠ 角色模型載入失敗，請檢查網路後再試一次。', '⚠ That hero could not be loaded. Check the connection and try again.'), 'warn');
      return false;
    }
    const old = this.playerAvatar;
    for (const mesh of Object.values(this._weaponKit)) mesh.removeFromParent();
    if (old?.group) { old.group.removeFromParent(); old.dispose?.(); }
    this.playerAvatar = this.playerRig = next;
    this.playerGroup.add(next.group);
    this.state.character = want;
    if (next.ownWeapon && this.started) this.equipWeapon('sword', { quiet: true });
    for (const k of new Set([...Object.keys(this._weaponKit), ...(next.ownWeapon ? ['sword'] : [])])) this._holdWeapon(k);
    this._syncPlayerAvatarVisibility();
    if (this.started) persistState(this.state);
    return true;
  }

  /**
   * Initializes Zero-GC SoA particle pool, SAO Safe-Zone Purple Hex Barrier, and Switch! Phantom Afterimages.
   */
  _initVfxPools() {
    this.vfxPool = new ZeroGcVfxParticlePool(this.scene, 240);

    // SAO Safe Zone Purple Hexagonal Anti-Crime Barrier Dome (Shader ripple on attack near safe-zone NPC!)
    this.hexBarrierUniforms = {
      uTime: { value: 0 },
      uPulse: { value: 0 }
    };
    const hexMat = new THREE.ShaderMaterial({
      uniforms: this.hexBarrierUniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        varying vec3 vPos;
        varying vec3 vNorm;
        void main() {
          vPos = position;
          vNorm = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uPulse;
        varying vec3 vPos;
        varying vec3 vNorm;
        float hexEdge(vec2 p) {
          p *= 4.8;
          vec2 r = vec2(1.0, 1.73205);
          vec2 h = r * 0.5;
          vec2 a = mod(p, r) - h;
          vec2 b = mod(p - h, r) - h;
          vec2 g = dot(a, a) < dot(b, b) ? a : b;
          float d = max(abs(g.x), dot(abs(g), normalize(r)));
          return smoothstep(0.41, 0.49, d);
        }
        void main() {
          if (uPulse <= 0.005) discard;
          vec2 uv = vec2(atan(vPos.x, vPos.z), vPos.y * 0.9);
          float hex = hexEdge(uv);
          float ripple = 0.55 + 0.45 * sin(length(vPos.xy) * 5.0 - uTime * 14.0);
          float fres = pow(1.0 - abs(vNorm.z), 1.8);
          vec3 col = mix(vec3(0.56, 0.22, 0.98), vec3(0.92, 0.68, 1.0), hex);
          float alpha = (hex * 0.72 + fres * 0.35 + 0.12) * ripple * uPulse;
          gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.92));
        }
      `
    });
    this.hexBarrierMesh = new THREE.Mesh(new THREE.SphereGeometry(1.85, 24, 16), hexMat);
    this.hexBarrierMesh.visible = false;
    this.hexBarrierMesh.layers.enable(BLOOM_LAYER);
    this.scene.add(this.hexBarrierMesh);
    this._hexBarrierTimer = 0;

    // Switch! Ally Phantom Afterimage Pool (3 translucent cyan swordsman silhouettes streaking through target!)
    this._switchPhantoms = [];
    const phantomGeo = new THREE.CylinderGeometry(0.24, 0.34, 1.65, 8);
    for (let i = 0; i < 3; i++) {
      const pMat = new THREE.MeshBasicMaterial({
        color: i === 0 ? 0xa5f3fc : 0x38bdf8,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const pm = new THREE.Mesh(phantomGeo, pMat);
      pm.visible = false;
      pm.layers.enable(BLOOM_LAYER);
      this.scene.add(pm);
      this._switchPhantoms.push({ mesh: pm, life: 0, maxLife: 0.48 });
    }
    this.warnings = createWarnings({ scene: this.scene, count: 2 }); // as many as attack tokens
  }

  _initWorld() {
    this.terrainMesh = buildFloor15Terrain(this.mats);
    this.terrainMesh.matrixAutoUpdate = false; this.terrainMesh.renderOrder = 1; // after houses and paving: most of it lies under them
    this.terrainMesh.updateMatrix();
    this.terrainUniforms = this.terrainMesh.userData.terrainUniforms || null;
    this.scene.add(this.terrainMesh);
    const assetReady = () => { this._shadowDirty = true; this.menuDirty = true; };
    this.town = createTownKit(this.scene, this.mats, {
      prepare: (obj) => (this._running ? this.buildShaders(!!(this.cinemaWanted ?? this.useCinemaPipeline), obj) : Promise.resolve()),
      onUpdate: assetReady
    });
    this.flames = createFlames(this.scene, this.mats.noiseField, BLOOM_LAYER);
    this.softShadows = new SoftShadows(this.scene);
    this.waterSplash = new WaterSplash(this.scene);
    this.animRefs = buildWorldArchitecture(this.scene, this.mats, assetReady, { town: this.town, flames: this.flames });
    this.colliders = this.animRefs.colliders || [];
    // Continuous gorge cliffs, sea gate, ferry towers, decks and cables from scene_layout.json
    this.gorgeScene = buildFloor15Scene({
      scene: this.scene,
      terrain: this.terrainMesh,
      mats: this.mats,
      loader: getFloor15ModelLoader(),
      ramps: WALKABLE_RAMPS,
      heightAt: getFloor15Height, planAt: analyticFloor15Height,
      terrainUniforms: this.terrainUniforms,
      bloomLayer: BLOOM_LAYER,
      decorateTrim: (m) => injectWorldWeathering(m, this.mats.noiseField, this.mats.duskUniform, this.mats.waterLevelUniform,
        { grainStrength: 0.18, saltStrength: 0.9, duskPools: false, harmonyStrength: 0.08, microNormalStrength: 0.12, key: 'gorge-trim' }),
      addCircleCollider: (x, z, r, minY, maxY) => this.colliders.push({ type: 'circle', x, z, r, minY, maxY }),
      addBoxCollider: (x, z, hx, hz, ry, minY, maxY) => this.colliders.push({ type: 'box', x, z, hx, hz, rotY: ry, minY, maxY }),
      addHalo: this.animRefs.addHalo,
      prepare: (obj) => (this._running ? this.buildShaders(!!(this.cinemaWanted ?? this.useCinemaPipeline), obj) : Promise.resolve()),
      onUpdate: () => { this._shadowDirty = true; this.menuDirty = true; }
    });
    this.animRefs.cages = [this.gorgeScene.cage];
    this.flora = createFlora(this.scene, this.mats.ground);
    this.ecology = buildFloor15Ecology(this.scene, this.mats, {
      flora: this.flora,
      addCircleCollider: (x, z, r, minY, maxY) => this.colliders.push({ type: 'circle', x, z, r, minY, maxY })
    });
    // True Circular Disc Aincrad Skirt + Ø 8.6 km Outer Vista Ring
    this.vista = buildCircularDiscVista(this.scene, this.mats, this.skyUniforms);
    // Multi-kit Shared Library + 8 Bespoke Blender PBR Models + Creature Library Bud-Hares
    this.expansion = buildExpandedWorldDistricts(this.scene, this.mats, {
      addCircleCollider: (x, z, r, minY, maxY) => this.colliders.push({ type: 'circle', x, z, r, minY, maxY }),
      addBoxCollider: (x, z, hx, hz, ry, minY, maxY) => this.colliders.push({ type: 'box', x, z, hx, hz, rotY: ry, minY, maxY }),
      town: this.town,
      flora: this.flora,
      flames: this.flames,
      onAsyncUpdate: () => { this._shadowDirty = true; this.menuDirty = true; }
    });
    this.expansion?.syncChests?.(this.state.openedChests);
    // SAO Sword Skill Blade Trail, SDF Impact Glyphs, Pooled Attack Particles & 3 Golden Training Dummies
    this.combatFx = createSwordSkillFx(this.scene);
    this.worldAttackFx = createWorldAttackFx({
      THREE,
      scene: this.scene,
      camera: this.camera,
      quality: this.qualityMode
    });
    this.worldAttackFx.warmup(this.renderer, this.camera, this.combatFx);
    this._lightTrailActive = false;
    this._lastBladeTipY = null;
    this.trainingDummies = createTrainingDummies(this.scene, this.mats, getFloor15WalkableHeight);
    if (this.trainingDummies?.dummies) {
      this.trainingDummies.dummies.forEach((d) => {
        this.colliders.push({ type: 'circle', x: d.x, z: d.z, r: 0.62, minY: d.y - 1, maxY: d.y + 4 });
      });
    }
    this.reflectedDetails = [
      ...(this.animRefs.reflectedDetails || []),
      ...(this.ecology.reflectedDetails || []),
      ...(this.expansion?.detailLayer ? [this.expansion.detailLayer] : [])
    ];
    this._perfStats.ecology = this.ecology.stats;

    // 1. SPAWN ALL 13 FLOOR 015 NPCs (11 on the 7 shared NPC GLBs, 2 on rigged models of our own, 3-tier Zero-GC Distance LOD!)
    const SHARED_NPC_BASE = '../../shared/models/npcs/';
    const NPC_GLB_MAP = {
      heinz:  { url: `${SHARED_NPC_BASE}npc_intel_ranger.glb`,            height: 1.74 },
      marta:  { url: `${SHARED_NPC_BASE}npc_female_blacksmith_classic.glb`, height: 1.66 },
      tobias: { url: `${SHARED_NPC_BASE}npc_potion_crystal_merchant.glb`, height: 1.74 },
      klaus:  { url: '../floor-001/models/npc_blacksmith.glb',            height: 1.80 },
      lotti:  { url: '../floor-001/models/npc_argo.glb',                  height: 1.60 },
      felix:  { url: `${SHARED_NPC_BASE}npc_potion_crystal_merchant.glb`, height: 1.72 },
      mina:   { url: `${SHARED_NPC_BASE}npc_female_blacksmith_lisbeth.glb`, height: 1.64 },
      ingrid: { url: `${SHARED_NPC_BASE}npc_female_blacksmith_classic.glb`, height: 1.68 },
      baron:  { url: `${SHARED_NPC_BASE}npc_kob_shield_guard.glb`,        height: 1.82 },
      otto:   { url: `${SHARED_NPC_BASE}npc_intel_ranger.glb`,            height: 1.72 },
      ren:    { url: `${SHARED_NPC_BASE}npc_assault_light_knight.glb`,    height: 1.78 }
    };
    NPC_DEFS.forEach(def => {
      const mesh = buildNpcRig(def);
      const y = getFloor15WalkableHeight(def.x, def.z);
      mesh.position.set(def.x, y, def.z);
      mesh.rotation.y = def.rotY;
      this.scene.add(mesh);
      const npcEntry = { def: { ...def }, mesh, y, rig: null, glbVisual: null, radius: 0.68, _radius: def.id === 'nerys' ? NERYS_RADIUS : 0.35 };
      this.npcs.push(npcEntry);
      this.npcRegistry.upsert(`core:${def.id}`, { group: 'core', x: def.x, y, z: def.z, yaw: def.rotY || 0, r: npcEntry._radius, priority: PRIO.STATIONARY, stationary: true, active: true });
      this.interactables.push({
        id: `npc_${def.id}`,
        type: 'npc',
        npcId: def.id,
        x: def.x, y, z: def.z,
        radius: 4.5,
        label: `[E] 與 ${def.name} 交談`,
        labelEn: `[E] Talk to ${def.en || def.name}`
      });

      if (RIGGED_NPCS[def.id]) {
        loadRiggedNpc(def.id).then((rig) => {
          if (this._disposed) return rig.dispose();
          npcEntry.rig = rig;
          npcEntry.glbVisual = rig.group;
          rig.group.visible = false; // the distance check below shows it
          mesh.add(rig.group);
          this.menuDirty = true;
        }).catch((err) => console.warn(`[Floor015] ${def.id} keeps the plain figure:`, err));
      }
      const glbSpec = NPC_GLB_MAP[def.id];
      if (glbSpec && !CORE_WALK_ROLES[def.id]) {
        loadExternalModel(glbSpec.url, {
          targetHeight: glbSpec.height,
          sinkY: 0.02,
          envMapIntensity: 0.96,
          roughnessScale: 1.05,
          castShadow: false,
          receiveShadow: true
        }).then((res) => {
          if (!res?.group) return;
          npcEntry.glbVisual = res.group;
          // Start hidden unless within 52m LOD radius (LOD updated every frame)
          const dSq = (def.x - this.playerPos.x) ** 2 + (def.z - this.playerPos.z) ** 2;
          const near = dSq < 52 * 52;
          res.group.visible = near;
          if (mesh.userData.procBody) mesh.userData.procBody.visible = !near;
          mesh.add(res.group);
          this.menuDirty = true;
        }).catch(() => {});
      }
    });

    // Ambient Gate Sentries using shared npc_town_gate_guard.glb (with 3-tier LOD!)
    [
      { id: 'guard_w', name: '布萊恩港守衛', x: -138, z: -4.2, rotY: -Math.PI * 0.5 },
      { id: 'guard_e', name: '索爾特崖守衛', x: 116, z: 2.2, rotY: Math.PI * 0.5 }
    ].forEach((gd) => {
      const proxy = buildNpcRig({ id: gd.id, name: gd.name, role: '城門衛兵', coatHex: 0x3b4858, trimHex: 0xd97706, hairHex: 0x222222, questIds: [] });
      const gy = getFloor15WalkableHeight(gd.x, gd.z);
      proxy.position.set(gd.x, gy, gd.z);
      proxy.rotation.y = gd.rotY;
      if (proxy.userData.questMarker) proxy.userData.questMarker.visible = false;
      this.scene.add(proxy);
      const entry = { def: { ...gd, questIds: [] }, mesh: proxy, y: gy, rig: null, glbVisual: null, radius: 0.65, _radius: 0.35 };
      this.npcs.push(entry);
      if (!CORE_WALK_ROLES[gd.id]) loadExternalModel(`${SHARED_NPC_BASE}npc_town_gate_guard.glb`, {
        targetHeight: 1.82, sinkY: 0.02, envMapIntensity: 0.95, castShadow: false
      }).then((res) => {
        if (!res?.group) return;
        entry.glbVisual = res.group;
        res.group.visible = false;
        proxy.add(res.group);
      }).catch(() => {});
    });

    // 2. SPAWN INTERACTABLE WORLD OBJECTS (Cableway, Inn Rumors, Pipes, Ore, Niches, Quench-Vault, Sluice Winches, Boss Portal!)
    // Main Triple Cableway West & East Stations
    this.interactables.push(
      { id: 'cable_w', type: 'cableway', side: 'west', x: -48.5, y: 32.1, z: 0, radius: 5.5, label: '[E] 搭乘主懸索吊籠前往東岸索爾特崖', labelEn: '[E] Board Cable-Cage to Saltledge (East)' },
      { id: 'cable_e', type: 'cableway', side: 'east', x: 48.5, y: 28.1, z: 0, radius: 5.5, label: '[E] 搭乘主懸索吊籠返回西岸布萊恩港', labelEn: '[E] Board Cable-Cage to Brinehold (West)' }
    );
    // Tidemark Inn Rumor Board & Rest
    this.interactables.push({
      id: 'tidemark_inn', type: 'inn', x: -94, y: 32, z: 24, radius: 5.0,
      label: '[E] 進入「潮痕亭」酒館（閱讀 3 則異聞 ＆ 休息回復）',
      labelEn: '[E] Enter Tidemark Inn (Read 3 Rumors & Rest)'
    });
    // 3 Bronze Resonance Pipe Sockets (Heinz's Quest)
    [
      { idx: 0, x: -12, z: 6,    name: '一號點（白殼鹽灘中段）', en: 'Site 1 (Mid White Crustflat)' },
      { idx: 1, x: -6,  z: 68,   name: '二號點（鋼柱潮穴入口）', en: 'Site 2 (Rivet-Pillar Hollow Entry)' },
      { idx: 2, x: -3.5, z: -131, name: '三號點（沉潮海閘塔北口前）', en: 'Site 3 (Sunken Sluice North Gate)' }
    ].forEach(p => {
      const y = getFloor15Height(p.x, p.z);
      const beacon = new THREE.Mesh(
        new THREE.CylinderGeometry(0.45, 0.45, 0.15, 16),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.75 })
      );
      beacon.position.set(p.x, y + 0.1, p.z);
      this.scene.add(beacon);
      this.interactables.push({
        id: `pipe_${p.idx}`, type: 'pipe', idx: p.idx, x: p.x, y, z: p.z, radius: 4.5,
        label: `[E] 打入青銅共鳴水位管 · ${p.name}`,
        labelEn: `[E] Drive Bronze Resonance Pipe · ${p.en}`
      });
    });

    // 3 Harvestable Weathered Steel Ore Veins (batched into 2 InstancedMeshes -> saves 7 DC!)
    const oreClusterGeo = new THREE.DodecahedronGeometry(0.62, 0);
    const oreRockMat = new THREE.MeshStandardMaterial({
      color: 0x5a4a3c,
      roughness: 0.58,
      metalness: 0.55,
      emissive: 0x2a1c10,
      emissiveIntensity: 0.3
    });
    const oreCoords = [[-8, 84], [-20, 87], [-5, 97]];
    this._oreRockIm = new THREE.InstancedMesh(oreClusterGeo, oreRockMat, oreCoords.length * 2);
    this._oreGlintIm = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.24, 0), this.mats.oreGlow, oreCoords.length);
    this._oreGlintIm.layers.enable(BLOOM_LAYER);
    this._oreSpecs = [];
    oreCoords.forEach(([ox, oz], idx) => {
      const oy = getFloor15Height(ox, oz);
      const ry = idx * 1.3;
      this._oreSpecs.push({ x: ox, y: oy, z: oz, ry, scale: 1.0 });
      this._syncOreVeinScale(idx, 1.0);
      this.colliders.push({ type: 'circle', x: ox, z: oz, r: 0.78, minY: oy - 1, maxY: oy + 2.5 });
      this.interactables.push({
        id: `ore_${idx}`, type: 'ore', oreIdx: idx, cooldown: 0, x: ox, y: oy, z: oz, radius: 3.6,
        label: '[E] 採集「風蝕精鋼原礦」',
        labelEn: '[E] Mine Weathered Steel Vein'
      });
    });
    this.interactables.push({ ...FISHING_SPOT, labelEn: '[E] Fish along the shore' });
    this._oreRockIm.computeBoundingSphere();
    this._oreGlintIm.computeBoundingSphere();
    this.scene.add(this._oreRockIm, this._oreGlintIm);

    // 4 Elevated +20m Shelter Niche Ladders (Base climb UP & Top climb DOWN + Lotti Quest interactables!)
    NICHES.map((n) => ({ ...n, x: n.x + n.dir * 4.4, topX: n.x })).forEach(n => {
      const baseY = getFloor15Height(n.x, n.z);
      this.interactables.push(
        { id: `ladder_up_${n.id}`, type: 'ladder_up', niche: n, x: n.x, y: baseY, z: n.z, radius: 4.8, label: `[E] 攀爬鐵梯登上 ${n.name}` },
        { id: `ladder_dn_${n.id}`, type: 'ladder_dn', niche: n, x: n.topX, y: 20.5, z: n.z, radius: 4.5, label: `[E] 沿鐵梯下回白殼鹽灘 / 檢視石龕`, labelEn: '[E] Climb Down to White Crustflat' }
      );
    });

    // Stairs inside the sea gate: tower stair to the causeway, rock stair to the west pasture
    for (const st of GATE_STAIRS) {
      for (const [from, to] of [[st.top, st.foot], [st.foot, st.top]]) {
        this.interactables.push({
          id: `${st.id}_${from === st.top ? 'down' : 'up'}`, type: 'stair_door', to,
          x: from.x, y: from.y ?? getFloor15Height(from.x, from.z), z: from.z, radius: 2.8, label: from.label
        });
      }
    }

    // Hidden Submerged Quench-Vault Interactables (Klaus's Hidden Quest — F014 -> F033!)
    this.interactables.push(
      { id: 'vault_decoy', type: 'vault_decoy', x: -39, y: 0.25, z: 56, radius: 4.0, label: '[E] 敲碎入口乾鹽殼（聲東擊西引開巨螯蝦！）', labelEn: '[E] Smash Dry Salt Crust (Lure Guardian Away!)' },
      { id: 'vault_stele', type: 'vault_stele', x: -50, y: 0.25, z: 56, radius: 4.2, label: '[E] 拓印「無名鍛造大師鹽浴銘文石碑」', labelEn: '[E] Take Rubbing of the Forgemaster’s Stele' }
    );

    // Sunken Sluice Labyrinth: 3 Counterweight Winches + West Auxiliary Pressure Valve + Boss Portal!
    [-8.5, 0, 8.5].forEach((wx, idx) => {
      this.interactables.push({
        id: `winch_${idx}`, type: 'winch', idx, x: wx, y: 4.1, z: -162, radius: 3.8,
        label: `[E] 轉動青銅配重絞盤 (${idx + 1}/3)`,
        labelEn: `[E] Turn Bronze Counterweight Winch (${idx + 1}/3)`
      });
    });
    this.interactables.push(
      { id: 'sluice_valve', type: 'sluice_valve', x: -12, y: 4.1, z: -158, radius: 4.2, label: '[E] 拉動西側副洩水閥（高壓水柱沖離重裝蟹衛！）', labelEn: '[E] Pull West Pressure Valve (Flush Armored Guard!)' },
      { id: 'boss_portal', type: 'boss_portal', x: 0, y: 8.5, z: -178, radius: 6.5, label: '[E] 推開海閘巨門 · 迎戰守層 Boss「斷潮重螯・克萊斯」⚔', labelEn: '[E] Open Sluice Doors · Challenge Crassus the Tide-Breaker ⚔' }
    );

    // Spawn Map Fill Pack (props every 15-20m, road curbs, tidal gauges, gathering nodes, chests, ruins, village facilities & patrols)
    this.mapFill = buildFloor15MapFill(this.scene, this.mats, {
      getFloor15Height,
      getFloor15WalkableHeight,
      addCircleCollider: (x, z, r, minY, maxY) => this.colliders.push({ type: 'circle', x, z, r, minY, maxY }),
      town: this.town,
      engine: this,
      onAsyncUpdate: () => { this._shadowDirty = true; this.menuDirty = true; }
    });
    this.colliders.push(...this.town.colliders, ...CORE_SOLIDS);
    this.npcCore = createCoreNpcLife(this, { registry: this.npcRegistry, loadModel: (url, options) => trackAsset(loadNpcModel(npcUrl(url), options)), getWalkableHeight: getFloor15WalkableHeight });
    this.townReady = this.town.build();
    this.flames.build();
    this.floraReady = this.flora.build(this.renderer).then(assetReady);
    this.reflectedDetails.push(this.flora.batch, this.flora.grass);
    if (this.mapFill?.extraInteractables?.length) {
      this.interactables.push(...this.mapFill.extraInteractables);
    }

    // Guild Quest Boards (4 interactive boards opening the Quest Journal!)
    if (this.expansion?.questBoardAnchors?.length) {
      this.expansion.questBoardAnchors.forEach((b) => {
        const y = getFloor15WalkableHeight(b.x, b.z);
        this.interactables.push({
          id: b.id, type: 'quest_board', x: b.x, y, z: b.z, radius: 4.6,
          label: `[E] 瀏覽「${b.label}」`
        });
      });
    }

    // 4 Interactive Puzzle Side-Quest Devices + 3 Bonus Shared Iron Chests
    [
      { id: 'puzzle_windmill', type: 'puzzle_device', questId: 'windmill_sync', puzzleKind: 'windmill_sync', title: '風車抽鹵轉速校準（時機條）', titleEn: 'Windmill Brine-Pump Sync (Timing Bar)', x: 218, z: 4, label: '[E] 校準「東台風車轉速閥」（時機條機關）', labelEn: '[E] Calibrate Windmill Speed Valve (Timing Bar)' },
      { id: 'puzzle_ruins',    type: 'puzzle_device', questId: 'ruin_valves',   puzzleKind: 'ruin_valves',   title: '北西古閘洩壓閥（燈陣機關）', titleEn: 'NW Sluice Pressure Valves (Lights Out)', x: -115, z: -204, label: '[E] 操作「古閘洩壓燈陣機關」', labelEn: '[E] Operate Sluice Pressure Lamp Array' },
      { id: 'puzzle_vault',    type: 'puzzle_device', questId: 'smuggler_vault', puzzleKind: 'smuggler_vault', title: '走私鹽庫密碼箱（1A2B 暗號）', titleEn: 'Smuggler Vault Cipher Chest (1A2B)', x: -208, z: 162, chestId: 'chest_smuggler_vault', label: '[E] 破解「走私鹽庫密碼鐵箱」（1A2B 暗號）', labelEn: '[E] Crack Smuggler Vault Cipher Chest (1A2B)' },
      { id: 'puzzle_beacon',   type: 'puzzle_device', questId: 'twin_beacon',   puzzleKind: 'twin_beacon',   title: '南東岬角大燈塔潮鐘（順序記憶）', titleEn: 'SE Cape Great Lighthouse Bell (Sequence)', x: 221, z: 208, label: '[E] 敲響「雙岬燈塔潮鐘和聲」（順序記憶）', labelEn: '[E] Ring Twin-Beacon Harmonic Bell (Sequence)' }
    ].forEach((pd) => {
      const y = getFloor15WalkableHeight(pd.x, pd.z);
      this.interactables.push({ ...pd, y, radius: 4.8 });
    });

    [
      { id: 'chest_nw_ruins', x: -115, z: -206, name: '北西古閘殘骸鐵箱', col: 580, mat: 'sluice_gear_core', matQty: 1, item: 'item-f015-salt-bath-oil', itemQty: 2 },
      { id: 'chest_windmill_cache', x: 244, z: 30, name: '風車鹽田儲藏箱', col: 520, mat: 'weathered_steel_ore', matQty: 3, item: 'item-f015-smoked-fjord-fillet', itemQty: 3 },
      { id: 'chest_se_cape', x: 218, z: 204, name: '南東岬角守燈箱', col: 720, mat: 'osprey_tendon', matQty: 2, item: 'item-f015-salt-bath-oil', itemQty: 2 }
    ].forEach((ch) => {
      const y = getFloor15WalkableHeight(ch.x, ch.z);
      this.interactables.push({
        id: ch.id, type: 'fill_chest', chest: ch, x: ch.x, y, z: ch.z, radius: 4.2,
        label: `[E] 開啟寶箱「${ch.name}」`
      });
    });

    // 3. SPAWN ALL 9 FLOOR 015 MONSTER SPECIES (28 total across inner + expanded circular disc!)
    const spawns = [
      // White Crustflat: Brine-Crust Hermits (Lv.26)
      { type: 'brine_hermit', x: -16, z: -14, patrol: [[-22, -10], [-10, -24], [-18, -36]] },
      { type: 'brine_hermit', x: 41,  z: -30, patrol: [[39, -24], [45, -34], [40, -40]] },
      { type: 'brine_hermit', x: -24, z: 10, nicheCentral: true, patrol: [[-26, 6], [-18, 12], [-28, 16]] },
      { type: 'brine_hermit', x: -32, z: 4,  nicheCentral: true, patrol: [[-34, 0], [-26, 4], [-32, 10]] },
      { type: 'brine_hermit', x: -26,  z: 26, patrol: [[-32, 20], [-20, 30], [-34, 34]] },
      { type: 'brine_hermit', x: -24,   z: -62, patrol: [[-30, -58], [-16, -64], [-26, -74]] },
      { type: 'brine_hermit', x: -18, z: -88, patrol: [[-24, -80], [-10, -90], [-18, -102]] },
      // Southwest Brine-Mist Fen: Reef-Mist Monitors (Lv.27)
      { type: 'reef_monitor', x: -84,  z: 148, patrol: [[-88, 142], [-78, 150], [-86, 160]] },
      { type: 'reef_monitor', x: -108, z: 168, patrol: [[-112, 162], [-102, 170], [-110, 176]] },
      { type: 'reef_monitor', x: -78,  z: 180, patrol: [[-84, 176], [-72, 180], [-78, 186]] },
      // East cliff tops: Cable-Ospreys (one over the village rim, two over the +48 m pasture)
      { type: 'cable_osprey', x: 72, z: -38, patrol: [[64, -34], [84, -42], [74, -32]] },
      { type: 'cable_osprey', x: 78, z: -78, patrol: [[74, -72], [90, -78], [80, -90]] },
      { type: 'cable_osprey', x: 80, z: -108, patrol: [[78, -100], [92, -106], [82, -118]] },
      // Rivet-Pillar Hollow & Quench-Vault: Tide-Hollow Lobsters (Lv.29)
      { type: 'hollow_lobster', x: -8,  z: 90, patrol: [[-20, 88], [-4, 88], [-7, 104]] },
      { type: 'hollow_lobster', x: -28,  z: 84, patrol: [[-30, 76], [-23, 88], [-34, 92]] },
      { type: 'hollow_lobster', x: -47, z: 56, vaultGuard: true },
      // Sunken Sluice Labyrinth: Sluice Armored Guards (Lv.30 Elite)
      { type: 'sluice_guard', x: -4.3, z: -162.6, labyrinthGuard: true },
      { type: 'sluice_guard', x: 4.3, z: -162.6, labyrinthGuard: true },
      // Expanded Outer Circular Disc Ecology (distance-culled >125m for 60 FPS!)
      { type: 'fjord_perch', x: -12, z: 206, patrol: [[-18, 202], [-6, 210], [-14, 218]] },
      { type: 'fjord_perch', x: 18,  z: 222, patrol: [[12, 218], [24, 224], [18, 232]] },
      { type: 'fjord_perch', x: -86, z: 176, patrol: [[-92, 170], [-80, 180], [-88, 184]] },
      { type: 'sluice_scavenger', x: -108, z: -196, patrol: [[-116, -192], [-102, -198], [-112, -206]] },
      { type: 'sluice_scavenger', x: -126, z: -214, patrol: [[-132, -208], [-120, -218], [-128, -224]] },
      { type: 'highland_wolf', x: -70, z: 196, patrol: [[-78, 200], [-64, 190], [-72, 184]] },
      { type: 'highland_wolf', x: -112, z: 194, patrol: [[-118, 188], [-104, 198], [-96, 190]] },
      { type: 'highland_wolf', x: -112, z: 140, patrol: [[-118, 146], [-106, 136], [-100, 144]] },
      { type: 'highland_wolf', x: -64, z: 128, patrol: [[-70, 134], [-58, 126], [-60, 140]] },
      { type: 'ruin_sentinel', x: -115, z: -200, patrol: [[-118, -198], [-112, -204]] }
    ];
    spawns.forEach((sp, idx) => this._spawnMonster(sp, idx));

    // Floating 3D Landmark Signs so Orbit Overview & Exploration feel instantly readable!
    [
      { txt: '索橋鎮・布萊恩港', sub: 'BRINEHOLD +32m', x: -94, y: 58, z: 6, col: '#fde68a' },
      { txt: '雙擺青銅潮鐘樓', sub: 'E2 TIDE BELL', x: -78, y: 61, z: 26, col: '#fbbf24' },
      { txt: '主懸索渡口（實走 116m）', sub: 'TRIPLE CABLEWAY', x: -60, y: 50, z: 0, col: '#7dd3fc' },
      { txt: '東岸採鹽村・索爾特崖', sub: 'SALTLEDGE +28m', x: 74, y: 44, z: 4, col: '#7dd3fc' },
      { txt: '白殼鹽灘', sub: 'CRUSTFLAT 0m', x: 0, y: 12, z: -16, col: '#e2e8f0' },
      { txt: '鋼柱潮穴 (6×8m 鋼柱)', sub: '68Hz -> 132Hz', x: HOLLOW.x, y: 39, z: HOLLOW.z, col: '#f87171' },
      { txt: '隱藏：沉鐵淬火室', sub: 'LOW TIDE < 1.2m', x: -46, y: 11, z: 56, col: '#f59e0b' },
      { txt: '海霧鹽沼', sub: 'BRINE-MIST FEN', x: -96, y: 16, z: 164, col: '#34e0a1' },
      { txt: '北岬前哨・錨石站', sub: 'ANCHORPOST +22m', x: 44, y: 35, z: -124, col: '#fde68a' },
      { txt: '沉潮海閘塔 / BOSS 廳', sub: 'SUNKEN SLUICE', x: 0, y: 36, z: -166, col: '#fb7185' },
      { txt: '布萊恩港・轉移門廣場', sub: 'BRINEHOLD +32m', x: -186, y: 62, z: 0, col: '#fde68a' },
      { txt: '東台風車鹽田鎮', sub: 'WINDMILL TOWN +30m', x: 216, y: 56, z: 10, col: '#34e0a1' },
      { txt: '北西古閘遺跡群', sub: 'NW RUINS +19m', x: -115, y: 42, z: -212, col: '#c4b5fd' },
      { txt: '礁灣漁村碼頭', sub: 'REEF COVE +18m', x: -195, y: 40, z: 165, col: '#7dd3fc' },
      { txt: '南東岬角大燈塔', sub: 'SE LIGHTHOUSE +38m', x: 225, y: 68, z: 212, col: '#fbbf24' },
      { txt: '南峽潮鐘環礁', sub: 'SOUTH ATOLLS +5m', x: 0, y: 22, z: 212, col: '#38bdf8' }
    ].forEach(l => {
      const sp = makeFloatingLabel(l.txt, l.sub, l.col);
      sp.scale.set(16, 4.0, 1);
      sp.position.set(l.x, l.y, l.z);
      this.scene.add(sp);
      this.landmarkLabels.push({ sprite: sp, x: l.x, z: l.z });
    });
  }

  _spawnMonster(sp, idx) {
    const def = MONSTER_DEFS[sp.type];
    const mesh = buildMonsterRig(sp.type, this.mats);
    const y = getFloor15WalkableHeight(sp.x, sp.z) - 0.08;
    mesh.position.set(sp.x, y, sp.z);
    const rewardSpawn = `${def.id}.${sp.x}.${sp.z}`;
    const rewardLife = fieldRewards.life(rewardSpawn, def.id);
    const respawnTimer = (rewardLife?.wait ?? 0) / 1000;
    mesh.visible = !respawnTimer;
    this.scene.add(mesh);
    this.monsters.push({
      id: `mob_${idx}`,
      idx,
      def,
      mesh,
      home: new THREE.Vector3(sp.x, y, sp.z),
      pos: new THREE.Vector3(sp.x, y, sp.z),
      hp: def.hpMax,
      alive: !respawnTimer,
      respawnTimer,
      rewardSpawn,
      rewardLife,
      atkTimer: 1.5,
      windupTimer: 0,
      isWindingUp: false,
      strikeAnimTimer: 0,
      slimeTimer: 4,
      hitFlash: 0,
      moveSpeed: 0,
      flankSign: idx % 2 === 0 ? 1 : -1,
      flushed: false,
      distractedPos: null,
      nicheCentral: !!sp.nicheCentral,
      vaultGuard: !!sp.vaultGuard,
      labyrinthGuard: !!sp.labyrinthGuard,
      patrolPts: sp.patrol || null,
      patrolIdx: 0,
      alertTimer: 0
    });
  }

  _initEvents() {
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.drs.resize();
      this._priorCamMat.makeScale(0, 0, 0);
      this.menuDirty = true;
    });

    const isEditableElement = (el) => {
      if (!el || typeof el !== 'object') return false;
      const tag = el.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable === true;
    };

    window.addEventListener('keydown', (e) => {
      if (!this.started || this.paused || e.isComposing || e.keyCode === 229) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (isEditableElement(e.target) || isEditableElement(document.activeElement)) return;
      const code = e.code;
      // WASD, ShiftLeft, Space, KeyF, Escape are owned by shared action-bridge (bindKeyboard)
      // when mounted via world-ui.js; keep arrow keys and Floor 015 combat/camera hotkeys here.
      if (code === 'ArrowUp' || code === 'ArrowDown' || code === 'ArrowLeft' || code === 'ArrowRight' || code === 'ShiftRight') {
        this.keys[code] = true;
      }
      if (e.repeat) return;
      if (code === 'KeyE') {
        if (this.cb.onKeyInteract) this.cb.onKeyInteract();
        else this.triggerInteract();
      }
      if (code === 'KeyJ') this.performAttack(false);
      if (code === 'KeyZ') this.triggerSwordSkill('dash');
      if (code === 'KeyR') this.triggerSwordSkill('main');
      if (code === 'KeyX') this.triggerSwordSkill('guard');
      if (code === 'KeyT') this.triggerSwordSkill('burst');
      if (code === 'KeyQ') this.triggerSwitch();
      if (code === 'KeyG') this.useOil();
      if (code === 'KeyC') this.toggleFirstPerson();
      if (code === 'KeyV') this.toggleCameraMode();
      if (code === 'Digit1') this.equipWeapon('hammer');
      if (code === 'Digit2') this.equipWeapon('sword');
      if (code === 'Digit3') this.equipWeapon('rapier');
      if (code === 'Digit4' && this.state.hasFalchion) this.equipWeapon('falchion');
    });
    window.addEventListener('keyup', (e) => { this.keys[e.code] = false; });
    window.addEventListener('blur', () => { this.resetInput('blur'); });

    this.canvas.addEventListener('pointerdown', (e) => {
      if (!this.started || this.paused) return;
      this.audio.ensure();
      if (e.button === 0 && this.isPlayCam()) {
        this.dragging = true;
        this.lastPtr = { x: e.clientX, y: e.clientY };
        this._ptrDownTime = performance.now();
        this._ptrMoved = 0;
      } else if (e.button === 2 && this.isPlayCam()) {
        this.performAttack(true);
      }
    });
    window.addEventListener('pointermove', (e) => {
      if (!this.dragging || !this.isPlayCam()) return;
      const dx = e.clientX - this.lastPtr.x;
      const dy = e.clientY - this.lastPtr.y;
      this._ptrMoved += Math.abs(dx) + Math.abs(dy);
      this.lastPtr = { x: e.clientX, y: e.clientY };
      this.camYaw -= dx * 0.0055;
      const minP = this.camMode === 'first' ? -1.15 : 0.06;
      const maxP = this.camMode === 'first' ? 1.18 : 1.05;
      this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.0045, minP, maxP);
    });
    window.addEventListener('pointerup', (e) => {
      if (this.dragging) {
        this.dragging = false;
        // Quick click without dragging performs sword combo!
        if (this._ptrMoved < 8 && (performance.now() - this._ptrDownTime) < 260 && e.target === this.canvas) {
          this.performAttack(false);
        }
      }
    });
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this.canvas.addEventListener('wheel', (e) => {
      if (this.camMode === 'third') {
        this.camDist = THREE.MathUtils.clamp(this.camDist + e.deltaY * 0.01, 5.5, 22);
      }
    }, { passive: true });
  }

  startWorld() {
    this.placeTitles.arrive(); // the world was already stepped behind the title screen
    this.started = true;
    this.travel.resume(this.state.safePoint);
    this.audio.ensure();
    this.audio.startBgm('town');
    this.audio.playBronzeBell(1);
    this.cb.onToast?.(say(
      '🌊 歡迎降臨第 15 層《潮汐鹽峽與懸索渡口》！目前為低潮通行窗，可自由探索全層、對話 NPC 或挑戰野外怪。',
      '🌊 Welcome to Floor 15: Tidal Salt-Fjord & Cable Crossings! Low tide is open—explore the disc, speak with locals, or hunt in the canyon.'
    ), 'info');
    this._announceHoliday();
    this._emitHud();
  }

  setPaused(p) {
    this.paused = !!p;
    if (p) {
      this.burst.hide();
      this.resetInput('paused');
    } else {
      this.menuDirty = true;
    }
  }

  /**
   * Behind an open menu the camera turns to the hero. `covered` is the share of the width the panel takes on the
   * left; the hero stands in the middle of what is left. 0 gives the view back.
   */
  setMenuShot(covered) {
    const share = this.started && this.isPlayCam() ? covered : 0;
    if (share === (this._menuShot || 0)) return;
    this._menuShot = share;
    if (share) { this.playerGroup.rotation.y = this.playerYaw; this.followCam.setOptions({ distance: 3.5, height: 1.12 }); }
    else this.camera.clearViewOffset();
    this._syncPlayerAvatarVisibility();
    this.followCam.reset?.();
    this.menuDirty = true;
  }

  resetInput() {
    this.keys = {};
    this.bridgeMoves.forward = false;
    this.bridgeMoves.back = false;
    this.bridgeMoves.left = false;
    this.bridgeMoves.right = false;
    this.bridgeSprint = false;
    this.dragging = false;
    this.touchMove.x = 0;
    this.touchMove.z = 0;
  }

  async _initSharedSkyAndWeather() {
    try {
      this.nearWeather = createNearWeather({
        scene: this.scene,
        camera: this.camera,
        renderer: this.renderer,
        type: 'fog',
        intensity: 0,
        windDeg: 270,
        windSpeed: 6,
        firstPerson: false,
        droplets: true,
        reduceMotion: document.body.classList.contains('still')
      });
    } catch {}
    try {
      trackAsset(loadSkyData()).catch(() => {});
      const preset = await loadPreset('./sky-preset.json');
      const errs = validatePreset(preset);
      if (errs?.length) console.warn('[Floor015] sky-preset warnings:', errs);
      const gl = this.renderer.getContext?.();
      if (typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext) {
        this.aincradSky = new AincradSky({
          renderer: this.renderer,
          scene: this.scene,
          camera: this.camera,
          preset,
          reduceFlicker: 'auto',
          quality: LITE ? 'mobile' : 'medium',
          progressive: true
        });
        this.skySource = createSkySource(this.aincradSky);
        if (this.skyMesh) this.skyMesh.visible = false;
        this.scene.background = null;
        this.aincradSky.update(this.aincradClock.ms, 0);
        this.aincradSky.refreshLighting?.({ environment: false });
        this._applySkyLight();
        this._hasEnvIBL = this._hasEnvIBL || Boolean(this.scene.environment);
      }
    } catch (err) {
      this._ensureLegacySkyMesh();
      console.warn('[Floor015] AincradSky fallback to local sky dome:', err);
    }
  }

  _ensureLegacySkyMesh() {
    if (this.skyMesh || !this.scene || !this.skyUniforms) return this.skyMesh;
    if (!this.skyUniforms.uCumulus.value) this.skyUniforms.uCumulus.value = this._makeFjordCumulusStrip();
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(780, 36, 22),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: this.skyUniforms,
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main() {
            vDir = position;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          varying vec3 vDir;
          uniform sampler2D uNoise, uCumulus;
          uniform float uTime, uDusk, uWarn, uLinearOut;
          uniform vec3 uZenith, uMidSky, uHorizon, uSunDir, uSunCol;

          float sNoise(vec2 p) {
            return dot(texture2D(uNoise, p).rgb, vec3(1.25, 0.88, 0.56)) - 1.344;
          }
          float sCloud(vec2 p) {
            return sNoise(p) * 0.28 + sNoise(p * 0.244) * 0.80 + sNoise(p * 0.060) * 1.60;
          }

          void main() {
            vec3 d = normalize(vDir);
            float h = max(0.0, d.y);
            vec3 color = mix(uHorizon, uMidSky, smoothstep(-0.08, 0.36, h));
            color = mix(color, uZenith, smoothstep(0.30, 0.96, h));
            vec2 p = d.xz / (0.24 + h) * 0.134 + vec2(uTime * 0.0009, 0.0);
            float c = sCloud(p) + 0.43 - h * 0.71 + sin(p.x * 17.0 + p.y * 12.0) * 0.22;
            float f = sCloud(p + vec2(0.007, -0.004));
            vec3 cc = mix(vec3(0.72, 0.83, 0.98), vec3(1.0, 0.992, 0.945), smoothstep(-0.12, 0.28, c - f * 0.74));
            color = mix(color, cc, smoothstep(0.18, 0.39, c) * smoothstep(0.21, 0.44, h) * 0.50);
            vec2 st = vec2(atan(d.x, d.z) * 0.1591549 + 0.5 + uTime * 0.00022, h * 1.48 + 0.04);
            vec3 detail = texture2D(uNoise, st * vec2(6.0, 1.4) + vec2(0.0, uTime * 0.0025)).rgb - 0.5;
            vec2 rolling = textureLod(uNoise, st * vec2(4.5, 1.4) + vec2(0.0, uTime * 0.0015), 3.4).rg - 0.5;
            vec2 billow = rolling * 0.78 + 0.28 * (textureLod(uNoise, st * vec2(9.0, 2.4) + rolling * 0.055, 3.2).rb - 0.5);
            vec2 cloudUV = vec2(st.x + billow.x * 0.016, clamp(st.y + billow.y * 0.044, 0.012, 0.988));
            vec4 cloudBank = textureLod(uCumulus, cloudUV, 1.25);
            vec4 litEdge = textureLod(uCumulus, vec2(cloudUV.x - 0.002, clamp(cloudUV.y + 0.016, 0.012, 0.988)), 1.35);
            cloudBank.rgb = mix(cloudBank.rgb * vec3(0.95, 0.982, 1.0), vec3(1.0, 0.99, 0.945), smoothstep(0.08, 0.68, cloudBank.a - litEdge.a));
            cloudBank.rgb += vec3(0.09, 0.08, 0.07) * (billow.x + billow.y);
            float cover = cloudBank.a * smoothstep(0.01, 0.11, h) * (1.0 - smoothstep(0.44, 0.68, h)) * 0.68;
            color = mix(color, mix(uHorizon * 1.03, cloudBank.rgb + detail.b * 0.024, 0.74), cover);
            float sunDot = max(0.0, dot(d, normalize(uSunDir)));
            color += uSunCol * (pow(sunDot, 36.0) * 0.42 + pow(sunDot, 720.0) * 1.05);
            vec3 night = mix(vec3(0.92, 0.48, 0.34), vec3(0.34, 0.27, 0.52), smoothstep(-0.04, 0.22, d.y));
            night = mix(night, vec3(0.045, 0.08, 0.24), smoothstep(0.14, 0.50, d.y));
            vec3 duskCloud = mix(vec3(0.28, 0.20, 0.36), vec3(0.98, 0.56, 0.36), smoothstep(0.04, 0.55, cloudBank.a - litEdge.a + 0.28));
            night = mix(night, duskCloud, cover * 0.82 * smoothstep(0.01, 0.08, d.y));
            night += smoothstep(0.12, 0.32, c) * smoothstep(0.08, 0.28, d.y)
                   * mix(vec3(0.36, 0.21, 0.20), vec3(0.07, 0.053, 0.14), smoothstep(0.08, 0.35, h));
            vec2 cell = floor(d.xz / (0.11 + h) * 215.0);
            float star = fract(sin(dot(cell, vec2(11.15, 54.17))) * 47315.0);
            night += step(0.9977, star) * smoothstep(0.14, 0.65, h) * 0.62;
            vec3 finalSrgb = mix(color, night, clamp(uDusk, 0.0, 1.0));
            vec3 warnCol = mix(vec3(0.56, 0.12, 0.18), vec3(0.14, 0.03, 0.07), smoothstep(0.0, 0.55, h))
                         + cover * vec3(0.32, 0.09, 0.10);
            finalSrgb = mix(finalSrgb, warnCol, clamp(uWarn, 0.0, 1.0));
            vec3 linCol = pow(max(vec3(0.0), finalSrgb), vec3(2.2));
            gl_FragColor = vec4(uLinearOut > 0.5 ? linCol : finalSrgb, 1.0);
          }
        `
      })
    );
    this.skyMesh = sky;
    this.skyMesh.renderOrder = -5;
    this.skyMesh.frustumCulled = false;
    this.scene.add(sky);
    return sky;
  }

  /** S45: the shared almanac picks the weather, so everyone on the floor sees the same sky. Without it the floor keeps its own. */
  async _initAlmanac() {
    try {
      const mounts = await hostAlmanac({ search: location.search, doc: document });
      if (this._disposed) { mounts.dispose(); return; }
      this.almanac = bindAlmanac(mounts, new Set(WEATHERS.map((w) => w.id)), (day) => {
        const before = this.towerDay;
        this.towerDay = day;
        const fresh = day.holidays.filter((id) => !before?.holidays.includes(id) && HOLIDAY_NAMES[id]);
        if (this.started) this._announceHoliday(fresh);
        if (this.weatherAuto) this._followTowerWeather(!!before && this.started);
        this.menuDirty = true;
      });
    } catch (err) {
      console.warn('[Floor015] shared almanac unavailable, weather stays manual:', err?.message || err);
    }
  }

  _announceHoliday(ids = this.towerDay?.holidays || []) {
    const names = ids.map((id) => HOLIDAY_NAMES[id]).filter(Boolean);
    if (names.length) this.cb.onToast?.(say(`🗓 全塔曆書：現在是${names.map((n) => n[0]).join('、')}。`, `🗓 Tower Almanac: ${names.map((n) => n[1]).join(', ')}.`), 'info');
  }

  _followTowerWeather(announce) {
    const i = WEATHERS.findIndex((w) => w.id === this.towerDay?.id);
    if (i < 0 || i === this.weatherIdx) return;
    if (announce) this._showWeather(i);
    else this.weatherIdx = i;
  }

  /** Back to the almanac after a weather picked by hand. */
  followAlmanac() {
    this.weatherAuto = true;
    this._followTowerWeather(true);
    this.menuDirty = true;
  }

  /** ' (about N min …)' for the red-flag lines, so a halted ferry never looks like a dead end. */
  _calmHint(maxWind) {
    if (!this.weatherAuto || !this.almanac?.enabled) return say('', '');
    const min = this.almanac.minutesUntil((id) => WEATHERS.find((w) => w.id === id).wind <= maxWind);
    if (min) return say(`約 ${min} 分鐘後風勢轉弱；也可以從地圖傳送，或趁低潮走谷底。`, ` Winds ease in about ${min} min; the map can take you across, or walk the gorge at low tide.`);
    return say('可以從地圖傳送，或趁低潮走谷底。', ' The map can take you across, or walk the gorge at low tide.');
  }

  _syncNearWeather() {
    if (!this.nearWeather) return;
    const w = WEATHERS[this.weatherIdx];
    const id = w?.id || 'crisp_fjord_sun';
    let type = 'clear';
    let intensity = 0;
    if (id === 'squall_showers') { type = 'rain'; intensity = 0.68; }
    else if (id === 'brine_valley_fog') { type = 'fog'; intensity = 0.72; }
    else if (id === 'gale_overcast') { type = 'rain'; intensity = 0.25; }
    const roof = !!this.disc?.inHollow?.(this.playerPos); // 屋頂下的雨滴由 disc/shelter.js 逐顆擋掉，這裡只收起鏡頭上的水珠
    const firstPerson = this.camMode === 'first';
    const reduceMotion = document.body.classList.contains('still');
    const windSpeed = w?.wind ?? 6;
    const key = `${type}|${intensity}|${windSpeed}|${firstPerson}|${reduceMotion}|${roof}`;
    if (key === this._lastNearWeatherKey) return;
    this._lastNearWeatherKey = key;
    this.nearWeather.setOptions({
      type,
      intensity,
      windDeg: 270,
      windSpeed,
      firstPerson,
      droplets: !roof,
      reduceMotion
    });
  }

  _applyLifeSkillEffect(ev) {
    const fx = ev?.effect;
    if (!fx) return;
    if (fx.hpAdd) {
      this.state.hp = Math.min(this.state.hpMax, this.state.hp + fx.hpAdd);
    }
    if (fx.filletBuffMin) {
      this.state.filletBuffMin = fx.filletBuffMin;
    }
    if (fx.oilBuff) {
      const hrs = this.state.world_flags.flag_f015_salt_bath_tempering_unlocked ? 24 : 6;
      this.state.oilTimerMin = hrs * 60;
    }
    if (fx.durabilityAdd) {
      this.state.durability = Math.min(100, this.state.durability + fx.durabilityAdd);
    }
  }

  setSkyRealTime() {
    this.aincradClock.setMs(Date.now());
    if (this.aincradSky) {
      this.aincradSky.update(this.aincradClock.ms, 0);
      this.aincradSky.refreshLighting?.({ environment: false });
      this._applySkyLight(true);
    }
    this.cb.onToast?.(say('🕒 已同步全塔即時 JST 塔鐘！', '🕒 Synced with live tower JST clock!'), 'info');
  }

  setSkyComfort({ reduceFlicker, twinkle, nightVision } = {}) {
    if (!this.aincradSky) return;
    if (reduceFlicker !== undefined) this.aincradSky.setReduceFlicker(reduceFlicker);
    if (twinkle !== undefined) this.aincradSky.setTwinkle(twinkle);
    if (nightVision !== undefined) this.aincradSky.setNightVision(nightVision);
  }

  async _initSharedStats() {
    try {
      const resp = await fetch('../../shared/stats/stats-rules.json');
      if (!resp.ok) return;
      const rules = await resp.json();
      this.statsSys = createFloor15Stats(rules);
      this._refreshDerivedStats(true);
    } catch {}
  }

  _refreshDerivedStats(resetSp = false) {
    if (!this.statsSys) return;
    const exhausted = this.staminaState?.exhausted ? 1 : 0;
    const key = `${this.state.lv}|${this.state.weaponId}|${this.state.hasBoots ? 1 : 0}|${this.state.hasCoat ? 1 : 0}|${this.state.durability}|${exhausted}`;
    if (!resetSp && this.derivedStats && this._derivedStatsKey === key) return;
    this._derivedStatsKey = key;
    const statuses = exhausted ? ['exhausted'] : [];
    this.derivedStats = this.statsSys.derive({
      level: this.state.lv,
      weaponId: this.state.weaponId,
      hasBoots: this.state.hasBoots,
      hasCoat: this.state.hasCoat,
      durabilityPct: this.state.durability,
      statuses
    });
    if (!this.staminaState || resetSp) {
      this.staminaState = this.statsSys.createStamina(this.derivedStats);
    } else {
      this.staminaState.sp = Math.min(this.derivedStats.sp_max, this.staminaState.sp);
    }
  }

  /** 背後空間不足時平滑抬高視角；空間足夠就回到玩家選的角度 */
  _cameraLift(yaw, dt) {
    const st = this.followCam.state, lift = this._lift ??= { now: 0, goal: 0, at: -1 };
    if (this.camMode !== 'third' || this.ridingCage || !st.pivot || !(this.camDist > 2.6)) lift.goal = 0;
    else if (this.elapsed - lift.at > 0.12 || this.elapsed < lift.at) {
      lift.at = this.elapsed;
      lift.goal = st.arm < 2.6 || lift.goal > 0 ? liftFor(st.pivot, yaw, this.camPitch, this.followCam.options) : 0;
    }
    lift.now += (lift.goal - lift.now) * (1 - Math.exp(-7 * dt));
    if (Math.abs(lift.goal - lift.now) < 1e-3) lift.now = lift.goal;
    return lift.now;
  }

  _castCameraRay(origin, dir, far) {
    const want = far;
    if (outside(origin.x, origin.z)) far = Math.min(far, castCliff(origin, dir, far)); // the rock face as it is drawn
    const rock = this.disc?.placer?.cameraLimit(origin, dir, far) ?? far;
    const step = 0.75;
    for (let d = step; d <= rock; d += step) {
      const sx = origin.x + dir.x * d;
      const sy = origin.y + dir.y * d;
      const sz = origin.z + dir.z * d;
      if (this._resolveHorizontalColliders(sx, sz, sy - 0.55, 0.5, false).hit) {
        return d;
      }
      if (sy < getFloor15WalkableHeight(sx, sz, sy) + 0.65) {
        return d;
      }
    }
    return rock < want ? rock : Infinity;
  }

  setTouchMove(x, z) {
    this.touchMove.x = THREE.MathUtils.clamp(x, -1, 1);
    this.touchMove.z = THREE.MathUtils.clamp(z, -1, 1);
  }

  isPlayCam() {
    return this.camMode === 'third' || this.camMode === 'first';
  }

  _syncPlayerAvatarVisibility() {
    const showAvatar = this.camMode !== 'first' || !!this._menuShot; // the menu shows the hero in first person too
    if (this.playerRig?.group) {
      this.playerRig.group.visible = showAvatar;
      if (this.playerFallback) this.playerFallback.visible = false;
    } else if (this.playerFallback) {
      this.playerFallback.visible = showAvatar;
    }
    this.playerGroup.visible = showAvatar;
  }

  addCameraDrag(dx, dy) {
    if (!this.isPlayCam()) return;
    this.camYaw -= dx * 0.0062;
    const minP = this.camMode === 'first' ? -1.15 : 0.06;
    const maxP = this.camMode === 'first' ? 1.18 : 1.05;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.0048, minP, maxP);
  }

  /** Spends stamina for a jump or a dodge; false when there is not enough. */
  _spendFootwork(action) {
    if (!this.statsSys || !this.staminaState || !this.derivedStats) return true;
    const res = this.statsSys.trySpend(this.staminaState, action, this.derivedStats);
    if (res.ok) {
      this.staminaState = res.state;
      return true;
    }
    detail(this.audio,'denied');
    this.cb.onToast?.(action === 'jump'
      ? say('⚡ 體力不足，無法跳躍！', '⚡ Not enough stamina to jump!')
      : say('⚡ 體力不足，無法閃避！', '⚡ Not enough stamina to dodge!'), 'warn');
    return false;
  }

  _canStep() {
    return this.onGround && !this.ridingCage && this.isPlayCam() && !this.paused && !this.burst.cutting;
  }

  /** Straight up; whatever speed the hero already has carries on through the air. */
  triggerJump() {
    if (!this._canStep() || this._dodgeDashTimer > 0 || !this._spendFootwork('jump')) return false;
    this.playerVel.y = 7.4;
    this.onGround = false;
    const wet = surfaceAtFeet(this) > this.playerPos.y + .045;
    this.audio.jump?.(false, this.currentSurface.surface, wet);
    if (wet) detail(this.audio,'lift');
    this.playerAvatar?.playAction?.('Jump', { fadeIn: 0.08, duration: 0.74, loop: false }); // as long as the flight: 2 × 7.4 / 20
    return true;
  }

  /** A roll along the stick, or the way the hero faces when it rests. */
  triggerDodge() {
    if (!this._canStep() || this.dodgeTimer > 0 || !this._spendFootwork('dodge')) return false;
    const ix = (this.touchMove.x || 0) + (this.bridgeMoves.right || this.keys['ArrowRight'] ? 1 : 0) - (this.bridgeMoves.left || this.keys['ArrowLeft'] ? 1 : 0);
    const iz = (this.touchMove.z || 0) + (this.bridgeMoves.forward || this.keys['ArrowUp'] ? 1 : 0) - (this.bridgeMoves.back || this.keys['ArrowDown'] ? 1 : 0);
    if (Math.hypot(ix, iz) > 0.05) {
      const s = Math.sin(this.camYaw), c = Math.cos(this.camYaw);
      this.playerYaw = Math.atan2(c * ix - s * iz, -s * ix - c * iz);
    }
    this._dodgeDashDir.set(Math.sin(this.playerYaw), 0, Math.cos(this.playerYaw));
    this.dodgeTimer = DODGE_TIME;
    this._dodgeDashTimer = DODGE_TIME;
    this.worldAttackFx?.onFootwork({
      x: this.playerPos.x, y: this.playerPos.y, z: this.playerPos.z,
      vx: this._dodgeDashDir.x * 10, vz: this._dodgeDashDir.z * 10,
      waterY: this.waterY
    });
    const roll = HERO_MOVES.dodge.forward;
    if (this.playerAvatar?.playMove) this.playerAvatar.playMove(roll);
    else this.playerAvatar?.playAction?.(roll.clip, { fadeIn: 0.06, duration: roll.dur, loop: false });

    // Perfect Dodge / Just-Evade check against any nearby monster in crimson attack windup!
    for (let i = 0; i < this.monsters.length; i++) {
      const m = this.monsters[i];
      if (!m.alive || !m.isWindingUp) continue;
      const dist = Math.hypot(m.pos.x - this.playerPos.x, m.pos.z - this.playerPos.z);
      if (dist < m.def.attackRange + 2.8) {
        m.isWindingUp = false;
        m.windupTimer = 0;
        m.atkTimer = 2.6;
        this.attackTokenPool.releaseToken(m.idx);
        this.counterBuffTimer = 3.0;
        this._land({ crit: true });
        this.vfxPool?.spawnSparks(this.playerPos.x, this.playerPos.y + 1.1, this.playerPos.z, 42, 0x7deaff, 1.2);
        this.audio.playDodge(true);
        this._spawnFloatingText(this.playerPos.x, this.playerPos.y + 2.35, this.playerPos.z, 'JUST EVADE! +35%', '#7deaff');
        this.cb.onToast?.(say(
          '⚡ 完美側閃（Just Evade）！觸發 3 秒反擊增傷 +35%！',
          '⚡ JUST EVADE! +35% counter damage for 3 seconds!'
        ), 'skill');
        return true;
      }
    }
    this.audio.playDodge(false, surfaceAtFeet(this) > this.playerPos.y + .045);
    return true;
  }
  toggleFirstPerson(forceMode = null) {
    const target = (forceMode === 'first' || forceMode === 'third')
      ? forceMode
      : (this.camMode === 'first' ? 'third' : 'first');
    this.toggleCameraMode(target);
  }

  toggleCameraMode(forceMode = null) {
    const next = forceMode || (this.camMode === 'orbit' ? this.playCamMode : 'orbit');
    this.camMode = next;
    if (next === 'first' || next === 'third') this.playCamMode = next;
    this.orbit.enabled = this.camMode === 'orbit';
    if (this._menuShot && !this.isPlayCam()) this.setMenuShot(0); // the view from above is not shifted for the menu
    this._syncPlayerAvatarVisibility();
    this._priorCamMat.makeScale(0, 0, 0);

    if (this.camMode === 'orbit') {
      this.camera.position.set(-310, 275, 340);
      this.orbit.target.set(0, 14, 0);
      this.orbit.update();
      this.cb.onToast?.(say(
        '🗺️ 已切換至「全層圓盤俯瞰視角」：左鍵旋轉、右鍵平移、滾輪縮放（可見 Ø 8.6 km 外環峽灣）',
        '🗺️ Full-Disc Orbit View: LMB rotate, RMB pan, scroll to zoom across the 8.6 km fjord.'
      ), 'info');
    } else if (this.camMode === 'first') {
      this.camPitch = THREE.MathUtils.clamp(this.camPitch, -0.35, 0.22);
      this.playerYaw = Math.atan2(-Math.sin(this.camYaw), -Math.cos(this.camYaw));
      this.cb.onToast?.(say(
        '👁 已切換至「第一人稱沉浸視角」（拖曳環視、WASD 漫步、按 C 切回第三人稱）',
        '👁 First-Person View: drag to look, WASD to walk, press C for third-person.'
      ), 'info');
    } else {
      this.camPitch = THREE.MathUtils.clamp(this.camPitch, 0.06, 1.05);
      this.cb.onToast?.(say(
        '⚔️ 已切換至「第三人稱冒險視角」（WASD 移動、滑鼠滾輪縮放、按 C 切換第一人稱）',
        '⚔️ Third-Person View: WASD to move, scroll to zoom, press C for first-person.'
      ), 'info');
    }
    this.cb.onCameraMode?.(this.camMode);
    this.menuDirty = true;
  }

  setTimeScale(scale) {
    this.timeScale = scale;
    this.cb.onToast?.(scale === 0
      ? say('⏸ 潮汐時間已暫停', '⏸ Tide clock paused')
      : say(`⏱ 潮汐流速切換為 ${scale}×`, `⏱ Tide speed set to ${scale}×`), 'info');
  }

  setTidePreset(preset) {
    if (preset === 'lowest') this.tideHours = 1.8;
    else if (preset === 'warn20') this.tideHours = 3.66;
    else if (preset === 'surge') this.tideHours = 4.32;
    else if (preset === 'high') this.tideHours = 7.5;
    this.lastBellFired = -1;
    this._updateTideAndWeather(0);
    this.menuDirty = true;
    const pName = isEn() ? (PHASE_EN[this.tidePhase.id] || this.tidePhase.zh) : this.tidePhase.zh;
    this.cb.onToast?.(say(
      `🌊 已切換潮位：${this.tidePhase.zh}（水位 ${this.waterY.toFixed(1)}m）`,
      `🌊 Tide set to ${pName} (${this.waterY.toFixed(1)}m)`
    ), 'info');
  }

  /** A weather picked by hand holds until the player goes back to the almanac. */
  setWeather(idx) {
    this.weatherAuto = false;
    this._showWeather(idx % WEATHERS.length);
  }

  _showWeather(idx) {
    this.weatherIdx = idx;
    this.menuDirty = true;
    const w = WEATHERS[this.weatherIdx];
    const wen = WEATHER_EN[w.id];
    this.cb.onToast?.(say(
      `☁ 天氣切換：${w.zh}（風速 ${w.wind.toFixed(1)} m/s）— ${w.note}`,
      `☁ Weather: ${wen?.name || w.zh} (wind ${w.wind.toFixed(1)} m/s) — ${wen?.note || w.note}`
    ), 'info');
  }

  /**
   * Light from the shared sky, graded for this floor: a stronger low sun and a greyer fill, so strata and
   * timber keep their relief. The sky module rewrites both intensities on every call.
   */
  _applySkyLight(withEnvironment = false, dt = 0) {
    this.aincradSky.applyLighting({ sun: this.sun, hemi: this.hemi, ...(withEnvironment ? { scene: this.scene } : null) });
    updateGrade(this.aincradSky.lighting.keyDir, this.waterY);
    this._followWeather(dt);
    const sky = this.aincradSky.lighting;
    this._caveShade = caveWeight(this.playerPos, field.meta?.scenes?.cave);
    const w = skylight.uEvening.value = eveningWeight(sky, this._caveShade, this.lightingMood);
    this.renderer.toneMappingExposure = THREE.MathUtils.lerp(1.9, 1.68, w);
    this._mixedFill.copy(this._skyFill).lerp(this._lateFill, w);
    this._mixedSun.copy(this._breakSun).lerp(this._lateSun, w);
    if (this.lightingMood === 'dusk' || this.lightingMood === 'dawn') {
      const L = this.aincradSky.lighting, up = L.isMoon ? 0 : THREE.MathUtils.smoothstep(L.keyDir.y, 0.02, 0.12) * (0.25 + 0.75 * this._clear);
      if (up > 0) { // golden hour: a low, strong sun against violet shade
        this.sun.intensity = Math.max(this.sun.intensity, 4.75 * up);
        this.sun.color.lerp(this._lowSun, 0.75 * up);
        this.hemi.intensity = THREE.MathUtils.lerp(1.04, 0.76, up);
        this.hemi.color.lerp(this._mixedFill, 0.72 * up);
      }
      return;
    }
    if (this.lightingMood === 'warning') return;
    const moon = THREE.MathUtils.smoothstep(sky.night, 0.25, 0.75);
    const moonKey = Math.min(this.sun.intensity, 0.55);
    if (this.lightingMood === 'night') {
      this.sun.intensity = moonKey;
      this.hemi.intensity = 0.30;
      return;
    }
    // Clear sky: strong warm sun, blue shade. Closed sky: the sun fades and grey light comes from everywhere.
    const k = this._clear;
    this.sun.intensity = THREE.MathUtils.lerp(1.1 + 5.5 * k, 0.85 + 5.1 * k, w) * THREE.MathUtils.smoothstep(this.aincradSky.lighting.sunDir.y, -0.04, 0.12); // the evening sun fades as it sets
    this.sun.intensity = THREE.MathUtils.lerp(this.sun.intensity, moonKey, moon);
    this.sun.color.lerp(this._mixedSun, 0.8 * (1 - moon));
    this.hemi.intensity = THREE.MathUtils.lerp(THREE.MathUtils.lerp(1.25 - 0.45 * k, 1.46 - 0.54 * k, w), 0.30, moon);
    this.hemi.color.lerp(this._mixedFill.lerp(this._overcastFill, 1 - k), 1 - moon);
  }

  /** The hour nearest to `from` at which the sun still stands above the hills; sunrise and sunset move with the season. */
  _lowSunHour(from, step) {
    const sky = this.aincradSky; if (!sky) return from;
    for (let i = 0, h = from; i < 14; i++, h += step) {
      this.aincradClock.setHours(h); sky.update(this.aincradClock.ms, 0); sky.refreshLighting?.({ environment: false });
      if (!sky.lighting.isMoon && sky.lighting.keyDir.y > 0.15) return h;
    }
    return from;
  }

  /** The clouds of the shared sky and the strength of the sun follow the weather of the floor. */
  _followWeather(dt) {
    const want = SKY_CLEAR[WEATHERS[this.weatherIdx]?.id] ?? 1, was = this._clear;
    this._clear = Math.abs(want - was) < 0.004 || !this._running ? want : weatherBlend(was, want, dt);
    const u = this.aincradSky.uniforms, k = this._clear;
    if (!u?.uCloudCov || this._cloudK === k) return;
    this._cloudK = k;
    u.uCloudCov.value = 0.86 - 0.40 * k;
    u.uCloudDen.value = 2.2 - 1.0 * k;
    u.uCloudColor.value.set(0.30 + 0.70 * k, 0.34 + 0.66 * k, 0.40 + 0.60 * k);
  }

  setLightingMood(mood = 'afternoon') {
    const MOODS = {
      afternoon: { zh: '晴朗午後', dusk: 0.0, warn: 0.0, zenith: 0x3a546b, mid: 0x7490a6, horizon: 0xb8c6d0, fog: 0x7f9fc2, sun: 0xeaf3ff, sunInt: 2.95, hemiSky: 0x9fb8cc, hemiGnd: 0x2b323b, hemiInt: 0.78, sunDir: [0.52, 0.42, 0.74] },
      dawn:      { zh: '晨曦薄霧', dusk: 0.42, warn: 0.0, zenith: 0x1a3366, mid: 0x6b84b8, horizon: 0xf0b58e, fog: 0xc29c8c, sun: 0xffcc96, sunInt: 2.85, hemiSky: 0xf4c7a8, hemiGnd: 0x4a403a, hemiInt: 0.58, sunDir: [-0.68, 0.258, -0.58] },
      dusk:      { zh: '黃昏金雲', dusk: 1.0, warn: 0.0, zenith: 0x1c2850, mid: 0x5d678e, horizon: 0xe08a5c, fog: 0x8c7a88, sun: 0xff8d52, sunInt: 2.60, hemiSky: 0x7a96e0, hemiGnd: 0x2d2438, hemiInt: 0.52, sunDir: [0.58, 0.225, 0.72] },
      warning:   { zh: '紅蓮警戒', dusk: 0.72, warn: 1.0, zenith: 0x24070e, mid: 0x56101e, horizon: 0x8a1524, fog: 0x52121d, sun: 0xff4c5e, sunInt: 2.55, hemiSky: 0xd9384a, hemiGnd: 0x281218, hemiInt: 0.52, sunDir: [0.0, 0.34, -0.88] }, night: { zh: '入夜燈火', dusk: 1.0, warn: 0.0, zenith: 0x04070f, mid: 0x0b1424, horizon: 0x1b2636, fog: 0x141c28, sun: 0x8fa8d8, sunInt: 0.55, hemiSky: 0x33456a, hemiGnd: 0x0c0d12, hemiInt: 0.30, sunDir: [0.40, 0.62, 0.60] } // the lamps light the town; hours and moon come from the shared sky
    };
    const m = MOODS[mood] || MOODS.afternoon;
    this.lightingMood = mood;
    this.postPipeline?.setMood(mood);
    setGradeMood(mood);
    if (this.mats?.duskUniform) this.mats.duskUniform.value = m.dusk;
    this.skyUniforms.uWarn.value = m.warn;
    this.skyUniforms.uZenith.value.setHex(m.zenith);
    this.skyUniforms.uMidSky.value.setHex(m.mid);
    this.skyUniforms.uHorizon.value.setHex(m.horizon);
    this.skyUniforms.uSunCol.value.setHex(m.sun);
    this.skyUniforms.uSunDir.value.set(...m.sunDir).normalize();
    if (this.scene.background?.isColor) {
      this.scene.background.setHex(m.fog);
    } else {
      this.scene.backgroundIntensity = mood === 'afternoon' ? 0.92 : (mood === 'dawn' ? 0.62 : 0.36);
      if (this.skyMesh) this.skyMesh.visible = mood !== 'afternoon';
    }
    if (mood === 'afternoon' && !this.aincradSky) {
      this.scene.backgroundIntensity = 0.92;
      if (this.skyMesh) this.skyMesh.visible = false;
    }
    const hourMap = { afternoon: CLEAR_DAY_HOUR, dawn: mood === 'dawn' ? this._lowSunHour(6.2, 0.3) : 6.2, dusk: mood === 'dusk' ? this._lowSunHour(17.9, -0.3) : 17.6, warning: 20.5, night: NIGHT_HOUR };
    if (hourMap[mood] != null) {
      this.aincradClock.setHours(hourMap[mood]);
      if (this.aincradSky) {
        this.aincradSky.update(this.aincradClock.ms, 0);
        this.aincradSky.refreshLighting?.({ environment: false });
        this._applySkyLight();
      }
    }
    this._moodFogColor.setHex(m.fog);
    this.scene.fog.color.setHex(m.fog);
    this.sun.color.setHex(m.sun);
    this.sun.intensity = m.sunInt;
    this.hemi.color.setHex(m.hemiSky);
    this.hemi.groundColor.setHex(m.hemiGnd);
    this.hemi.intensity = m.hemiInt;
    this._shadowDirty = true;
    this._priorCamMat.makeScale(0, 0, 0);
    this.menuDirty = true;
    this.cb.onToast?.(say(
      `🎬 電影光影切換：${m.zh}（4× MSAA Contact AO）`,
      `🎬 Lighting: ${LIGHTING_EN[mood] || m.zh} (4× MSAA Contact AO)`
    ), 'info');
  }

  /** The save names the last safe place, so the next visit starts there. */
  rememberSafePoint(id) {
    this.state.safePoint = id;
    persistState(this.state);
  }

  teleportTo(landmarkId) {
    const lm = LANDMARKS[landmarkId];
    if (!lm) return;
    this.ridingCage = null;
    this.waitingForCage = null;
    this.onNiche = null;
    let { x: tx, z: tz } = landmarkId === 'plaza' ? arrivalSpot(Math.floor(Math.random() * 12)) : lm;
    let y = getFloor15WalkableHeight(tx, tz, lm.y);
    // Push cleanly out of any nearby building/pillar/NPC collider on arrival
    const res = this._resolveHorizontalColliders(tx, tz, y, this.playerRadius, true);
    tx = res.x; tz = res.z;
    y = getFloor15WalkableHeight(tx, tz, lm.y);
    if (lm.yaw !== undefined) { this.camYaw = lm.yaw; this.playerYaw = lm.yaw + Math.PI; this.camPitch = lm.pitch ?? this.camPitch; }
    // Warn if teleporting to low-lying fjord floor during high tide
    const lmName = isEn() ? (lm.disc ? (OUTER_PLACE_NAMES_EN[lm.id.replace(/^disc_/, '')] || lm.name) : (LANDMARK_EN[lm.id]?.name || lm.name)) : lm.name;
    const lmNote = isEn() ? (lm.disc ? (this.disc?.places.get(lm.id.replace(/^disc_/, ''))?.noteEn || lm.note) : (LANDMARK_EN[lm.id]?.note || lm.note)) : lm.note;
    if (!lm.safe && this.waterY > y + 2.0) {
      this.cb.onToast?.(say(
        `⚠️ 目前水位高達 ${this.waterY.toFixed(1)}m，${lm.name} 已遭海水淹沒！已先切換為「最低潮」以便探索。`,
        `⚠️ Water is at ${this.waterY.toFixed(1)}m—${lmName} is submerged! Switched to Lowest Tide so you can explore.`
      ), 'warn');
      this.tideHours = 1.8;
      this._updateTideAndWeather(0);
    }
    this.playerPos.set(tx, y, tz);
    this.playerVel.set(0, 0, 0);
    this.followCam?.reset?.();
    this.camMode = this.playCamMode || 'third';
    this.orbit.enabled = false;
    this._syncPlayerAvatarVisibility();
    this.cb.onCameraMode?.(this.camMode);
    if (!this.audio.shared('gate')) this.audio.playUiPing(740);
    this.menuDirty = true;
    this.placeTitles.arrive({ title: lmName, line: lmNote });
  }

  equipWeapon(weaponId, { quiet = false } = {}) {
    if (!this.started) return;
    if (!WEAPONS[weaponId]) return;
    if (weaponId === 'falchion' && !this.state.hasFalchion) return;
    const changed = this.state.weaponId !== weaponId; this.state.weaponId = weaponId;
    this.state._weaponEquipped = true;
    for (const [id, mesh] of Object.entries(this.weaponMeshes)) {
      if (mesh) mesh.visible = id === weaponId;
    }
    if (this.playerAvatar?.ownWeapon) this._holdWeapon('sword'); // in the hand or in the scabbard, never gone
    this._refreshDerivedStats(false);
    this.menuDirty = true;
    if (quiet) return void this._emitHud();
    persistState(this.state);
    if (changed) this.audio.draw?.(weaponId);
    const own = weaponId === 'sword' && this.playerAvatar?.ownWeapon ? HEROES[this.state.character]?.weapon : null;
    const wEn = own ? { ...WEAPON_EN[weaponId], name: own.en } : WEAPON_EN[weaponId];
    this.cb.onToast?.(say(
      `⚔ 已裝備：${own?.name || WEAPONS[weaponId].name}（${WEAPONS[weaponId].dmgLabel}）`,
      `⚔ Equipped: ${wEn?.name || WEAPONS[weaponId].en} (${wEn?.dmgLabel || WEAPONS[weaponId].dmgLabel})`
    ), 'info');
    this._emitHud();
  }

  _syncOreVeinScale(idx, scale) {
    const sp = this._oreSpecs?.[idx];
    if (!sp || !this._oreRockIm || !this._oreGlintIm) return;
    sp.scale = scale;
    const d = this._oreDummy;
    const cos = Math.cos(sp.ry);
    const sin = Math.sin(sp.ry);
    // Main rock
    d.position.set(sp.x, sp.y + 0.32 * scale, sp.z);
    d.rotation.set(0, sp.ry, 0);
    d.scale.set(1.15 * scale, 0.72 * scale, 0.95 * scale);
    d.updateMatrix();
    this._oreRockIm.setMatrixAt(idx * 2, d.matrix);
    // Side rock
    const sx = 0.55 * scale;
    const sz = 0.28 * scale;
    d.position.set(sp.x + sx * cos + sz * sin, sp.y + 0.22 * scale, sp.z - sx * sin + sz * cos);
    d.scale.set(0.68 * scale, 0.55 * scale, 0.65 * scale);
    d.updateMatrix();
    this._oreRockIm.setMatrixAt(idx * 2 + 1, d.matrix);
    // Glint crystal
    const gx = -0.18 * scale;
    const gz = 0.12 * scale;
    d.position.set(sp.x + gx * cos + gz * sin, sp.y + 0.62 * scale, sp.z - gx * sin + gz * cos);
    d.scale.setScalar(scale);
    d.updateMatrix();
    this._oreGlintIm.setMatrixAt(idx, d.matrix);
    this._oreRockIm.instanceMatrix.needsUpdate = true;
    this._oreGlintIm.instanceMatrix.needsUpdate = true;
  }

  _rebuildColGrid() {
    const cols = this.colliders;
    const grid = this._colGrid;
    grid.clear();
    const invCell = 1 / 16;
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i];
      if (c.type === 'circle') {
        c._maxR = c.r;
      } else {
        const rot = c.rotY ?? c.ry ?? 0;
        c._cos = Math.cos(rot);
        c._sin = Math.sin(rot);
        c._maxR = Math.hypot(c.hx, c.hz);
      }
      c._stamp = 0;
      const x0 = Math.floor((c.x - c._maxR) * invCell);
      const x1 = Math.floor((c.x + c._maxR) * invCell);
      const z0 = Math.floor((c.z - c._maxR) * invCell);
      const z1 = Math.floor((c.z + c._maxR) * invCell);
      for (let cx = x0; cx <= x1; cx++) {
        for (let cz = z0; cz <= z1; cz++) {
          const key = ((cx + 512) << 10) | (cz + 512);
          let bucket = grid.get(key);
          if (!bucket) {
            bucket = [];
            grid.set(key, bucket);
          }
          bucket.push(c);
        }
      }
    }
    this._colGridCount = cols.length;
  }

  /**
   * Zero-GC iterative Circle + Oriented-Box (OBB) collision push-out with 16m spatial hash grid.
   * Eliminates character clipping through buildings, pillars, stalls, dam walls, NPCs, and monsters.
   */
  _resolveHorizontalColliders(x, z, y, entityRadius, includeActors = false, ignoreMonster = null) {
    let px = x, pz = z;
    let hit = false;
    const rSq = x * x + z * z;
    if (rSq < 360 * 360) {
      if (this.colliders.length !== this._colGridCount) {
        this._rebuildColGrid();
      }
      const grid = this._colGrid;
      const invCell = 1 / 16;
      const pad = entityRadius + 1.0;

      for (let pass = 0; pass < 2; pass++) {
        const stamp = ++this._colStamp;
        const x0 = Math.floor((px - pad) * invCell);
        const x1 = Math.floor((px + pad) * invCell);
        const z0 = Math.floor((pz - pad) * invCell);
        const z1 = Math.floor((pz + pad) * invCell);
        for (let gx = x0; gx <= x1; gx++) {
          for (let gz = z0; gz <= z1; gz++) {
            const bucket = grid.get(((gx + 512) << 10) | (gz + 512));
            if (!bucket) continue;
            for (let bi = 0; bi < bucket.length; bi++) {
              const c = bucket[bi];
              if (c._stamp === stamp) continue;
              c._stamp = stamp;
              if (y + 1.8 < c.minY || y > c.maxY) continue;
              if (c.type === 'circle') {
                const dx = px - c.x;
                const dz = pz - c.z;
                const minD = c.r + entityRadius;
                const dSq = dx * dx + dz * dz;
                if (dSq < minD * minD) {
                  const d = Math.sqrt(dSq);
                  if (d > 1e-4) {
                    const push = minD - d;
                    px += (dx / d) * push;
                    pz += (dz / d) * push;
                  } else {
                    px += minD;
                  }
                  hit = true;
                }
              } else {
                // Oriented Box (OBB) in XZ plane (Three.js +Y rotation convention)
                const cos = c._cos;
                const sin = c._sin;
                const rx = px - c.x;
                const rz = pz - c.z;
                const lx = rx * cos - rz * sin;
                const lz = rx * sin + rz * cos;
                const cx = Math.max(-c.hx, Math.min(c.hx, lx));
                const cz = Math.max(-c.hz, Math.min(c.hz, lz));
                const dx = lx - cx;
                const dz = lz - cz;
                const dSq = dx * dx + dz * dz;
                if (dSq < entityRadius * entityRadius) {
                  let nlx = lx, nlz = lz;
                  if (dSq > 1e-6) {
                    const d = Math.sqrt(dSq);
                    const push = entityRadius - d;
                    nlx += (dx / d) * push;
                    nlz += (dz / d) * push;
                  } else {
                    // Inside OBB core -> push out along nearest face
                    const penX = c.hx - Math.abs(lx) + entityRadius;
                    const penZ = c.hz - Math.abs(lz) + entityRadius;
                    if (penX < penZ) nlx = (lx >= 0 ? c.hx + entityRadius : -(c.hx + entityRadius));
                    else nlz = (lz >= 0 ? c.hz + entityRadius : -(c.hz + entityRadius));
                  }
                  px = c.x + (nlx * cos + nlz * sin);
                  pz = c.z + (-nlx * sin + nlz * cos);
                  hit = true;
                }
              }
            }
          }
        }

        if (includeActors) {
          // Solid capsule separation against all 5 NPCs
          for (let i = 0; i < this.npcs.length; i++) {
            const n = this.npcs[i];
            if (Math.abs(y - n.y) > 2.2) continue;
            const dx = px - n.def.x;
            const dz = pz - n.def.z;
            const minD = (n.radius || 0.68) + entityRadius;
            const dSq = dx * dx + dz * dz;
            if (dSq < minD * minD) {
              const d = Math.sqrt(dSq);
              if (d > 1e-4) {
                const push = minD - d;
                px += (dx / d) * push;
                pz += (dz / d) * push;
              } else {
                px += minD;
              }
              hit = true;
            }
          }
          // Solid capsule separation against moving East villagers & patrols (mapFill)
          const xNpcs = this.mapFill?.extraNpcs;
          if (xNpcs) for (let i = 0; i < xNpcs.length; i++) {
            const n = xNpcs[i];
            if (Math.abs(y - n.y) > 2.2) continue;
            const dx = px - n.def.x, dz = pz - n.def.z, minD = 0.65 + entityRadius, dSq = dx * dx + dz * dz;
            if (dSq < minD * minD) { const d = Math.sqrt(dSq); if (d > 1e-4) { px += (dx / d) * (minD - d); pz += (dz / d) * (minD - d); } else px += minD; hit = true; }
          }
          // Solid capsule separation against living ground monsters
          for (let i = 0; i < this.monsters.length; i++) {
            const m = this.monsters[i];
            if (!m.alive || !m.mesh.visible || m.def.flying || m === ignoreMonster) continue;
            if (Math.abs(y - m.pos.y) > 2.4) continue;
            const mr = m.def.elite ? 1.65 : (m.def.id === 'hollow_lobster' ? 1.15 : 0.92);
            const dx = px - m.pos.x;
            const dz = pz - m.pos.z;
            const minD = mr + entityRadius;
            const dSq = dx * dx + dz * dz;
            if (dSq < minD * minD) {
              const d = Math.sqrt(dSq);
              if (d > 1e-4) {
                const push = minD - d;
                px += (dx / d) * push;
                pz += (dz / d) * push;
              } else {
                px += minD;
              }
              hit = true;
            }
          }
        }
      }
    }

    this._colScratch.x = px;
    this._colScratch.z = pz;
    this._colScratch.hit = hit;
    if (this.disc?.ready && rSq > 320 * 320) this.disc.collide(px, pz, y, entityRadius, this._colScratch, includeActors);
    return this._colScratch;
  }

  useFillet() {
    const cnt = this.state.items['item-f015-smoked-fjord-fillet'] || 0;
    if (cnt <= 0) {
      detail(this.audio,'denied');
      this.cb.onToast?.(say(
        '背包沒有《煙燻峽鹽魚排》了！可到東岸索爾特崖向托比亞斯購買。',
        'Out of Smoked Fjord-Salt Fillets! Buy more from Tobias in Saltledge.'
      ), 'warn');
      return;
    }
    this.state.items['item-f015-smoked-fjord-fillet'] = cnt - 1;
    // Route consumable through S17 lifeSkills idempotent item-use event bus
    this.lifeSkills.inventory.add('item-f015-smoked-fjord-fillet', 1);
    const useRes = this.lifeSkills.use.use('item-f015-smoked-fjord-fillet');
    if (!useRes?.ok) {
      this._applyLifeSkillEffect({ effect: { hpAdd: 380, filletBuffMin: 45 } });
    }
    this.state.lifeSkills = this.lifeSkills.toJSON();
    this.playerAvatar?.playAction?.('EatSnack', { fadeIn: 0.14 });
    persistState(this.state);
    detail(this.audio,'eat');
    this.cb.onToast?.(say(
      '🍖 享用《索爾特崖煙燻峽鹽厚切魚排》！回復 380 HP，獲得 45 分鐘「驅寒穩息」。',
      '🍖 Ate Smoked Fjord-Salt Fillet! Restored 380 HP and gained 45m Warmth.'
    ), 'good');
    this._emitHud();
  }

  useOil() {
    const cnt = this.state.items['item-f015-salt-bath-oil'] || 0;
    if (cnt <= 0) {
      detail(this.audio,'denied');
      this.cb.onToast?.(say(
        '背包沒有《鹽浴回火防鏽油》了！可找克勞斯或托比亞斯補給。',
        'Out of Salt-Bath Anti-Rust Oil! Restock from Klaus or Tobias.'
      ), 'warn');
      return;
    }
    this.state.items['item-f015-salt-bath-oil'] = cnt - 1;
    const hrs = this.state.world_flags.flag_f015_salt_bath_tempering_unlocked ? 24 : 6;
    this.lifeSkills.inventory.add('item-f015-salt-bath-oil', 1);
    const useRes = this.lifeSkills.use.use('item-f015-salt-bath-oil');
    if (!useRes?.ok) {
      this._applyLifeSkillEffect({ effect: { oilBuff: true, durabilityAdd: 15 } });
    }
    this.state.lifeSkills = this.lifeSkills.toJSON();
    this.playerAvatar?.playAction?.('DrinkPotion', { fadeIn: 0.14 });
    persistState(this.state);
    detail(this.audio,'oil');
    this.cb.onToast?.(say(
      `🧪 已塗抹《鹽浴回火防鏽油》！武器未來 ${hrs} 小時免疫鹽霧腐蝕損耗。`,
      `🧪 Coated blade with Salt-Bath Anti-Rust Oil! Immune to brine wear for ${hrs}h.`
    ), 'good');
    this._emitHud();
  }

  /* ==========================================================================
   * REAL-TIME COMBAT (v4.0 FOUR-STAGE FRAME STATE MACHINE, 120ms BUFFER,
   * HITSTOP, DIRECTIONAL SHAKE, SAFE-ZONE HEX BARRIER, SWITCH! & ZERO-GC VFX)
   * ========================================================================== */
  /** Hit-stop, shake and phone buzz of a blow that landed (S32). */
  _land(hit) {
    this.hitstopTimer = Math.max(this.hitstopTimer, this.feel.land(hit));
  }

  /** Follows the "still" preference of the menu; the system setting always counts. */
  setStill(on) {
    this.feel.setStill(on);
    this.burst.setStill(on);
  }

  equipSwordSkill(skillId) {
    const sk = SWORD_SKILL_MAP[skillId];
    if (!sk) return false;
    this.state.equippedSkills = this.state.equippedSkills || { ...DEFAULT_EQUIPPED_SKILLS };
    this.state.equippedSkills[sk.slot] = sk.id;
    this.skillCooldowns[sk.slot] = 0;
    persistState(this.state);
    this.cb.onToast?.(say(`⚔️ 已裝備劍技：${sk.name}（${sk.en}）`, `⚔️ Equipped Sword Skill: ${sk.en}`), 'good');
    this._emitHud();
    return true;
  }

  demoSwordSkill(skillId) {
    const sk = SWORD_SKILL_MAP[skillId];
    if (!sk) return false;
    if (sk.slot === 'burst') this.burstEnergy = 100;
    this.skillCooldowns[sk.slot] = 0;
    return this.triggerSwordSkill(skillId, { ignoreCooldown: true, ignoreBurst: true });
  }

  _hasNearbyTrainingDummy(radius = 6.8) {
    if (!this.trainingDummies?.dummies) return false;
    for (let i = 0; i < this.trainingDummies.dummies.length; i++) {
      const d = this.trainingDummies.dummies[i];
      if (Math.hypot(d.x - this.playerPos.x, d.z - this.playerPos.z) < radius && Math.abs(d.y - this.playerPos.y) < 3.0) {
        return true;
      }
    }
    return false;
  }

  _registerComboHit(dmg) {
    this.comboHits += 1;
    this.comboTotalDmg += dmg;
    this.comboResetTimer = 3.2;
  }

  /** The figure a blow leaves: a thrust runs from the sword hand to `pos`, the others stand at `pos`. */
  _spawnSign(kind, pos, dir, colorHex, scale, param) {
    if (kind !== 'beam') { this.combatFx?.spawnGlyph(kind, pos, dir, colorHex, scale, param); return; }
    const fx = Math.sin(this.playerYaw), fz = Math.cos(this.playerYaw);
    this._tmpHilt.set(this.playerPos.x + fx * 0.3 - fz * 0.7, this.playerPos.y + 1.35, this.playerPos.z + fz * 0.3 + fx * 0.7);
    // One thrust, one light, straight ahead, however many it goes through
    if (this.elapsed - (this._thrustAt ?? -1) < 0.06) return;
    this._thrustAt = this.elapsed;
    const skill = !!this.activeSkillTimeline, far = Math.max(1.6, (pos.x - this.playerPos.x) * fx + (pos.z - this.playerPos.z) * fz) + (skill ? 1.9 : 0.2);
    this._tmpTip.set(this.playerPos.x + fx * far, this.playerPos.y + (skill ? 1.6 : 1.4), this.playerPos.z + fz * far);
    this.combatFx?.spawnThrust(this._tmpHilt, this._tmpTip, colorHex, skill ? 0.34 : 0.22);
  }

  /** Sword skills draw one clean cut per blow; the clips cross-fade between blows, so tracing the hand would fold. */
  _sampleSkillArc(tl) {
    const arcs = WORLD_SKILL_FX[tl.skill?.id]?.arcs, hits = tl.skill?.hits || [];
    this._lastBladeTipY = this.playerPos.y + 1.35;
    let live = -1;
    for (let i = 0; i < hits.length; i++) if (arcs?.[i] && tl.elapsed >= hits[i].at && tl.elapsed <= hits[i].at + WORLD_ARC_SECONDS + 0.03) live = i;
    if (live !== tl.arc) this.combatFx?.endTrail();
    tl.arc = live;
    if (live < 0) return;
    this._drawArc(arcs[live], (tl.elapsed - hits[live].at) / WORLD_ARC_SECONDS);
  }

  _drawArc(arc, u) {
    arcBlade(arc, u, this.playerPos.x, this.playerPos.y, this.playerPos.z, this.playerYaw, this._tmpHilt, this._tmpTip);
    this.combatFx?.sampleBlade(this._tmpHilt, this._tmpTip, this._trailColorHex, 0.1);
  }

  _faceNearestCombatTarget(reach = 8.5) {
    let bestD = reach;
    let bestX = null;
    let bestZ = null;
    for (let i = 0; i < this.monsters.length; i++) {
      const m = this.monsters[i];
      if (!m.alive || !m.mesh.visible) continue;
      if (Math.abs(m.pos.y - this.playerPos.y) > 4.2) continue;
      const d = Math.hypot(m.pos.x - this.playerPos.x, m.pos.z - this.playerPos.z);
      if (d < bestD) { bestD = d; bestX = m.pos.x; bestZ = m.pos.z; }
    }
    if (this.trainingDummies?.dummies) {
      for (let i = 0; i < this.trainingDummies.dummies.length; i++) {
        const dm = this.trainingDummies.dummies[i];
        if (Math.abs(dm.y - this.playerPos.y) > 3.2) continue;
        const d = Math.hypot(dm.x - this.playerPos.x, dm.z - this.playerPos.z);
        if (d < bestD) { bestD = d; bestX = dm.x; bestZ = dm.z; }
      }
    }
    if (bestX !== null) {
      this.playerYaw = Math.atan2(bestX - this.playerPos.x, bestZ - this.playerPos.z);
      return true;
    }
    return false;
  }

  /** Entry splash and ripples, then a soft shadow under everyone who moves. */
  _updateFeet(dt) {
    const p = this.playerPos, sky = this._feetSun ??= new THREE.Vector3(), bright = Math.min(1, this.sun.intensity / 1.6);
    sky.copy(this.sun.position).sub(this.sun.target.position);
    const ground = this.waterSplash.ground = getFloor15WalkableHeight(p.x, p.z, p.y);
    this.waterSplash.update(dt, p, this.playerVel, surfaceAtFeet(this), bright);
    const S = this.softShadows, G = getFloor15WalkableHeight, k = (0.35 + 0.65 * bright) * (this.walkerShadows?.on.value ? 0.45 : 1); // real silhouettes take over where the film pipeline runs
    S.begin(sky);
    if (this.playerGroup.visible && this.camMode !== 'first' && this.waterY < ground + 0.3) {
      const up = Math.max(0, p.y - ground);
      S.add(p.x, ground, p.z, 0.36 + up * 0.05, 1.72, k / (1 + up * 0.45), G);
    }
    const near = (x, z, R) => (x - p.x) ** 2 + (z - p.z) ** 2 < R * R;
    for (const m of this.monsters) if (m.alive && m.mesh?.visible && near(m.pos.x, m.pos.z, 45)) S.add(m.pos.x, m.pos.y, m.pos.z, 0.75, 1.3, k, G);
    for (const q of this.disc?.crowd?.active || []) if (near(q.wx ?? q.x, q.wz ?? q.z, 42)) S.add(q.wx ?? q.x, q.wy ?? q.y0, q.wz ?? q.z, 0.33, q.milk ? 0.9 : 1.65, k + 0.76 * (this._caveShade || 0)); for (const q of this.townCrowd?.listAll() || []) if (near(q.x, q.z, 42)) S.add(q.x, q.y, q.z, q.kid ? 0.25 : 0.33, q.kid ? 1.15 : 1.65, k);
    for (const q of this.disc?.herd?.live || []) if (near(q.x, q.z, 50)) S.add(q.x, q.y, q.z, q.K.r * q.s, q.K.h * q.s * 0.8, k, G);
    S.end();
  }

  _evaluateDummyHits(reach, mult, { isSkill = false, heavy = false, skillColor = '#fde047', glyph = 'lens', glyphParam = 0, glyphScale = 2.6, bonusShell = 1.0 } = {}) {
    this._hitProps=!!this.disc?.breakables?.strike(this.playerPos, this.playerYaw, reach);
    if (!this.trainingDummies?.dummies) return 0;
    const wep = WEAPONS[this.state.weaponId] || WEAPONS.hammer;
    const fwdX = Math.sin(this.playerYaw), fwdZ = Math.cos(this.playerYaw);
    let hits = 0;
    for (let i = 0; i < this.trainingDummies.dummies.length; i++) {
      const dm = this.trainingDummies.dummies[i];
      if (Math.abs(dm.y - this.playerPos.y) > 3.2) continue;
      const toX = dm.x - this.playerPos.x;
      const toZ = dm.z - this.playerPos.z;
      const dist = Math.hypot(toX, toZ);
      if (dist > reach) continue;
      const dot = dist > 0.1 ? (toX * fwdX + toZ * fwdZ) / dist : 1;
      if (dot < -0.25) continue;

      let dmg = Math.round(this._weaponDamage(wep) * mult);
      if (this.switchBuffTimer > 0 || this.counterBuffTimer > 0) dmg = Math.round(dmg * 1.35);
      if (dm.armored) dmg = Math.round(dmg * wep.shellBonus * bonusShell);
      if (this.statsSys) dmg = Math.round(dmg * this.statsSys.durabilityDamageMult(this.state.durability));
      const isCrit = Math.random() < (isSkill ? 0.28 : 0.12);
      if (isCrit) dmg = Math.round(dmg * 1.35);

      hits++;
      this.trainingDummies.hitDummy(dm, fwdX, fwdZ, heavy);
      this._registerComboHit(dmg);
      const colInt = parseInt(String(skillColor).replace('#', ''), 16) || wep.trailHex;
      const skillId = this.activeSkillTimeline?.skill?.id || null;
      const skFx = skillId ? WORLD_SKILL_FX[skillId] : null;
      const hitPt = this.worldAttackFx?.onHit({
        playerPos: this.playerPos,
        playerYaw: this.playerYaw,
        targetPos: dm,
        targetRadius: 0.54,
        bladeY: this._lastBladeTipY,
        weaponId: this.state.weaponId,
        colorHex: colInt,
        skillId,
        heavy,
        armored: !!dm.armored,
        isBreak: !!dm.armored && this.state.weaponId === 'hammer'
      });
      this._tmpGlyphPos.set(hitPt ? hitPt.x : dm.x, hitPt ? hitPt.y : (dm.y + 1.15), hitPt ? hitPt.z : dm.z);
      this._tmpGlyphDir.set(fwdX, 0, fwdZ);
      if (hasSign(glyph)) {
        const scMul = skFx ? skFx.glyphScale : 0.74;
        this._spawnSign(glyph, this._tmpGlyphPos, this._tmpGlyphDir, colInt, glyphScale * scMul, glyphParam);
      }
      this._spawnFloatingText(
        dm.x, dm.y + 2.25 + (hits - 1) * 0.25, dm.z,
        `${dmg}${isCrit ? '!' : ''}${dm.armored && wep.dmgType === 'blunt' ? say(' 破殼!', ' BREAK!') : ''}`,
        isCrit ? '#7deaff' : skillColor
      );
      this.audio.playHit(dm.armored && wep.dmgType !== 'blunt',contact(this,dm));
    }
    return hits;
  }

  triggerSwordSkill(slotOrId, { ignoreCooldown = false, ignoreBurst = false } = {}) {
    if (!this.started || this.paused || this.ridingCage || this.burst.cutting) return false;
    const equipped = this.state.equippedSkills || DEFAULT_EQUIPPED_SKILLS;
    const skill = SWORD_SKILL_MAP[slotOrId] || SWORD_SKILL_MAP[equipped[slotOrId]];
    if (!skill) return false;

    const slot = skill.slot;
    const skLabel = say(skill.name, skill.en);
    if (!ignoreCooldown && (this.skillCooldowns[slot] || 0) > 0.01) {
      this.cb.onToast?.(say(`⏱ ${skill.name} 冷卻中（尚餘 ${this.skillCooldowns[slot].toFixed(1)} 秒）`, `⏱ ${skLabel} cooling down (${this.skillCooldowns[slot].toFixed(1)}s left)`), 'info');
      return false;
    }
    if (!ignoreBurst && skill.burstCost && this.burstEnergy < skill.burstCost) {
      this.cb.onToast?.(say(`⚡ 爆氣值不足（${Math.round(this.burstEnergy)}% / ${skill.burstCost}%）`, `⚡ Burst gauge too low (${Math.round(this.burstEnergy)}% / ${skill.burstCost}%)`), 'warn');
      return false;
    }

    if (this.currentSurface.safe && slot !== 'guard' && !this._hasNearbyTrainingDummy(6.8)) {
      for (let i = 0; i < this.npcs.length; i++) {
        const n = this.npcs[i];
        const d = Math.hypot(n.def.x - this.playerPos.x, n.def.z - this.playerPos.z);
        if (d < 4.8 && Math.abs(n.y - this.playerPos.y) < 3.0) {
          if (this.hexBarrierMesh) {
            this.hexBarrierMesh.position.set(n.def.x, n.y + 1.05, n.def.z);
            this.hexBarrierMesh.visible = true;
            this._hexBarrierTimer = 0.65;
          }
          this.vfxPool?.spawnSparks(n.def.x, n.y + 1.15, n.def.z, 26, 0xc084fc, 0.9);
          this.audio.playSafeZoneBarrier?.();
          this._spawnFloatingText(n.def.x, n.y + 2.35, n.def.z, say('SAFE ZONE · 防犯罪護盾', 'SAFE ZONE · Anti-Crime Barrier'), '#d8b4fe');
          return false;
        }
      }
    }

    if (slot === 'guard') {
      this.skillCooldowns.guard = skill.cd;
      this.guardTimer = skill.holdSec || 0.75;
      this.guardParryWindow = skill.parryWindow || 0.26;
      this.playerAvatar?.playAction?.('Parry', { fadeIn: 0.05, duration: this.guardTimer, loop: false });
      this._tmpGlyphPos.set(this.playerPos.x + Math.sin(this.playerYaw) * 0.9, this.playerPos.y + 1.15, this.playerPos.z + Math.cos(this.playerYaw) * 0.9);
      this._tmpGlyphDir.set(Math.sin(this.playerYaw), 0, Math.cos(this.playerYaw));
      this.combatFx?.spawnGlyph('hex', this._tmpGlyphPos, this._tmpGlyphDir, 0xffd27a, 2.2, 0);
      this.audio.playUiPing?.(720);
      this.cb.onSkillCallout?.(skLabel, skill.color);
      this._emitHud();
      return true;
    }

    if (this.statsSys && this.staminaState && this.derivedStats) {
      const spRes = this.statsSys.trySpend(this.staminaState, 'skill', this.derivedStats, { hits: Math.max(1, skill.hits.length) });
      if (!spRes.ok && !ignoreCooldown) {
        this.cb.onToast?.(say(`⚡ 體力不足，無法發動 ${skill.name}`, `⚡ Not enough stamina for ${skLabel}`), 'warn');
        return false;
      }
      if (spRes.ok) this.staminaState = spRes.state;
    }

    if (skill.burstCost) this.burstEnergy = Math.max(0, this.burstEnergy - skill.burstCost);
    else if (skill.burstGain) this.burstEnergy = Math.min(100, this.burstEnergy + skill.burstGain);

    if (slot === 'burst' && this.camMode === 'third') {
      this._faceNearestCombatTarget(8.5);
      this.playerAvatar?.playAction?.('SkillCharge', { fadeIn: 0.08, duration: 1.2, loop: false });
      this.burst.start(skill, skill.color);
      this.audio.playSwitchDash?.();
      this._emitHud();
      return true; // _releaseSkill follows when the cut-in ends
    }
    return this._releaseSkill(skill);
  }

  /** The blow itself, after the checks and (for a burst) the cut-in. */
  _releaseSkill(skill) {
    const slot = skill.slot;
    this.skillCooldowns[slot] = skill.cd;
    this.skillCd = skill.cd;
    this.attackCd = 0.28;
    this._faceNearestCombatTarget(Math.max(8.5, (WEAPONS[this.state.weaponId]?.range || 4.0) + (skill.reachBonus || 2.0) + 2.5));

    const firstHit = skill.hits[0];
    if (firstHit?.chargeClip) {
      this.playerAvatar?.playAction?.(firstHit.chargeClip, { fadeIn: 0.05, duration: Math.max(0.16, firstHit.at), loop: false });
    } else if (firstHit?.clip) {
      this.playerAvatar?.playAction?.(firstHit.clip, { fadeIn: 0.05, duration: 0.42, loop: false });
    }

    const totalEnd = (skill.hits.at(-1)?.at || 0.35) + 0.34;
    this._trailColorHex = skill.colorHex || 0x5ab8ff;
    this.attackAnim = totalEnd;
    this.activeSkillTimeline = {
      skill,
      elapsed: 0,
      endAt: totalEnd,
      fired: skill.hits.map(() => false)
    };
    this.combatPhase = 'active';
    this.combatPhaseTimer = 0;

    if (skill.wake) {
      this.worldAttackFx?.onSkillWake({
        x: this.playerPos.x, y: this.playerPos.y, z: this.playerPos.z,
        waterY: this.waterY, yaw: this.playerYaw,
        colorHex: this._trailColorHex, skillId: skill.id, hitIdx: 0, isFinal: false
      });
    }

    this.audio.playCharge();
    this.cb.onSkillCallout?.(say(skill.name, skill.en), skill.color);
    this._emitHud();
    return true;
  }

  _tickCombatTimers(dt) {
    for (const slot of ['dash', 'main', 'guard', 'burst']) {
      if (this.skillCooldowns[slot] > 0) this.skillCooldowns[slot] = Math.max(0, this.skillCooldowns[slot] - dt);
    }
    if (this.guardTimer > 0) this.guardTimer = Math.max(0, this.guardTimer - dt);
    if (this.guardParryWindow > 0) this.guardParryWindow = Math.max(0, this.guardParryWindow - dt);
    if (this.comboResetTimer > 0) {
      this.comboResetTimer -= dt;
      if (this.comboResetTimer <= 0) {
        this.comboHits = 0;
        this.comboTotalDmg = 0;
      }
    }
  }

  _updateSwordSkillTimeline(dt) {
    const tl = this.activeSkillTimeline;
    if (!tl) return;
    tl.elapsed += dt;
    const sk = tl.skill;
    const wep = WEAPONS[this.state.weaponId] || WEAPONS.hammer;
    const fwdX = Math.sin(this.playerYaw), fwdZ = Math.cos(this.playerYaw);

    for (let i = 0; i < sk.hits.length; i++) {
      if (tl.fired[i]) continue;
      const h = sk.hits[i];
      if (tl.elapsed >= h.at) {
        tl.fired[i] = true;
        if (h.clip) {
          this.playerAvatar?.playAction?.(h.clip, { fadeIn: 0.04, duration: 0.36, loop: false });
        }
        this._tmpGlyphDir.set(fwdX, 0, fwdZ);
        if (sk.id === 'meteor_break') {
          this.worldAttackFx?.onSkillWake({
            x: this.playerPos.x, y: this.playerPos.y, z: this.playerPos.z,
            waterY: this.waterY, yaw: this.playerYaw,
            colorHex: this._trailColorHex, skillId: sk.id,
            hitIdx: i, isFinal: i === sk.hits.length - 1
          });
        }

        const reach = wep.range + (sk.reachBonus || 2.0) + 0.9;
        const dummyHits = this._evaluateDummyHits(reach, h.mult, {
          isSkill: true,
          heavy: !!sk.heavy,
          skillColor: sk.color,
          glyph: h.glyph || 'lens',
          glyphParam: h.param ?? h.rot ?? 0,
          glyphScale: h.scale || 2.8,
          bonusShell: sk.bonusShell || 1.0
        });

        let mobHits = 0;
        for (let mi = 0; mi < this.monsters.length; mi++) {
          const m = this.monsters[mi];
          if (!m.alive || !m.mesh.visible) continue;
          const toX = m.pos.x - this.playerPos.x, toZ = m.pos.z - this.playerPos.z;
          const dist = Math.hypot(toX, toZ);
          if (dist > reach) continue;
          const dot = dist > 0.1 ? (toX * fwdX + toZ * fwdZ) / dist : 1;
          if (dot < -0.25) continue;

          let dmg = Math.round(this._weaponDamage(wep) * h.mult);
          let note = '';
          let isClash = false;
          if (m.isWindingUp) {
            isClash = true; m.isWindingUp = false; m.windupTimer = 0; m.atkTimer = 2.8;
            this.attackTokenPool.releaseToken(m.idx);
            dmg = Math.round(dmg * 1.40);
            note = say('彈反破招!', 'CLASH PARRY!');
          }
          if (this.switchBuffTimer > 0 || this.counterBuffTimer > 0) dmg = Math.round(dmg * 1.35);
          if (m.def.armored) dmg = Math.round(dmg * wep.shellBonus * (sk.bonusShell || 1.0));
          if (this.statsSys) dmg = Math.round(dmg * this.statsSys.durabilityDamageMult(this.state.durability));
          m.hp -= dmg;
          m.hitFlash = 0.24;
          mobHits++;
          this._registerComboHit(dmg);
          const hitPt = this.worldAttackFx?.onHit({
            playerPos: this.playerPos,
            playerYaw: this.playerYaw,
            targetPos: m.pos,
            targetRadius: m.def.radius || 0.72,
            bladeY: this._lastBladeTipY,
            weaponId: this.state.weaponId,
            colorHex: isClash ? 0xfde047 : this._trailColorHex,
            skillId: sk.id,
            heavy: !!sk.heavy,
            armored: !!m.def.armored,
            isBreak: !!m.def.armored && this.state.weaponId === 'hammer',
            isClash
          });
          this._tmpGlyphPos.set(hitPt ? hitPt.x : m.pos.x, hitPt ? hitPt.y : (m.pos.y + 1.15), hitPt ? hitPt.z : m.pos.z);
          if (hasSign(h.glyph)) {
            const scMul = WORLD_SKILL_FX[sk.id]?.glyphScale ?? 0.74;
            this._spawnSign(h.glyph, this._tmpGlyphPos, this._tmpGlyphDir, this._trailColorHex, (h.scale || 2.8) * scMul, h.param ?? h.rot ?? 0);
          }
          this._spawnFloatingText(m.pos.x, m.pos.y + 2.25 + i * 0.18, m.pos.z, `${dmg} ${note}`.trim(), isClash ? '#7deaff' : sk.color);
          if(isClash) this.audio.playParryClash?.(contact(this,m.pos));
          else if(!(dot<.17 || dist>reach*.93) || !detail(this.audio,'graze',contact(this,m.pos))) this.audio.playHit(m.def.armored && wep.dmgType !== 'blunt',contact(this,m.pos));
          if(this.state.durability<25) detail(this.audio,'worn');
          if (m.hp <= 0) this._killMonster(m);
        }

        if (!dummyHits && !mobHits && !this._hitProps) swingSurface(this,reach);
        if (dummyHits === 0 && mobHits === 0 && hasSign(h.glyph)) {
          const scMul = WORLD_SKILL_FX[sk.id]?.glyphScale ?? 0.74;
          this._tmpGlyphPos.set(this.playerPos.x + fwdX * 1.9, this.playerPos.y + 1.15, this.playerPos.z + fwdZ * 1.9);
          this._spawnSign(h.glyph, this._tmpGlyphPos, this._tmpGlyphDir, this._trailColorHex, (h.scale || 2.8) * scMul, h.param ?? h.rot ?? 0);
        }
        if (dummyHits > 0 || mobHits > 0) {
          const last = i === sk.hits.length - 1;
          this._land({ last, skill: true, burst: last && sk.slot === 'burst' });
          if (sk.slot === 'burst') this.burst.hit(last);
        }
        this.audio.playSlash(true, this.state.weaponId, i, i === sk.hits.length - 1);
        this._emitHud();
      }
    }

    if (tl.elapsed >= tl.endAt) {
      if (sk.slot === 'burst') this.burst.end();
      this.activeSkillTimeline = null;
      this.combatPhase = 'idle';
      this.combatFx?.endTrail();
      this._emitHud();
    }
  }

  performAttack(isSkill = false) {
    if (!this.started || this.paused || this.ridingCage || this.burst.cutting) return;
    if (isSkill) {
      this.triggerSwordSkill('main');
      return;
    }

    if (this.combatPhase !== 'idle' || this.attackCd > 0) {
      if (this.attackCd <= 0.14 || this.combatPhase === 'recovery' || this.combatPhase === 'post_motion_delay') {
        this.bufferedInput = { isSkill: false, expiresAt: this.elapsed + 0.12 };
      }
      return;
    }

    if (this.currentSurface.safe && !this._hasNearbyTrainingDummy(6.8)) {
      for (let i = 0; i < this.npcs.length; i++) {
        const n = this.npcs[i];
        const d = Math.hypot(n.def.x - this.playerPos.x, n.def.z - this.playerPos.z);
        if (d < 4.8 && Math.abs(n.y - this.playerPos.y) < 3.0) {
          this.attackCd = 0.42;
          this.attackAnim = 0.22;
          if (this.hexBarrierMesh) {
            this.hexBarrierMesh.position.set(n.def.x, n.y + 1.05, n.def.z);
            this.hexBarrierMesh.visible = true;
            this._hexBarrierTimer = 0.65;
          }
          this.vfxPool?.spawnSparks(n.def.x, n.y + 1.15, n.def.z, 26, 0xc084fc, 0.9);
          this.audio.playSafeZoneBarrier?.();
          this.feel.emit('guard');
          this._spawnFloatingText(n.def.x, n.y + 2.35, n.def.z, say('SAFE ZONE · 防犯罪護盾', 'SAFE ZONE · Anti-Crime Barrier'), '#d8b4fe');
          return;
        }
      }
    }

    const wep = WEAPONS[this.state.weaponId] || WEAPONS.hammer;
    this.attackCd = wep.cooldown;
    this.attackAnim = 0.30;
    this._trailColorHex = wep.trailHex;
    this.comboStep = (this.comboStep + 1) % 3;
    if (this.playerAvatar?.playAction) {
      const actClip = ['Slash1', 'Slash2', 'Slash3'][this.comboStep];
      this.playerAvatar.playAction(actClip, { fadeIn: 0.05, duration: 0.34, loop: false });
    }

    this.combatPhase = 'startup';
    this.combatPhaseTimer = 0;
    this._hitMonstersThisSwing.clear();
    this._surfaceTested=false;
    this.activeSkillSpec = {
      isSkill: false,
      wep,
      startupSec: 0.045,
      activeSec: 0.11,
      recoverySec: 0.14,
      postMotionDelaySec: 0.0,
      lungeSpeed: 3.4
    };

    this._lightArc = this.state.weaponId === 'rapier' ? null : WORLD_LIGHT_ARCS[this.comboStep % 3];
    this.combatFx?.endTrail();
    this.worldAttackFx?.onLightAccent({
      x: this.playerPos.x, y: this.playerPos.y, z: this.playerPos.z,
      waterY: this.waterY, yaw: this.playerYaw,
      weaponId: this.state.weaponId, comboStep: this.comboStep
    });
    this.audio.playSlash(false, this.state.weaponId);

    this._faceNearestCombatTarget(Math.max(7.0, wep.range + 2.0));
    if (this.state.weaponId === 'rapier') {
      this._tmpGlyphPos.set(this.playerPos.x + Math.sin(this.playerYaw) * 2.6, this.playerPos.y + 1.3, this.playerPos.z + Math.cos(this.playerYaw) * 2.6);
      this._spawnSign('beam', this._tmpGlyphPos, null, wep.trailHex);
    }
  }

  /** Evaluates active-frame hit detection once per monster per swing (Zero-GC, Hitstop + Sparks + Clash Parry) */
  _evaluateActiveSwingHits(spec) {
    const { isSkill, wep } = spec;
    const fwd = this._tmpFwd.set(Math.sin(this.playerYaw), 0, Math.cos(this.playerYaw));
    let hitAny = false;

    for (let i = 0; i < this.monsters.length; i++) {
      const m = this.monsters[i];
      if (!m.alive || !m.mesh.visible || this._hitMonstersThisSwing.has(m.idx)) continue;
      const toM = this._tmpToM.subVectors(m.pos, this.playerPos);
      const dist = Math.hypot(toM.x, toM.z);
      if (dist > wep.range + (isSkill ? 1.8 : 0.85)) continue;
      const dot = dist > 0.1 ? (toM.x * fwd.x + toM.z * fwd.z) / dist : 1;
      if (dot < -0.15) continue;

      this._hitMonstersThisSwing.add(m.idx);
      hitAny = true;
      let dmg = Math.round(this._weaponDamage(wep, isSkill ? 'skillDmg' : 'baseDmg'));
      this._registerComboHit(dmg);
      this.burstEnergy = Math.min(100, this.burstEnergy + 9);
      const lightGlyph = this.state.weaponId === 'rapier' ? 'beam' : 'lens';
      this._tmpGlyphDir.copy(fwd);
      let note = '';
      let isClashParry = false;

      // Interrupting a monster's 0.55s crimson windup triggers a Clash Parry!
      if (m.isWindingUp) {
        isClashParry = true;
        m.isWindingUp = false;
        m.windupTimer = 0;
        m.atkTimer = 2.8;
        this.attackTokenPool.releaseToken(m.idx);
        dmg = Math.round(dmg * 1.40);
        note = say('彈反破招!', 'CLASH PARRY!');
      }

      // Switch! or Perfect Dodge Counter flank multiplier (+35%)
      if (this.switchBuffTimer > 0 || this.counterBuffTimer > 0) {
        dmg = Math.round(dmg * 1.35);
        if (!note) note = this.switchBuffTimer > 0 ? 'SWITCH ×1.35!' : say('反擊!', 'COUNTER!');
      }

      // Physical Damage-Type vs Armor Shell Mechanics (canon!)
      if (m.def.armored) {
        dmg = Math.round(dmg * wep.shellBonus);
        if (wep.dmgType === 'blunt') note = note ? `${note} ${say('破殼!', 'BREAK!')}` : say('破殼!', 'BREAK!');
        else if (wep.dmgType === 'slash' && !wep.antiRust && !isClashParry) note = say('硬甲減傷', 'ARMORED');
      }
      // Sluice Armored Guard frontal dual-claw shield block!
      if (m.def.shieldFront && !m.flushed && !isSkill && !isClashParry) {
        const mobFwd = this._tmpMobFwd.set(Math.sin(m.mesh.rotation.y), 0, Math.cos(m.mesh.rotation.y));
        const invD = dist > 0.001 ? 1 / dist : 0;
        const facingPlayer = mobFwd.x * (-toM.x * invD) + mobFwd.z * (-toM.z * invD);
        if (facingPlayer > 0.35) {
          dmg = Math.round(dmg * 0.35);
          note = say('正面雙螯格擋! 請繞側或用劍技', 'BLOCKED! Flank or use a Skill');
        }
      }
      // Low weapon durability penalty (S16 shared stats-core + LEGACY_PROFILES.floor015)
      if (this.statsSys) {
        dmg = Math.round(dmg * this.statsSys.durabilityDamageMult(this.state.durability));
      } else if (this.state.durability < 25) {
        dmg = Math.round(dmg * 0.72);
      }

      m.hp -= dmg;
      m.hitFlash = 0.24;

      // Hitstop (48–68ms) + Directional Shake + Physical SoA Sparks!
      const heavyImpact = isSkill || isClashParry || wep.dmgType === 'blunt';
      this._land({ crit: isClashParry, heavy: isSkill });
      const sparkHex = isClashParry ? 0xfde047 : (heavyImpact ? wep.trailHex : 0xffb347);
      const hitPt = this.worldAttackFx?.onHit({
        playerPos: this.playerPos,
        playerYaw: this.playerYaw,
        targetPos: m.pos,
        targetRadius: m.def.radius || 0.72,
        bladeY: this._lastBladeTipY,
        weaponId: this.state.weaponId,
        colorHex: sparkHex,
        heavy: heavyImpact,
        armored: !!m.def.armored,
        isBreak: !!m.def.armored && this.state.weaponId === 'hammer',
        isClash: isClashParry
      });
      this._tmpGlyphPos.set(hitPt ? hitPt.x : m.pos.x, hitPt ? hitPt.y : (m.pos.y + 1.15), hitPt ? hitPt.z : m.pos.z);
      if (hasSign(lightGlyph)) this._spawnSign(lightGlyph, this._tmpGlyphPos, this._tmpGlyphDir, wep.trailHex, 1.58, (this.comboStep - 1) * 0.65);

      if (isClashParry) this.audio.playParryClash?.(contact(this,m.pos));
      else if (!(dot<.17 || dist>(wep.range+(isSkill ? 1.8 : .85))*.93) || !detail(this.audio,'graze',contact(this,m.pos))) this.audio.playHit(m.def.armored && wep.dmgType !== 'blunt',contact(this,m.pos));
      if(this.state.durability<25) detail(this.audio,'worn');

      this._spawnFloatingText(
        m.pos.x, m.pos.y + 2.25, m.pos.z,
        `${dmg} ${note}`.trim(),
        isClashParry ? '#7deaff' : (isSkill ? '#fde047' : '#ff8a80')
      );

      // Weapon salt-corrosion durability wear (1.20x in salty/wet zones without oil! via S16 legacy adapter)
      const salty = !this.currentSurface.safe;
      const protectedOil = this.state.oilTimerMin > 0 || wep.antiRust;
      const wear = salty && !protectedOil ? 1.45 : 0.45;
      if (this.statsSys) {
        this.state.durability = this.statsSys.wearDurabilityPct(this.state.durability, wear);
      } else {
        this.state.durability = Math.max(5, +(this.state.durability - wear).toFixed(1));
      }

      if (m.hp <= 0) {
        this._killMonster(m);
      }
    }
    if (!this._hitMonstersThisSwing.has('__dummies__')) {
      const dHits = this._evaluateDummyHits(wep.range + 0.85, 1.0, {
        isSkill: false,
        heavy: wep.dmgType === 'blunt',
        skillColor: '#' + wep.trailHex.toString(16).padStart(6, '0'),
        glyph: this.state.weaponId === 'rapier' ? 'beam' : 'lens',
        glyphParam: (this.comboStep - 1) * 0.65,
        glyphScale: this.state.weaponId === 'rapier' ? 1.8 : 2.1
      });
      if (!dHits && !this._hitMonstersThisSwing.size && !this._hitProps && !this._surfaceTested) {
        swingSurface(this,wep.range+.85);
        this._surfaceTested=true;
      }
      if (dHits > 0) {
        this._hitMonstersThisSwing.add('__dummies__');
        hitAny = true;
        this.burstEnergy = Math.min(100, this.burstEnergy + 9);
        this._land({});
      }
    }
    if (hitAny) this._emitHud();
  }

  /**
   * SAO Signature Ritual #11: Switch! Ally Phantom Follow-up (Key Q)
   * Best triggered during Sword Skill `post_motion_delay` — cancels delay, unleashes 3 cyan afterimages,
   * deals bonus stagger strike, and activates a 2.5s 1.35x flank damage window!
   */
  triggerSwitch() {
    if (!this.started || this.paused || this.ridingCage || this.burst.cutting) return;
    if (this.switchCd > 0) {
      this.cb.onToast?.(say(`⏱ Switch! 冷卻中（尚餘 ${this.switchCd.toFixed(1)} 秒）`, `⏱ Switch! cooling down (${this.switchCd.toFixed(1)}s left)`), 'info');
      return;
    }
    // Find nearest living monster within 14m
    let target = null;
    let bestD = 14.0;
    for (let i = 0; i < this.monsters.length; i++) {
      const m = this.monsters[i];
      if (!m.alive || !m.mesh.visible) continue;
      const d = Math.hypot(m.pos.x - this.playerPos.x, m.pos.z - this.playerPos.z);
      if (d < bestD && Math.abs(m.pos.y - this.playerPos.y) < 5.0) {
        bestD = d;
        target = m;
      }
    }
    if (!target) {
      this.cb.onToast?.(say('⚡ 附近 14m 內無敵對目標可執行 Switch! 連攜。', '⚡ No hostile target within 14m to trigger Switch!'), 'info');
      return;
    }

    const perfectWindow = this.combatPhase === 'post_motion_delay';
    this.switchCd = 7.5;
    this.switchBuffTimer = 2.5;
    this.playerAvatar?.playAction?.('SwitchCall', { fadeIn: 0.08, duration: 0.5 });
    if (perfectWindow) {
      // Cancel post-motion delay cleanly!
      this.combatPhase = 'idle';
      this.activeSkillSpec = null;
      this.attackCd = 0;
    }

    // Spawn 3 cyan-white phantom afterimages streaking from player flank across target
    for (let i = 0; i < this._switchPhantoms.length; i++) {
      const ph = this._switchPhantoms[i];
      const frac = 0.35 + i * 0.32;
      const px = THREE.MathUtils.lerp(this.playerPos.x, target.pos.x, frac) + (i - 1) * 0.55;
      const pz = THREE.MathUtils.lerp(this.playerPos.z, target.pos.z, frac) + (1 - i) * 0.45;
      const py = getFloor15WalkableHeight(px, pz) + 0.85;
      ph.mesh.position.set(px, py, pz);
      ph.mesh.visible = true;
      ph.life = ph.maxLife - i * 0.06;
    }

    const wep = WEAPONS[this.state.weaponId] || WEAPONS.hammer;
    const bonusDmg = Math.round(this._weaponDamage(wep) * (perfectWindow ? 1.95 : 1.35));
    target.hp -= bonusDmg;
    target.hitFlash = 0.30;
    target.isWindingUp = false;
    target.windupTimer = 0;
    this.attackTokenPool.releaseToken(target.idx);

    this._land({ heavy: true });
    this.vfxPool?.spawnSparks(target.pos.x, target.pos.y + 1.2, target.pos.z, 46, 0x38bdf8, 1.25);
    this.audio.playSwitchDash?.();
    this._spawnFloatingText(target.pos.x, target.pos.y + 2.5, target.pos.z, `SWITCH! ${bonusDmg}`, '#7deaff');
    this.cb.onToast?.(
      perfectWindow
        ? say('⚔️ PERFECT SWITCH! 取消劍技硬直並觸發 2.5 秒側翼 1.35× 增傷窗！', '⚔️ PERFECT SWITCH! Post-motion delay canceled · +35% flank damage for 2.5s!')
        : say('⚔️ SWITCH! 夥伴殘影突襲支援（2.5 秒側翼 1.35× 增傷）！', '⚔️ SWITCH! Ally phantom strike · +35% flank damage for 2.5s!'),
      'skill'
    );
    if (target.hp <= 0) this._killMonster(target);
    this._emitHud();
  }

  /** 擊破怪物與完成支線共用的經驗結算；一次拿很多經驗時可連升數級 */
  /** Good news shows on the hero's face too. */
  celebrate() {
    this.audio.playQuestComplete();
    this.playerAvatar?.smile?.(2.2);
  }

  gainExp(n) {
    const s = this.state;
    s.exp += n;
    let up = false;
    while (s.lv < 150 && s.exp >= s.expNext) {
      s.lv += 1;
      s.exp -= s.expNext;
      s.expNext = worldExpNeed(s.lv);
      s.hpMax += 45;
      up = true;
    }
    if (s.lv >= 150) s.exp = 0;
    if (!up) return;
    s.hp = s.hpMax;
    this.playerAvatar?.smile?.();
    this.cb.onToast?.(say(`✨ LEVEL UP！達到 Lv.${s.lv}（HP 全滿）`, `✨ LEVEL UP! Reached Lv.${s.lv} (HP fully restored)`), 'good');
  }

  _killMonster(m) {
    if (!m.alive) return;
    m.alive = false;
    m.isWindingUp = false;
    m.windupTimer = 0;
    this.attackTokenPool.releaseToken(m.idx);
    m.mesh.visible = false;
    m.respawnTimer = 42;
    this.audio.playShatter();
    this._spawnShatterBurst(m.pos);

    // Quest Progress Hooks!
    // 1. Salt Convoy Branch A (Canyon Convoy Escort kills)
    if (this.state.quests.salt_convoy.status === 'active' && this.state.quests.salt_convoy.choice === 'A' &&
        (m.def.id === 'brine_hermit' || m.def.id === 'hollow_lobster')) {
      this.state.quests.salt_convoy.canyonKills = (this.state.quests.salt_convoy.canyonKills || 0) + 1;
      if (this.state.quests.salt_convoy.canyonKills >= 3) {
        this.cb.onToast?.(say(
          '📜 《鹽道渡口的第一班籠》底谷清道完成！請回報東岸托比亞斯。',
          '📜 "First Cage Across the Salt Crossing": canyon cleared! Report back to Tobias in Saltledge.'
        ), 'good');
      }
    }
    // 2. Lotti's Quest Central Niche Branch A (Clear Hermit Crabs by Force!)
    if (m.nicheCentral && this.state.quests.tide_niche_keeper.status === 'active' && !this.state.quests.tide_niche_keeper.centralResolved) {
      const remaining = this.monsters.filter(x => x.nicheCentral && x.alive).length;
      if (remaining === 0) {
        this.state.quests.tide_niche_keeper.centralResolved = 'force';
        this.state.world_flags.flag_f015_central_niche_cleared_by_force = true;
        this.state.materials.salt_shell_shard = (this.state.materials.salt_shell_shard || 0) + 3;
        this.cb.onToast?.(say(
          '🪜 已以劍技清除中央避潮石龕蟹群（分支 A）！獲得結晶鹽甲片 ×3，請向洛緹回報。',
          '🪜 Cleared the Central Shelter Niche crabs by force (Branch A)! Gained Crystal Salt Shell ×3—report back to Lotti.'
        ), 'good');
      }
    }
    // 3. Quench-Vault Guardian Killed (Branch A — cracked lower stele!)
    if (m.vaultGuard && this.state.quests.quench_seal.status === 'active' && !this.state.quests.quench_seal.rubbed) {
      this.state.quests.quench_seal.choice = 'A';
      this.state.materials.weathered_steel_ore = (this.state.materials.weathered_steel_ore || 0) + 3;
      this.cb.onToast?.(say(
        '🔨 激戰擊破巨螯蝦獲得精鋼碎塊 ×3！但石碑下方三分之一刻字已震裂，現在可上前拓印殘文。',
        '🔨 Defeated the vault guardian for Weathered Steel Ore ×3, but the battle cracked the lower stele! You can still rub the upper lines.'
      ), 'warn');
    }

    m.rewardPending = true;
    settleWorldField(this.state, m.rewardLife).then(receipt => {
      m.rewardPending = false;
      if (receipt.ok) m.respawnTimer = (fieldRewards.life(m.rewardSpawn, m.def.id)?.wait ?? 0) / 1000;
      this.cb.onFieldReward?.(receipt, m.def);
      if (receipt.growth?.level > receipt.growth?.fromLevel) this.playerAvatar?.smile?.();
      this._emitHud();
    });
  }

  /* ==========================================================================
   * INTERACTION DISPATCHER (S14 createInteractTargets + S08 world.interact)
   * ========================================================================== */
  triggerInteract(targetId = undefined) {
    if (this.paused) return 'rejected';
    const resolvedTarget = targetId ?? this.interactTargets.getInteractTarget();
    if (!resolvedTarget) return 'rejected';
    return this.interactTargets.dispatch({
      id: 'world.interact',
      phase: 'fire',
      target: resolvedTarget,
      time: performance.now()
    });
  }

  _findDockedCage(side) {
    const wantState = side === 'west' ? 'docked_west' : 'docked_east';
    const cages = this.animRefs?.cages || [];
    for (let i = 0; i < cages.length; i++) {
      const c = cages[i];
      if (c.userData.dockState === wantState) return c;
      if (side === 'west' && c.userData.t <= 0.025) return c;
      if (side === 'east' && c.userData.t >= 0.975) return c;
    }
    return null;
  }

  _getMinCageEtaSec(side) {
    const cages = this.animRefs?.cages || [];
    let best = Infinity;
    for (let i = 0; i < cages.length; i++) {
      const eta = side === 'west' ? cages[i].userData.etaWestSec : cages[i].userData.etaEastSec;
      if (Number.isFinite(eta) && eta < best) best = eta;
    }
    return best;
  }

  _boardCableCage(cage, side) {
    const weather = WEATHERS[this.weatherIdx];
    const maxWind = this.state.world_flags.flag_f015_cableway_reinforced ? 16.0 : 14.0;
    if (weather.wind > maxWind) {
      this.waitingForCage = null;
      this.cb.onToast?.(say(
        `🚩 瑪爾塔拉下停駛紅旗！目前陣風 ${weather.wind.toFixed(1)} m/s 超過 ${maxWind} m/s 安全紅線！${this._calmHint(maxWind)}`,
        `🚩 Marta ran up the red flag! Crosswind ${weather.wind.toFixed(1)} m/s exceeds the ${maxWind} m/s safety limit!${this._calmHint(maxWind)}`
      ), 'warn');
      return false;
    }
    const fare = this.state.freeCablePass ? 0 : 15;
    if (this.state.col < fare) {
      this.waitingForCage = null;
      this.cb.onToast?.(say('珂爾不足（單程票價 15 Col）！', 'Not enough Col (15 Col one-way fare)!'), 'warn');
      return false;
    }
    this.state.col -= fare;
    this.waitingForCage = null;
    this.ridingCage = {
      cage,
      side,
      destSide: side === 'west' ? 'east' : 'west',
      departed: false
    };
    this.playerPos.copy(cage.position);
    this.playerVel.set(0, 0, 0);
    this.playerGroup.position.copy(this.playerPos);
    this.playerAvatar?.setForm?.('relaxed', { animate: false });
    this.audio.playCableWinch(this.state.world_flags.flag_f015_cableway_reinforced);
    this.cb.onToast?.(say(
      `🚠 已登上高空懸索吊籠橫渡潮汐鹽峽（實走 116m / 全層設定 650m）${fare === 0 ? '（瑪爾塔終身免票！）' : '（支付 15 Col）'}`,
      `🚠 Crossing the salt fjord by cable-cage (116m playable / 650m lore span)${fare === 0 ? ' (Free lifetime pass!)' : ' (15 Col paid)'}`
    ), 'info');
    persistState(this.state);
    this._emitHud();
    return true;
  }

  requestCablewayFromDialog(side = 'west') {
    const stId = side === 'east' ? 'cable_e' : 'cable_w';
    const it = this.interactables.find((i) => i.id === stId);
    if (!it) return;
    if (Math.hypot(this.playerPos.x - it.x, this.playerPos.z - it.z) > 6.0) {
      const sy = getFloor15WalkableHeight(it.x, it.z);
      this.playerPos.set(it.x, sy, it.z);
      this.playerVel.set(0, 0, 0);
    }
    this._executeInteractable(it);
  }

  _isCliffBlocked(fromX, fromZ, toX, toZ, isAirborne = false) {
    const feet = this.playerPos.y;
    if (outside(toX, toZ) || outside(fromX, fromZ)) return this.disc.blocked(fromX, fromZ, toX, toZ, feet, isAirborne);
    if (solidAt(toX, toZ, feet) && !solidAt(fromX, fromZ, feet)) return true; // a model stands there
    if (this._insideCage(toX, toZ, feet) && !this._insideCage(fromX, fromZ, feet)) return true;
    const rawTo = getFloor15Height(toX, toZ);
    const deckTo = Math.max(deckHeightAt(toX, toZ, feet), deckAt(toX, toZ, feet));
    const stair = stairHeightAt(fromX, fromZ); // the rope along the cliff stairs holds, also in a jump
    if (isAirborne && feet > stair - 0.5 && feet < stair + 4 && Math.max(rawTo, deckTo) < stair - 3) return true;
    if (deckTo > rawTo - 0.3) return feet - deckTo > 1.2 && !isAirborne; // planks carry the step
    if (feet - rawTo > 0.9 && Math.max(deckHeightAt(fromX, fromZ, feet), deckAt(fromX, fromZ, feet)) > feet - 0.4) {
      // Rope rails: walk off a deck only where the ground is level; a jump may clear a low jetty.
      return !isAirborne || feet - rawTo > 4;
    }
    if (rawTo < feet + 0.5 && deckBlocksAt(toX, toZ, Math.max(feet, rawTo))) return true; // too low to pass under
    const dx = toX - fromX;
    const dz = toZ - fromZ;
    const stepLen = Math.hypot(dx, dz);
    if (stepLen < 1e-4) return false;
    if (isOnWalkableRamp(toX, toZ, 0.8)) {
      // Stairs and ramps are free to walk, the rock beside them is not.
      return Math.abs(getFloor15Height(fromX + (dx / stepLen) * 0.9, fromZ + (dz / stepLen) * 0.9) - feet) > 1.35 && !isAirborne;
    }
    const curY = getFloor15WalkableHeight(fromX, fromZ, feet);
    const nextY = getFloor15WalkableHeight(toX, toZ, feet);
    const ux = dx / stepLen;
    const uz = dz / stepLen;
    const probeY = getFloor15WalkableHeight(fromX + ux * 0.90, fromZ + uz * 0.90, feet);
    // Allow normal walkable architectural steps / dais curbs (<= 0.52m) without false cliff-wall snagging!
    const rawCurY = getFloor15Height(fromX, fromZ);
    const rawNextY = rawTo;
    const rawProbeY = getFloor15Height(fromX + ux * 0.90, fromZ + uz * 0.90);
    // True 2D central-difference terrain gradient catches sideways/diagonal walks onto sheer cliffs!
    const destRawGrad = Math.hypot(
      (getFloor15Height(toX + 0.75, toZ) - getFloor15Height(toX - 0.75, toZ)) / 1.5,
      (getFloor15Height(toX, toZ + 0.75) - getFloor15Height(toX, toZ - 0.75)) / 1.5
    );
    if (destRawGrad > 0.78) {
      const curRawGrad = Math.hypot(
        (getFloor15Height(fromX + 0.75, fromZ) - getFloor15Height(fromX - 0.75, fromZ)) / 1.5,
        (getFloor15Height(fromX, fromZ + 0.75) - getFloor15Height(fromX, fromZ - 0.75)) / 1.5
      );
      if (destRawGrad >= curRawGrad - 0.05) return true;
    }
    const dWalk = Math.abs(nextY - curY);
    const dRawStep = Math.abs(rawNextY - rawCurY);
    const rawStepSlope = dRawStep / Math.max(stepLen, 0.05);
    const rawProbeSlope = Math.abs(rawProbeY - rawCurY) / 0.90;
    if (dWalk <= 0.52 && dRawStep <= 0.52 && rawProbeSlope <= 0.72 && destRawGrad <= 0.58) return false;
    const stepSlope = dWalk / Math.max(stepLen, 0.05);
    const probeSlope = Math.abs(probeY - curY) / 0.90;
    if ((dWalk > 0.52 && stepSlope > 0.68) || rawStepSlope > 0.72 || probeSlope > 0.72 || rawProbeSlope > 0.72 || dWalk > 1.25) return true;
    if (isAirborne && curY > 10.0 && nextY < curY - 4.0) return true;
    return false;
  }

  /** The ferry cage is boarded with [E]; on foot it is as solid as the stage posts. */
  _insideCage(x, z, feetY) {
    const c = this.animRefs?.cages?.[0]?.position;
    return Boolean(c) && !this.ridingCage && Math.abs(feetY - c.y) < 2.6 && Math.abs(x - c.x) < 2.05 && Math.abs(z - c.z) < 1.75;
  }

  /** Ground monsters stop at rock faces, posts and props like the player does; a stuck patrol turns to its next point. */
  _keepMonsterOnGround(m, prevX, prevZ, radius, dt) {
    const blocked = (x, z) => {
      const dx = x - prevX, dz = z - prevZ, len = Math.hypot(dx, dz);
      if (len < 1e-5) return false;
      const reach = Math.max(0, radius - 0.35) / len;
      if (solidAt(x + dx * reach, z + dz * reach, m.pos.y) && !solidAt(prevX, prevZ, m.pos.y)) return true;
      const ahead = 0.9 / len;
      return Math.abs(getFloor15WalkableHeight(prevX + dx * ahead, prevZ + dz * ahead, m.pos.y) - m.pos.y) > 0.95;
    };
    if (!blocked(m.pos.x, m.pos.z)) { m.stuckFor = 0; return; }
    if (!blocked(m.pos.x, prevZ)) m.pos.z = prevZ;
    else if (!blocked(prevX, m.pos.z)) m.pos.x = prevX;
    else { m.pos.x = prevX; m.pos.z = prevZ; }
    m.stuckFor = (m.stuckFor || 0) + dt;
    if (m.stuckFor > 1.2 && m.patrolPts?.length) {
      m.patrolIdx = (m.patrolIdx + 1) % m.patrolPts.length;
      m.stuckFor = 0;
    }
  }

  /** The sluice dungeon is drawn from 96 m, so the open arch of the sea gate frames the sea from afar. */
  _isSluiceShown(camX, camZ) {
    return this.camMode === 'orbit' || this.camera.position.y > 160 || camX * camX + (camZ + 160) * (camZ + 160) <= 96 * 96;
  }

  /** Pays out a finished gathering game (S17 node, S24 result). Leaving or failing costs nothing. */
  _finishGather(key, amount) {
    if (!amount || !this.lifeSkills.gather.complete()?.ok) { this.lifeSkills.gather.cancel(); return false; }
    this.state.materials[key] = (this.state.materials[key] || 0) + amount;
    this.state.lifeSkills = this.lifeSkills.toJSON();
    this.playerAvatar?.smile?.();
    persistState(this.state);
    this._emitHud();
    return true;
  }

  _finishOre(ore, result) {
    const n = yieldOf(result);
    if (!this._finishGather('weathered_steel_ore', n)) {
      if (result) this.cb.onToast?.(say(
        '礦塊崩裂，沒有取得可用的精鋼。礦脈還在，可以再試一次。',
        'The ore crumbled—no usable steel recovered. The vein is still there; try again.'
      ), 'warn');
      return;
    }
    ore.cooldown = 30;
    this._syncOreVeinScale(ore.oreIdx, 0.45);
    this.audio.mine();
    this.cb.onToast?.(say(
      `⛏️ 採得「風蝕精鋼碎塊 ×${n}」！採集熟練度 Lv.${this.lifeSkills.proficiency.level('gather')}`,
      `⛏️ Mined Weathered Steel Ore ×${n}! Gathering Lv.${this.lifeSkills.proficiency.level('gather')}`
    ), 'good');
  }

  _finishFish(result) {
    const n = yieldOf(result) && { common: 1, uncommon: 2, rare: 3, legendary: 5 }[result.rarity || 'common'];
    if (!this._finishGather('fjord_fish', n)) return;
    detail(this.audio,'catch');
    this.cb.onToast?.(say(
      `🎣 釣到${result.name || '一尾魚'}${result.size ? `（${Math.round(result.size)} cm）` : ''}，獲得「峽灣鮮魚 ×${n}」。`,
      `🎣 Caught ${result.name || 'a fish'}${result.size ? ` (${Math.round(result.size)} cm)` : ''} — gained Fresh Fjord Fish ×${n}.`
    ), 'good');
  }

  /** Damage of the weapon in hand with its enhancement (S20). */
  _weaponDamage(wep, key = 'baseDmg') {
    return wep[key] * enhanceMult(enhanceLevel(this.state.forge, wep.id));
  }

  _executeInteractable(it) {
    if (!it || this.paused) return;
    const iron = it.type === 'fill_node' && ['sunken_iron', 'iron_ore'].includes(it.nodeDef?.kind);
    if (['npc','village_market','villager_talk','boss_portal'].includes(it.type)) this.audio.playUiPing(840);
    if (['story','quest_board','ferry_schedule'].includes(it.type)) detail(this.audio,'notes');
    if (it.type === 'disc') {
      it.run();
      return;
    }
    if (it.type === 'npc') {
      this.cb.onOpenNpc?.(it.npcId);
      return;
    }
    if (it.type === 'inn') {
      detail(this.audio,'rest');
      this.state.hp = this.state.hpMax;
      persistState(this.state);
      this.cb.onOpenRumors?.();
      this._emitHud();
      return;
    }
    if (it.type === 'cableway') {
      const weather = WEATHERS[this.weatherIdx];
      const maxWind = this.state.world_flags.flag_f015_cableway_reinforced ? 16.0 : 14.0;
      if (weather.wind > maxWind) {
        this.waitingForCage = null;
        detail(this.audio,'denied');
        this.cb.onToast?.(say(
          `🚩 瑪爾塔拉下停駛紅旗！目前陣風 ${weather.wind.toFixed(1)} m/s 超過 ${maxWind} m/s 安全紅線（完成瑪爾塔主索重絞可放寬至 16 m/s）！${this._calmHint(maxWind)}`,
          `🚩 Marta raised the red flag! Gusts at ${weather.wind.toFixed(1)} m/s exceed the ${maxWind} m/s limit (re-stranding the cables raises it to 16 m/s).${this._calmHint(maxWind)}`
        ), 'warn');
        return;
      }
      const fare = this.state.freeCablePass ? 0 : 15;
      if (this.state.col < fare) {
        this.waitingForCage = null;
        detail(this.audio,'denied');
        this.cb.onToast?.(say('珂爾不足（單程票價 15 Col）！', 'Not enough Col (15 Col one-way fare)!'), 'warn');
        return;
      }
      const docked = this._findDockedCage(it.side);
      if (docked) {
        this._boardCableCage(docked, it.side);
      } else {
        detail(this.audio,'bell');
        const eta = this._getMinCageEtaSec(it.side);
        this.waitingForCage = { side: it.side, stationX: it.x, stationZ: it.z };
        const etaTxt = Number.isFinite(eta)
          ? say(`約 ${Math.max(1, Math.ceil(eta))} 秒後進站自動登籠`, `auto-boarding in ~${Math.max(1, Math.ceil(eta))}s`)
          : say('目前強風停駛中', 'halted by high winds');
        this.cb.onToast?.(say(
          `🚠 吊籠尚未進站！已在月台候車（${etaTxt}，移動即可取消）。`,
          `🚠 Cage en route! Waiting at the platform (${etaTxt}; move away to cancel).`
        ), 'info');
      }
      return;
    }
    if (it.type === 'pipe') {
      const q = this.state.quests.bell_listener;
      if (q.status === 'available') {
        q.status = 'active';
      }
      if (q.pipes[it.idx]) {
        detail(this.audio,'denied');
        this.cb.onToast?.(say('這根青銅共鳴水位管已打入完成！', 'This bronze resonance pipe is already driven in!'), 'info');
        return;
      }
      q.pipes[it.idx] = true;
      this.animRefs.resonancePipes[it.idx].visible = true;
      this.audio.playTuningFork(it.idx === 2 ? 132 : 68, true);
      const doneCount = q.pipes.filter(Boolean).length;
      if (doneCount < 3) {
        this.cb.onToast?.(say(
          `🔔 已打入青銅共鳴水位管（${doneCount}/3）！管內傳來清晰 ${this.pillarHz.toFixed(0)} Hz 共鳴。`,
          `🔔 Drove bronze resonance pipe (${doneCount}/3)! Clear ${this.pillarHz.toFixed(0)} Hz ring inside the tube.`
        ), 'good');
      } else {
        this.cb.onToast?.(say(
          '🔔 三根青銅共鳴水位管全數釘妥！測得迷宮北口精確提前 9 分 15 秒湧潮——請回報鐘樓下的海因茨！',
          '🔔 All 3 bronze resonance pipes placed! Confirmed the labyrinth floods 9m 15s early—report back to Heinz at the bell tower!'
        ), 'good');
      }
      persistState(this.state);
      this._emitHud();
      return;
    }
    if (it.type === 'ore') {
      if (it.cooldown > 0) {
        detail(this.audio,'denied');
        this.cb.onToast?.(say('這處風蝕精鋼礦脈剛採完，請稍候再來。', 'This Weathered Steel vein was just mined—check back shortly.'), 'info');
        return;
      }
      const gStart = this.lifeSkills.gather.start(it.id);
      if (gStart?.ok) {
        this.playerAvatar?.playAction?.('KneelInspect', { fadeIn: 0.12, duration: 1.4, loop: false });
        this.cb.onCraft?.('ore')?.then((r) => this._finishOre(it, r));
      } else {
        detail(this.audio,'denied');
        this.cb.onToast?.(say('這處風蝕精鋼礦脈目前無法採集。', 'This Weathered Steel vein cannot be mined right now.'), 'info');
      }
      return;
    }
    if (it.type === 'fishing') {
      if (!this.lifeSkills.gather.start(it.id)?.ok) { detail(this.audio,'denied'); return; }
      const w = WEATHERS[this.weatherIdx];
      this.cb.onCraft?.('fish', { hour: this.aincradClock.time.hours, weather: w.rain ? 'rain' : w.id === 'brine_valley_fog' ? 'fog' : 'clear' })?.then((r) => this._finishFish(r));
      return;
    }
    if (it.type === 'ladder_up') {
      const n = it.niche;
      this.onNiche = { id: n.id, x: n.topX, y: NICHE_FLOOR_Y, z: n.z };
      this.playerPos.set(n.topX, NICHE_FLOOR_Y, n.z);
      this.playerVel.set(0, 0, 0);
      this.audio.ladder(false);
      this.playerAvatar?.playAction?.('ClimbUp', { fadeIn: 0.1, duration: 0.65, loop: false });
      this.cb.onToast?.(say(
        `🪜 已登上 ${n.name}！此處高於滿潮 +18m，完全安全。`,
        `🪜 Climbed to ${trFrozen(n.name)}! Safely above the +18m high-tide line.`
      ), 'good');

      // Lotti's Quest (@bruceko) Niche Inspection Hooks!
      const lq = this.state.quests.tide_niche_keeper;
      if (n.id === 'south' && lq.status === 'active' && !lq.southInspected) {
        lq.southInspected = true;
        this.cb.onToast?.(say(
          '📜 在南龕空補給箱蓋內側發現粉筆字：「借繩固定傷者，北龕見，必還」與斷裂黃銅牌扣！',
          '📜 Found chalk inside the South Niche supply lid: "Borrowed rope to splint an injured climber. Meet at North Niche. Will return." Plus a snapped brass tag clasp!'
        ), 'skill');
      }
      if (n.id === 'north' && lq.status === 'active' && lq.southInspected && !lq.northRopeFound) {
        lq.northRopeFound = true;
        this.cb.onToast?.(say(
          '🪢 在北龕發現傷者留下的臨時擔架與半捆可用繩索！材料現在夠修「兩座半」了！',
          '🪢 Found a makeshift stretcher and half a coil of sound rope in North Niche! Enough stock now to mend two and a half niches.'
        ), 'good');
      }
      if (n.id === 'east4' && this.state.quests.bell_listener.status === 'active' && !this.state.quests.bell_listener.ladderRepaired) {
        this.state.quests.bell_listener.ladderRepaired = true;
        this.state.world_flags.flag_f015_canyon_ladders_repaired = true;
        this.cb.onToast?.(say(
          '🔧 順手以備用鐵釘修好了東 4 號避潮石龕鏽斷的三階鐵梯（海因茨分支 B 達成）！',
          '🔧 Repaired the three rusted ladder rungs on East #4 Shelter Niche with spare iron spikes (Heinz Branch B complete)!'
        ), 'good');
      }
      if (n.id === 'central' && lq.status === 'active' && !lq.centralResolved && (this.state.materials.salted_crab_bait || 0) > 0) {
        this.state.materials.salted_crab_bait -= 1;
        lq.centralResolved = 'relocated';
        this.state.world_flags.flag_f015_central_niche_nest_relocated = true;
        this.monsters.filter(m => m.nicheCentral).forEach(m => { m.alive = false; m.mesh.visible = false; m.respawnTimer = 9999; });
        this.cb.onToast?.(say(
          '🐟 投放《鹽漬魚餌筐》和平誘遷中央龕寄居蟹群（分支 B）！中央龕永久解除佔窩，請向洛緹回報！',
          '🐟 Dropped the Salted Crab Bait and lured the hermit crabs out peacefully (Branch B)! Central Niche is clear—report back to Lotti.'
        ), 'good');
      }
      persistState(this.state);
      return;
    }
    if (it.type === 'ladder_dn') {
      const n = it.niche;
      const baseY = getFloor15Height(n.x, n.z);
      if (this.waterY > baseY + 1.8) {
        this.cb.onToast?.(say(
          `🌊 下方底谷目前水位 ${this.waterY.toFixed(1)}m 過深！請等待退潮或透過右上方傳送回布萊恩港。`,
          `🌊 Canyon floor is flooded (${this.waterY.toFixed(1)}m)! Wait for ebb tide or fast-travel back to Brinehold.`
        ), 'warn');
        return;
      }
      this.onNiche = null;
      this.playerPos.set(n.x, baseY, n.z); this.audio.ladder(true);
      this.cb.onToast?.(say('🪜 已沿鐵梯返回白殼鹽灘底谷。', '🪜 Climbed down to White Crustflat.'), 'info');
      return;
    }
    if (it.type === 'stair_door') {
      const { x, z, yaw } = it.to;
      const y = it.to.y ?? getFloor15Height(x, z);
      if (this.waterY > y + 1.1) {
        detail(this.audio,'denied');
        this.cb.onToast?.(say(
          `🌊 旋梯下層已被海水淹沒（水位 ${this.waterY.toFixed(1)}m），請等待退潮。`,
          `🌊 Lower stairs are flooded (${this.waterY.toFixed(1)}m). Wait for low tide.`
        ), 'warn');
        return;
      }
      this.onNiche = null;
      this.playerPos.set(x, y, z);
      this.playerVel.set(0, 0, 0);
      this.playerYaw = yaw;
      this.camYaw = yaw + Math.PI;
      detail(this.audio,'door');
      this.audio.playFootstep('basalt');
      this.cb.onToast?.(it.y > y
        ? say('🪜 沿石階往下走，已到達下層出口。', '🪜 Headed down the stone stairs to the lower exit.')
        : say('🪜 沿石階往上走，已到達上層出口。', '🪜 Climbed the stone stairs to the upper exit.'), 'info');
      return;
    }
    if (it.type === 'vault_decoy') {
      if (this.waterY > 1.2) {
        detail(this.audio,'denied');
        this.cb.onToast?.(say('🌊 目前水位超過 1.2m，沉鐵淬火室洞口被海水淹沒！', '🌊 Tide is above 1.2m—the Submerged Quench-Vault mouth is underwater!'), 'warn');
        return;
      }
      const guard = this.monsters.find(m => m.vaultGuard && m.alive);
      if (guard) {
        guard.distractedPos = new THREE.Vector3(-33, 0.25, 58);
        this.state.quests.quench_seal.stealthLured = true;
        this.audio.playFootstep('salt_crust');
        this.cb.onToast?.(say(
          '🤫 遠遠敲碎入口乾鹽殼發出「喀滋」假腳步聲！洞內巨螯蝦被聲響引向洞口淺水區，趁現在潛入拓印石碑！',
          '🤫 Crushed dry salt crust at the mouth—the crunch lured the guardian lobster into the shallows! Slip past and rub the stele now!'
        ), 'skill');
      } else {
        this.cb.onToast?.(say('洞內巨螯蝦已被解決或引開，直接前往石碑拓印吧。', 'The vault guardian is already out of the way—go straight to the stele.'), 'info');
      }
      return;
    }
    if (it.type === 'vault_stele') {
      if (this.waterY > 1.2) {
        detail(this.audio,'denied');
        this.cb.onToast?.(say('🌊 需在最低潮（水位 < 1.2m）才能乾燥拓印石碑銘文！', '🌊 Wait for lowest tide (< 1.2m) to take a dry rubbing of the stele!'), 'warn');
        return;
      }
      const q = this.state.quests.quench_seal;
      if (q.status === 'available') q.status = 'active';
      detail(this.audio,'notes');
      if (q.rubbed) {
        this.cb.onToast?.(say('已完成石碑銘文拓印！請帶回鹽崖鍛造街交給防鏽鐵匠克勞斯。', 'You already have the stele rubbing—bring it to Klaus on Brine-Smithy Row.'), 'info');
        return;
      }
      q.rubbed = true;
      const guardAlive = this.monsters.some(m => m.vaultGuard && m.alive);
      if (guardAlive) {
        q.choice = 'B';
        this.state.world_flags.flag_f015_f033_forgemaster_clue_intact = true;
        this.cb.onToast?.(say(
          '📜 零破壞完美拓印石碑（分支 B）！「風已切、鹽已馴；下一爐在三十三層沉岩深處…」請帶回給克勞斯！',
          '📜 Clean rubbing taken intact (Branch B)! "Wind cut, salt tamed; the next furnace sleeps deep in the stone of Floor 33..." Bring this to Klaus!'
        ), 'good');
      } else {
        q.choice = 'A';
        this.cb.onToast?.(say(
          '📜 已拓印石碑上半部「鹽浴回火溫度配比」（分支 A）！請帶回鹽崖鍛造街交給克勞斯。',
          '📜 Rubbed the upper "Salt-Bath Temper Ratio" inscription (Branch A)! Bring it back to Klaus on Brine-Smithy Row.'
        ), 'good');
      }
      this.celebrate();
      persistState(this.state);
      this._emitHud();
      return;
    }
    if (it.type === 'winch') {
      const mq = this.state.quests.before_the_bell;
      if (mq.winches[it.idx]) {
        detail(this.audio,'denied');
        this.cb.onToast?.(say('這座青銅配重絞盤已鎖定就位。', 'This bronze counterweight winch is already locked in place.'), 'info');
        return;
      }
      mq.winches[it.idx] = true;
      this.audio.playCableWinch(true);
      const count = mq.winches.filter(Boolean).length;
      if (count >= 3) {
        this.state.world_flags.flag_f015_sluice_gate_balanced = true;
        this.celebrate();
        this.cb.onToast?.(say(
          '⚙️ 三座青銅配重絞盤全數平衡！頂層「斷潮重螯・克萊斯」Boss 廳青銅巨門正式開啟！',
          '⚙️ All three bronze winches balanced! The upper doors to Crassus the Tide-Breaker’s chamber are open!'
        ), 'good');
      } else {
        this.cb.onToast?.(say(
          `⚙️ 已鎖定青銅配重絞盤（${count}/3），配重水壓抬升中！`,
          `⚙️ Locked bronze counterweight winch (${count}/3)—hydraulic pressure rising!`
        ), 'good');
      }
      persistState(this.state);
      this._emitHud();
      return;
    }
    if (it.type === 'sluice_valve') {
      const mq = this.state.quests.before_the_bell;
      mq.valvePulled = true;
      this.monsters.filter(m => m.labyrinthGuard && m.alive).forEach((g, idx) => {
        if (idx === 0) {
          g.flushed = true;
          g.pos.x = 18;
          g.mesh.position.x = 18;
          g.hp = Math.round(g.hp * 0.5);
        }
      });
      detail(this.audio,'valve');
      this.cb.onToast?.(say(
        '🌊 主線分支 B：拉動西側副洩水閥！高壓水流將左翼重裝蟹衛沖離絞盤並震開雙螯防禦！',
        '🌊 Main Branch B: Pulled the west pressure valve! A high-pressure jet swept the Armored Guard off the winch and broke its guard!'
      ), 'skill');
      persistState(this.state);
      return;
    }
    if (it.type === 'boss_portal') {
      // Save full Floor 015 progress & gear so boss.html loads it seamlessly!
      persistState(this.state);
      this.cb.onEnterBoss?.();
      return;
    }
    if (it.type === 'fill_node') {
      const nd = it.nodeDef;
      const ndLabel = trFrozen(nd.label);
      if (nd.lowTideOnly && this.waterY > 1.65) {
        detail(this.audio,'denied');
        this.cb.onToast?.(say(
          '🌊 退潮水位降至 1.65m 以下後，「潮蝕沉鐵」才會露出！',
          '🌊 Tide-Worn Sunken Iron only surfaces once the tide drops below 1.65m!'
        ), 'warn');
        return;
      }
      if (it.cooldown > 0) {
        detail(this.audio,'denied');
        this.cb.onToast?.(say(
          `「${nd.label}」剛採集完，尚需冷卻 ${Math.ceil(it.cooldown)} 秒。`,
          `${ndLabel} was just gathered—ready again in ${Math.ceil(it.cooldown)}s.`
        ), 'info');
        return;
      }
      it.cooldown = 32;
      const nv = this.mapFill?.nodeVisuals?.get(nd.id);
      if (nv) nv.holder.scale.setScalar(0.55);
      this.playerAvatar?.playAction?.('KneelInspect', { fadeIn: 0.1, duration: 1.4, loop: false });
      if (iron) {
        this.audio.mine();
        if (nd.kind === 'sunken_iron') detail(this.audio,'lift');
      } else detail(this.audio,nd.kind);
      if (nd.kind === 'sunken_iron') {
        this.state.materials.weathered_steel_ore = (this.state.materials.weathered_steel_ore || 0) + 1;
        const q = this.state.quests.quench_seal;
        if (q.status === 'available') q.status = 'active';
        q.sunkenIron = Math.min(3, (q.sunkenIron || 0) + 1);
        const nextHintZh = q.sunkenIron >= 3 ? (q.rubbed ? ' — 可回報西岸鐵匠克勞斯！' : ' — 下一步：最低潮前往沉鐵淬火室拓印石碑！') : '';
        const nextHintEn = q.sunkenIron >= 3 ? (q.rubbed ? ' — report to Klaus in Brinehold!' : ' — next: rub the stele in the Submerged Quench-Vault at lowest tide!') : '';
        this.cb.onToast?.(say(
          `⚒️ 退潮採得「潮蝕沉鐵」×1！（沉鐵淬火進度 ${q.sunkenIron}/3${nextHintZh}）`,
          `⚒️ Recovered Tide-Worn Sunken Iron ×1! (Progress ${q.sunkenIron}/3${nextHintEn})`
        ), 'good');
      } else if (nd.kind === 'iron_ore') {
        this.state.materials.weathered_steel_ore = (this.state.materials.weathered_steel_ore || 0) + 1;
        this.cb.onToast?.(say(
          `⛏️ 採集「${nd.label}」成功！獲得風蝕精鋼碎塊 ×1`,
          `⛏️ Gathered ${ndLabel}! Received Weathered Steel Ore ×1`
        ), 'good');
      } else if (nd.kind === 'herb') {
        this.state.hp = Math.min(this.state.hpMax, this.state.hp + 120);
        this.state.items['item-f015-smoked-fjord-fillet'] = (this.state.items['item-f015-smoked-fjord-fillet'] || 0) + 1;
        this.cb.onToast?.(say(
          `🌿 採集「${nd.label}」！回復 120 HP 並製成驅寒魚排補給 ×1`,
          `🌿 Gathered ${ndLabel}! Restored 120 HP and packed Smoked Fjord-Salt Fillet ×1`
        ), 'good');
      } else {
        this.state.materials.salt_shell_shard = (this.state.materials.salt_shell_shard || 0) + 1;
        this.state.col += 65;
        this.cb.onToast?.(say(
          `💎 採集「${nd.label}」成功！結晶鹽甲片 ×1 ＋ 65 Col`,
          `💎 Gathered ${ndLabel}! Received Crystal Salt Shell ×1 + 65 Col`
        ), 'good');
      }
      // Playable Tide Event 1: Low-tide Harvest Sprint!
      if (this.tidePhase.id === 'low_tide') {
        this.state.tideEvents = this.state.tideEvents || { lowGatherCount: 0, lowGatherClaimed: false, surgeRefugeClaimed: false };
        this.state.tideEvents.lowGatherCount = (this.state.tideEvents.lowGatherCount || 0) + 1;
        if (!this.state.tideEvents.lowGatherClaimed && this.state.tideEvents.lowGatherCount >= 2) {
          this.state.tideEvents.lowGatherClaimed = true;
          const paid = payReward(this.state, 'event.low_gather', () => { this.state.col += 450; this.state.exp += 120; });
          this.celebrate();
          if (!paid) this.cb.onRewardRepeat();
          else this.cb.onToast?.(say(
            '🌊【退潮搶採事件達成！】趁低潮窗口連採 2 處資源，獎勵 +450 Col / +120 EXP！',
            '🌊 [Low-Tide Harvest Sprint Complete!] Gathered 2 nodes before the surge: +450 Col / +120 EXP!'
          ), 'skill');
        }
      }
      persistState(this.state);
      this._emitHud();
      return;
    }
    if (it.type === 'loot_chest') {
      const ch = it.chestDef;
      const chName = trFrozen(ch.name);
      this.state.openedChests = this.state.openedChests || {};
      if (this.state.openedChests[ch.id]) {
        detail(this.audio,'denied');
        this.cb.onToast?.(say(`寶箱「${ch.name}」已經開啟過了。`, `${chName} has already been opened.`), 'info');
        return;
      }
      this.state.openedChests[ch.id] = true;
      const paid = payReward(this.state, `chest.${ch.id}`, () => {
        this.state.col += ch.col;
        if (ch.mat) this.state.materials[ch.mat] = (this.state.materials[ch.mat] || 0) + (ch.matQty || 1);
        if (ch.item) this.state.items[ch.item] = (this.state.items[ch.item] || 0) + (ch.itemQty || 1);
      });
      this.audio.chest(paid); if (paid) this.playerAvatar?.smile?.(2.2);
      const matLabel = isEn() ? (MATERIAL_EN[ch.mat]?.name || 'Material') : (MATERIALS[ch.mat]?.name || '素材');
      if (!paid) this.cb.onRewardRepeat();
      else this.cb.onToast?.(say(
        `🎁 開啟「${ch.name}」！獲得 ${ch.col} Col、${MATERIALS[ch.mat]?.name || '素材'} ×${ch.matQty || 1} 與補給品！`,
        `🎁 Opened ${chName}! Gained ${ch.col} Col, ${matLabel} ×${ch.matQty || 1}, and supplies!`
      ), 'good');
      persistState(this.state);
      this._emitHud();
      return;
    }
    if (it.type === 'story') {
      const sTitle = trFrozen(it.title || '環境調查');
      const sText = trFrozen(it.text || '');
      this.cb.onZoneBanner?.(sTitle || say('環境調查', 'Field Note'), sText);
      this.cb.onToast?.(`📖 ${sTitle}: ${sText}`, 'info');
      return;
    }
    if (it.type === 'tide_gauge') {
      const surgeSoon = this.tidePhase.id === 'rising_surge' || (this.tidePhase.id === 'low_tide' && (4.0 - this.tideHours) * 60 <= 25);
      this.audio.playTuningFork(surgeSoon ? 132 : 68, true);
      if (surgeSoon && !this.state.tideEvents?.surgeRefugeClaimed) {
        this.state.tideEvents = this.state.tideEvents || { lowGatherCount: 0, lowGatherClaimed: false, surgeRefugeClaimed: false };
        this.state.tideEvents.surgeRefugeClaimed = true;
        const paid = payReward(this.state, 'event.surge_refuge', () => { this.state.col += 600; this.state.exp += 180; });
        if (!paid) this.cb.onRewardRepeat();
        else this.cb.onToast?.(say(
          '🔔【潮鐘校準事件達成！】即時回報急漲刻度，獎勵 +600 Col / +180 EXP！',
          '🔔 [Tide-Bell Calibration Complete!] Logged the rising surge in time: +600 Col / +180 EXP!'
        ), 'skill');
        persistState(this.state);
        this._emitHud();
      } else {
        const pName = isEn() ? (PHASE_EN[this.tidePhase.id] || this.tidePhase.zh) : this.tidePhase.zh;
        this.cb.onToast?.(say(
          `📏 潮位刻度柱讀數：水位 ${this.waterY.toFixed(1)}m / 18m · 鋼柱共鳴 ${Math.round(this.pillarHz)} Hz（${this.tidePhase.zh}）`,
          `📏 Tide Gauge Reading: ${this.waterY.toFixed(1)}m / 18m · Pillar Resonance ${Math.round(this.pillarHz)} Hz (${pName})`
        ), 'info');
      }
      return;
    }
    if (it.type === 'shrine_refuge') {
      detail(this.audio,'shrine');
      this.state.hp = Math.min(this.state.hpMax, this.state.hp + 150);
      const shLabel = trShrineLabel(it.shrineDef.label);
      const urgent = this.tidePhase.id === 'rising_surge' || this.tidePhase.id === 'high_tide' || (this.tidePhase.id === 'low_tide' && (4.0 - this.tideHours) * 60 <= 25);
      if (urgent && !this.state.tideEvents?.surgeRefugeClaimed) {
        this.state.tideEvents = this.state.tideEvents || { lowGatherCount: 0, lowGatherClaimed: false, surgeRefugeClaimed: false };
        this.state.tideEvents.surgeRefugeClaimed = true;
        const paid = payReward(this.state, 'event.surge_refuge', () => { this.state.col += 600; this.state.exp += 180; });
        this.celebrate();
        if (!paid) this.cb.onRewardRepeat();
        else this.cb.onToast?.(say(
          `⛩️【怒潮避險事件達成！】成功抵達「${it.shrineDef.label}」，獎勵 +600 Col / +180 EXP 並回復 150 HP！`,
          `⛩️ [Surge Refuge Complete!] Reached ${shLabel} safely: +600 Col, +180 EXP, and +150 HP!`
        ), 'skill');
      } else {
        this.cb.onToast?.(say(
          `⛩️ 已於「${it.shrineDef.label}」整息片刻（HP +150，高於滿潮 +18m 安全圈）。`,
          `⛩️ Rested briefly at ${shLabel} (+150 HP; safely above the +18m tide).`
        ), 'good');
      }
      persistState(this.state);
      this._emitHud();
      return;
    }
    if (it.type === 'village_market') {
      this.cb.onOpenNpc?.('villager:marin');
      return;
    }
    if (it.type === 'village_rest') {
      detail(this.audio,'rest');
      this.state.hp = this.state.hpMax;
      persistState(this.state);
      this.cb.onToast?.(say(
        '🏕️ 在東岸「鹽工休息棚」小憩，HP 已全滿並自動完成存檔！',
        '🏕️ Rested at the Salters’ Shelter—HP fully restored and progress saved!'
      ), 'good');
      this._emitHud();
      return;
    }
    if (it.type === 'village_repair') {
      detail(this.audio,'repair');
      this.state.durability = 100;
      persistState(this.state);
      this.cb.onToast?.(say(
        '🔧 東岸修理補給台完成武器磨刃與防鏽清理，耐久恢復 100%！',
        '🔧 Sharpened and scrubbed your weapon at the East Repair Bench—durability restored to 100%!'
      ), 'good');
      this._emitHud();
      return;
    }
    if (it.type === 'ferry_schedule') {
      const w = WEATHERS[this.weatherIdx];
      const maxWind = this.state.world_flags.flag_f015_cableway_reinforced ? 16.0 : 14.0;
      const status = w.wind > maxWind
        ? say('停駛警戒（強風紅旗）', 'HALTED (High-Wind Red Flag)')
        : say('正常行駛（約 15 秒一班）', 'Running normally (~15s interval)');
      this.cb.onToast?.(say(
        `🚠 東岸候船班次表：${status} · 陣風 ${w.wind.toFixed(1)} / 上限 ${maxWind} m/s · 跨度 116m`,
        `🚠 East Cableway Timetable: ${status} · Gusts ${w.wind.toFixed(1)} / limit ${maxWind} m/s · 116m span`
      ), 'info');
      return;
    }
    if (it.type === 'villager_talk') {
      const vid = it.id === 'npc_extra_marin' ? 'villager:marin' : (it.id === 'npc_extra_torren' ? 'villager:torren' : null);
      if (vid && this.cb.onOpenNpc) {
        this.cb.onOpenNpc(vid);
      } else {
        this.cb.onToast?.(`💬 ${trFrozen(it.name)}: ${trFrozen(it.text)}`, 'info');
      }
      return;
    }
    if (it.type === 'quest_board') {
      this.cb.onOpenJournal?.();
      return;
    }
    if (it.type === 'puzzle_device') {
      const q = this.state.quests[it.questId];
      if (q?.status === 'completed') {
        detail(this.audio,'denied');
        this.cb.onToast?.(say('✅ 此機關已經校準／解鎖完畢！', '✅ This mechanism is already calibrated / unlocked!'), 'info');
        return;
      }
      detail(this.audio,'puzzle');
      this.cb.onOpenPuzzle?.({
        questId: it.questId,
        kind: it.puzzleKind,
        title: say(it.title, it.titleEn),
        chestId: it.chestId || null,
        onSolved: () => this._completePuzzleQuest(it.questId, it.chestId)
      });
      return;
    }
  }

  _completePuzzleQuest(questId, chestId = null) {
    const q = this.state.quests[questId];
    if (!q || q.status === 'completed') return;
    q.status = 'completed';
    let paid = true;
    if (chestId) {
      this.state.openedChests = this.state.openedChests || {};
      this.state.openedChests[chestId] = true;
      this.expansion?.syncChests?.(this.state.openedChests);
    }
    if (questId === 'windmill_sync') {
      q.synced = true;
      paid = payReward(this.state, `quest.${questId}`, () => {
        this.state.col += 800;
        this.state.exp += 220;
        this.state.items['item-f015-smoked-fjord-fillet'] = (this.state.items['item-f015-smoked-fjord-fillet'] || 0) + 3;
        this.state.materials.weathered_steel_ore = (this.state.materials.weathered_steel_ore || 0) + 3;
      });
      if (paid) this.cb.onToast?.(say(
        '🌬️【風車鹽田轉速校準完成！】獲得 +800 Col、魚排 ×3、風蝕精鋼碎塊 ×3！',
        '🌬️ [Windmill Brine-Pump Sync Complete!] +800 Col, Smoked Fillets ×3, Weathered Steel Ore ×3!'
      ), 'skill');
    } else if (questId === 'ruin_valves') {
      q.solved = true;
      paid = payReward(this.state, `quest.${questId}`, () => {
        this.state.col += 1100;
        this.state.exp += 280;
        this.state.materials.sluice_gear_core = (this.state.materials.sluice_gear_core || 0) + 2;
      });
      if (paid) this.cb.onToast?.(say(
        '⚙️【北西古閘洩壓成功！】獲得 +1,100 Col、青銅齒輪軸芯 ×2！',
        '⚙️ [NW Sluice Pressure Released!] +1,100 Col, Bronze Gear Core ×2!'
      ), 'skill');
    } else if (questId === 'smuggler_vault') {
      q.opened = true;
      paid = payReward(this.state, `quest.${questId}`, () => {
        this.state.col += 950;
        this.state.exp += 250;
        this.state.items['item-f015-salt-bath-oil'] = (this.state.items['item-f015-salt-bath-oil'] || 0) + 2;
      });
      if (paid) this.cb.onToast?.(say(
        '🔓【走私鹽庫已開啟！】獲得 +950 Col、鹽浴防鏽油 ×2！',
        '🔓 [Smuggler Vault Cracked!] +950 Col, Salt-Bath Anti-Rust Oil ×2!'
      ), 'skill');
    } else if (questId === 'twin_beacon') {
      q.chimed = true;
      paid = payReward(this.state, `quest.${questId}`, () => {
        this.state.col += 1200;
        this.state.exp += 320;
      });
      this.state.title = '雙岬聽濤者';
      if (paid) this.cb.onToast?.(say(
        '🔔【雙岬潮鐘和聲共鳴！】獲得 +1,200 Col 並授予稱號「雙岬聽濤者」！',
        '🔔 [Twin-Beacon Harmony!] +1,200 Col and Title earned: "Twin-Cape Tide Listener"!'
      ), 'skill');
    }
    if (!paid) this.cb.onRewardRepeat();
    this.celebrate();
    persistState(this.state);
    this._emitHud();
  }

  _syncWorldFlagsVisuals() {
    const q = this.state.quests.bell_listener;
    this.animRefs.resonancePipes.forEach((p, idx) => {
      p.visible = !!(q.pipes[idx] || this.state.world_flags.flag_f015_resonance_pipes_calibrated);
    });
    if (this.state.world_flags.flag_f015_central_niche_nest_relocated) {
      this.monsters.filter(m => m.nicheCentral).forEach(m => { m.alive = false; m.mesh.visible = false; m.respawnTimer = 9999; });
    }
  }

  /* ==========================================================================
   * TIDE, WEATHER, PHYSICS & AI UPDATE LOOP
   * ========================================================================== */
  _updateTideAndWeather(dt) {
    if (this.timeScale > 0 && !this.paused) {
      this.tideHours = (this.tideHours + (dt * this.timeScale) / 3600) % 12.0;
      if (this.state.oilTimerMin > 0) this.state.oilTimerMin = Math.max(0, this.state.oilTimerMin - (dt * this.timeScale) / 60);
      if (this.state.filletBuffMin > 0) this.state.filletBuffMin = Math.max(0, this.state.filletBuffMin - (dt * this.timeScale) / 60);
    }

    // 12-Hour Canonical Tide Curve: 0-4h Low (0.2->1.4m), 4-5h Surge (1.4->16.5m), 5-11h High (16.5->18m), 11-12h Ebb
    const h = this.tideHours;
    let surgeFactor = 0;
    if (h < 4.0) {
      this.tidePhase = TIDE_PHASES[0];
      // Lowest dip 0.2m around 1.5h-2.5h (Quench-Vault 40-min dry window!)
      const dip = Math.sin((h / 4.0) * Math.PI);
      this.waterY = 1.4 - dip * 1.2;
      this.pillarHz = 68 + Math.max(0, (h - 2.6) / 1.4) * 58;
    } else if (h < 5.0) {
      this.tidePhase = TIDE_PHASES[1];
      const t = h - 4.0;
      this.waterY = 1.4 + t * 15.1;
      this.pillarHz = 126 + Math.min(6, t * 14);
      surgeFactor = 1.0;
    } else if (h < 11.0) {
      this.tidePhase = TIDE_PHASES[2];
      const t = (h - 5.0) / 6.0;
      this.waterY = 16.5 + Math.sin(t * Math.PI) * 1.5;
      this.pillarHz = 132;
    } else {
      this.tidePhase = TIDE_PHASES[3];
      const t = h - 11.0;
      this.waterY = 16.5 - t * 15.1;
      this.pillarHz = 132 - t * 64;
    }

    // 45 / 20 / 5 Minute Bronze Harbor Bell Warnings before Rising Surge (h = 4.0)
    const minToSurge = (4.0 - h) * 60;
    if (h < 4.0 && this.started) {
      if (minToSurge <= 5.5 && this.lastBellFired !== 5) {
        this.lastBellFired = 5;
        this.audio.playBronzeBell(3);
        this.cb.onToast?.(say(
          '🔔【連響急鐘 — 5 分鐘！】怒潮白浪牆即將封谷！請立刻爬上 +20m 避潮石龕！',
          '🔔 [RAPID ALARM BELL — 5 MIN!] Tidal bore about to seal the canyon! Climb a +20m Shelter Niche now!'
        ), 'warn');
      } else if (minToSurge <= 20.5 && minToSurge > 5.5 && this.lastBellFired !== 20 && this.lastBellFired !== 5) {
        this.lastBellFired = 20;
        this.audio.playBronzeBell(2);
        this.cb.onToast?.(say(
          '🔔【雙響促鐘 — 20 分鐘】沉潮海閘塔北口（提早 9m15s）已開始進水！',
          '🔔 [DOUBLE WARNING BELL — 20 MIN] Sunken Sluice North Gate (9m 15s early) is already flooding!'
        ), 'warn');
      } else if (minToSurge <= 45.5 && minToSurge > 20.5 && this.lastBellFired === -1) {
        this.lastBellFired = 45;
        this.audio.playBronzeBell(1);
        this.cb.onToast?.(say(
          '🔔【單響慢鐘 — 45 分鐘】布萊恩港雙擺青銅鐘報時，請規劃返程退路。',
          '🔔 [FIRST SLOW BELL — 45 MIN] Brinehold’s bronze tide bell tolls—plan your way back to high ground.'
        ), 'info');
      }
    } else if (h > 5.5) {
      this.lastBellFired = -1;
    }

    // Update 3D Water Mesh, Dynamic Terrain Tide Wetness Uniforms, Tidal Bore Wall, Bell Pendulum & Beacon
    this.waterMesh.position.y = this.waterY;
    this.waterUniforms.uTime.value = this.elapsed;
    this.waterUniforms.uWaterLevel.value = this.waterY;
    this.waterUniforms.uSurge.value = surgeFactor;
    if (this.skyUniforms?.uTime) this.skyUniforms.uTime.value = this.elapsed;
    if (this.mats?.waterLevelUniform) this.mats.waterLevelUniform.value = this.waterY;

    const w = WEATHERS[this.weatherIdx];
    const targetRainWet = w.rain ? 1.0 : 0.0;
    this._rainWetness = THREE.MathUtils.lerp(this._rainWetness, targetRainWet, 1 - Math.exp(-1.2 * dt));
    if (this.terrainUniforms) {
      this.terrainUniforms.uWaterLevel.value = this.waterY;
      this.terrainUniforms.uTime.value = this.elapsed;
      this.terrainUniforms.uRainWet.value = this._rainWetness;
    }

    if (surgeFactor > 0.5) {
      this.boreMesh.visible = true;
      const boreT = h - 4.0;
      this.boreMesh.position.set(0, this.waterY + 0.65, 160 - boreT * 320);
    } else {
      this.boreMesh.visible = false;
    }

    if (this.animRefs.pendulum) {
      const swingSpeed = surgeFactor > 0.5 || (h < 4.0 && minToSurge <= 20) ? 3.2 : 1.4;
      this.animRefs.pendulum.rotation.z = Math.sin(this.elapsed * swingSpeed) * 0.42;
    }
    if (this.animRefs.bellBeaconMat) {
      const alert = surgeFactor > 0.5 || (h < 4.0 && minToSurge <= 20);
      this.animRefs.bellBeaconMat.color.setHex(alert ? 0xff2e4c : 0xf59e0b);
      this.animRefs.bellBeaconMat.emissive.setHex(alert ? 0xff1e3c : 0xd97706);
      this.animRefs.bellBeaconMat.emissiveIntensity = alert ? (1.8 + Math.sin(this.elapsed * 8) * 1.1) : 1.6;
    }

    // Acoustic Steel Pillar & Sunken Sluice Resonance Pulse (68 Hz calm cyan -> 132 Hz urgent crimson!)
    const freqT = THREE.MathUtils.clamp((this.pillarHz - 68) / (132 - 68), 0, 1);
    this._resonancePhase += dt * (1.85 + freqT * 7.65);
    if (this.animRefs.resonanceMat) {
      const pulse = 0.5 + 0.5 * Math.sin(this._resonancePhase);
      if (freqT < 0.55) {
        this._resCurCol.copy(this._resLowCol).lerp(this._resMidCol, freqT / 0.55);
      } else {
        this._resCurCol.copy(this._resMidCol).lerp(this._resHighCol, (freqT - 0.55) / 0.45);
      }
      this.animRefs.resonanceMat.color.copy(this._resCurCol);
      this.animRefs.resonanceMat.emissive.copy(this._resCurCol);
      this.animRefs.resonanceMat.emissiveIntensity = 1.05 + pulse * (0.85 + freqT * 0.75);
    }
    if (this.animRefs.sluiceGears?.length) {
      const gearSpeed = (surgeFactor > 0.5 || this.tidePhase.id === 'ebbing_drain') ? 0.65 : 0.16;
      for (let i = 0; i < this.animRefs.sluiceGears.length; i++) {
        const g = this.animRefs.sluiceGears[i];
        g.rotation.z += dt * gearSpeed * (g.userData.dir || 1);
      }
    }

    // Spatial Exponential Fog: smoothly interpolates between brinehold (0.008) & brine-mist-fen (0.042)
    // based on player world position (zero per-frame allocations)
    const px = this.playerPos.x;
    const py = this.playerPos.y;
    const pz = this.playerPos.z;
    const fenDist = Math.hypot((px + 96) * 0.90, (pz - 160) * 0.84);
    const fenRadial = 1.0 - THREE.MathUtils.smoothstep(fenDist, 26.0, 88.0);
    const fenElev = 1.0 - THREE.MathUtils.smoothstep(py, 5.5, 26.0);
    const fenFactor = THREE.MathUtils.clamp(
      Math.max(this.currentSurface.zone === 'fen' ? 0.90 : 0.0, fenRadial * (0.42 + 0.58 * fenElev)),
      0.0,
      1.0
    );
    this._fenFactor = fenFactor;
    this._surgeFactor = surgeFactor;

    const townFog = this.disc?.ready ? 0.00085 : 0.0029; // the outer disc brings its own aerial perspective
    const fenFog = 0.036;
    const coatFogRelief = this.state.hasCoat ? THREE.MathUtils.lerp(1.0, 0.65, fenFactor) : 1.0;
    const weatherFogScale = w.id === 'crisp_fjord_sun'
      ? 1.0
      : (w.id === 'brine_valley_fog' ? 1.42 : (w.id === 'squall_showers' ? 1.14 : 1.20));
    const orbitClarity = (this.camMode === 'orbit' || this.camera.position.y > 120) ? 0.14 : 1.0;
    const targetFogDensity = THREE.MathUtils.lerp(townFog, fenFog, fenFactor) * coatFogRelief * weatherFogScale * orbitClarity;
    const fogAlpha = dt > 0 ? (1 - Math.exp(-2.2 * dt)) : 1.0;
    this.scene.fog.density = THREE.MathUtils.lerp(this.scene.fog.density, targetFogDensity, fogAlpha);
    this.scene.fog.color.copy(this._moodFogColor).lerp(this._fenFogColor, fenFactor * 0.55);

    // Modulate y=385m Floor 16 steel truss ceiling visibility around canonical 20%
    if (this.animRefs.f16TrussMat && this.animRefs.f16PlateMat) {
      const clearVis = (1.0 - fenFactor * 0.68) * (w.id === 'brine_valley_fog' ? 0.45 : (w.id === 'gale_overcast' ? 0.72 : 1.0));
      const targetTrussOp = THREE.MathUtils.clamp(0.013 * clearVis, 0.004, 0.02);
      this.animRefs.f16TrussMat.opacity = THREE.MathUtils.lerp(this.animRefs.f16TrussMat.opacity, targetTrussOp, fogAlpha);
      this.animRefs.f16PlateMat.opacity = THREE.MathUtils.lerp(this.animRefs.f16PlateMat.opacity, targetTrussOp * 0.55, fogAlpha);
    }

    this.rainLines.visible = w.rain;
    if (w.rain) {
      const posArr = this.rainLines.geometry.attributes.position.array;
      const dry = this.disc?.ready ? this.disc.dryTest(this.playerPos) : null;
      for (let i = 0; i < this._rainPts.length; i++) {
        const pt = this._rainPts[i];
        pt.y -= dt * 36;
        if (pt.y < -4) pt.y = 36;
        const bx = this.playerPos.x + pt.x;
        const bz = this.playerPos.z + pt.z;
        let by = this.playerPos.y + pt.y - 6;
        if (dry && (dry(bx, by, bz) || dry(bx + 0.55, by - 2.2, bz))) by = -500;
        posArr[i * 6] = bx; posArr[i * 6 + 1] = by; posArr[i * 6 + 2] = bz;
        posArr[i * 6 + 3] = bx + 0.55; posArr[i * 6 + 4] = by - 2.2; posArr[i * 6 + 5] = bz;
      }
      this.rainLines.geometry.attributes.position.needsUpdate = true;
    }

    // Animate Cableway Waterwheels, Status Flags & Wooden-Iron Cages (skip when >520m out in outer disc)
    const camX = this.camera.position.x, camZ = this.camera.position.z;
    const inCoreMachinery = this.camMode === 'orbit' || this.ridingCage || this.waitingForCage
      || (px * px + pz * pz) < 520 * 520 || (camX * camX + camZ * camZ) < 520 * 520;
    if (!inCoreMachinery) return;

    const maxWind = this.state.world_flags.flag_f015_cableway_reinforced ? 16.0 : 14.0;
    const halted = w.wind > maxWind;
    this.animRefs.cableFlags.forEach(f => {
      f.mat.color.setHex(halted ? 0x84261d : (this.state.world_flags.flag_f015_cableway_reinforced ? 0x7d5620 : 0x2f4a26));
      f.mesh.rotation.y = Math.sin(this.elapsed * (4 + w.wind * 0.4)) * 0.28;
    });
    const cageSpd = halted ? 0 : (this.state.world_flags.flag_f015_cableway_reinforced ? 0.068 : 0.048);
    const DWELL = 0.14;
    const TRAVEL = 0.36;
    this.animRefs.waterwheels.forEach(wh => { wh.rotation.z += dt * (halted ? 0 : 1.1); });
    this.animRefs.cages.forEach(c => {
      c.userData.phase = (c.userData.phase + dt * cageSpd) % 1;
      const p = c.userData.phase;
      let t, dockState;
      if (p < DWELL) {
        t = 0;
        dockState = 'docked_west';
      } else if (p < DWELL + TRAVEL) {
        t = (p - DWELL) / TRAVEL;
        dockState = 'to_east';
      } else if (p < DWELL + TRAVEL + DWELL) {
        t = 1;
        dockState = 'docked_east';
      } else {
        t = 1 - (p - DWELL - TRAVEL - DWELL) / TRAVEL;
        dockState = 'to_west';
      }
      // Ease out of and into the stages, then hang from the sagging track cables.
      this.gorgeScene.ferryPoint(t * t * (3 - 2 * t), c.position);
      const moving = Math.min(1, t * 12, (1 - t) * 12);
      c.rotation.z = Math.sin(this.elapsed * 2.1) * (0.012 + w.wind * 0.0016) * moving;
      c.rotation.x = Math.sin(this.elapsed * 1.4 + 0.7) * 0.012 * moving;
      c.userData.t = t;
      c.userData.dockState = dockState;
      c.userData.halted = halted;
      c.userData.cageSpd = cageSpd;
      if (cageSpd > 0) {
        c.userData.etaWestSec = dockState === 'docked_west' ? 0 : ((1.0 - p) / cageSpd);
        const eastStart = DWELL + TRAVEL;
        c.userData.etaEastSec = dockState === 'docked_east' ? 0 : (((eastStart - p + 1.0) % 1.0) / cageSpd);
      } else {
        c.userData.etaWestSec = Infinity;
        c.userData.etaEastSec = Infinity;
      }
    });
    if (this.animRefs.sealMesh) this.animRefs.sealMesh.rotation.z += dt * 0.22;
    if (this.animRefs.bossPortalRing) this.animRefs.bossPortalRing.rotation.z -= dt * 0.85;
    if (this.animRefs.bossVeil) this.animRefs.bossVeil.value = this.elapsed;
    this.animRefs.winchHandles.forEach((wh, idx) => {
      if (this.state.quests.before_the_bell.winches[idx]) wh.rotation.z += dt * 1.4;
    });
  }

  _updatePlayer(dt) {
    this.attackCd = Math.max(0, this.attackCd - dt);
    this.skillCd = Math.max(0, this.skillCd - dt);
    this.dodgeTimer = Math.max(0, this.dodgeTimer - dt);
    this.switchCd = Math.max(0, this.switchCd - dt);
    this.switchBuffTimer = Math.max(0, this.switchBuffTimer - dt);
    this.counterBuffTimer = Math.max(0, this.counterBuffTimer - dt);
    if (this._dodgeDashTimer > 0) this._dodgeDashTimer = Math.max(0, this._dodgeDashTimer - dt);
    this._tickCombatTimers(dt);

    // Advance Four-Stage Frame State Machine + Multi-Hit Sword Skill Timeline
    let lungeSpeed = 0;
    if (this.activeSkillTimeline) {
      this._updateSwordSkillTimeline(dt);
      const tl = this.activeSkillTimeline;
      if (tl && tl.elapsed < (tl.skill.hits[0]?.at || 0.25) + 0.08) {
        lungeSpeed = tl.skill.lunge || 12;
      }
    } else if (this.activeSkillSpec && this.combatPhase !== 'idle') {
      this.combatPhaseTimer += dt;
      const spec = this.activeSkillSpec;
      if (this.combatPhase === 'startup' && this.combatPhaseTimer >= spec.startupSec) {
        this.combatPhase = 'active';
        this.combatPhaseTimer = 0;
        this._evaluateActiveSwingHits(spec);
      } else if (this.combatPhase === 'active') {
        lungeSpeed = spec.lungeSpeed;
        this._evaluateActiveSwingHits(spec);
        if (this.combatPhaseTimer >= spec.activeSec) {
          this.combatPhase = spec.postMotionDelaySec > 0 ? 'post_motion_delay' : 'recovery';
          this.combatPhaseTimer = 0;
        }
      } else if (
        (this.combatPhase === 'recovery' && this.combatPhaseTimer >= spec.recoverySec) ||
        (this.combatPhase === 'post_motion_delay' && this.combatPhaseTimer >= spec.postMotionDelaySec)
      ) {
        this.combatPhase = 'idle';
        this.activeSkillSpec = null;
        this.combatPhaseTimer = 0;
        // Consume 120ms buffered input immediately on recovery end!
        if (this.bufferedInput && this.bufferedInput.expiresAt >= this.elapsed) {
          const next = this.bufferedInput;
          this.bufferedInput = null;
          this.performAttack(next.isSkill);
        }
      }
    } else if (this.bufferedInput && this.bufferedInput.expiresAt < this.elapsed) {
      this.bufferedInput = null;
    }

    if (this.attackAnim > 0) {
      this.attackAnim = Math.max(0, this.attackAnim - dt);
    } else if (this._lightTrailActive && !this.activeSkillTimeline) {
      this._lightTrailActive = false;
      this.combatFx?.endTrail();
    }

    // Animate Safe-Zone Purple Hex Barrier ripple
    if (this._hexBarrierTimer > 0) {
      this._hexBarrierTimer = Math.max(0, this._hexBarrierTimer - dt);
      if (this.hexBarrierUniforms) {
        this.hexBarrierUniforms.uTime.value = this.elapsed;
        this.hexBarrierUniforms.uPulse.value = Math.min(1, this._hexBarrierTimer / 0.35);
      }
      if (this._hexBarrierTimer <= 0 && this.hexBarrierMesh) {
        this.hexBarrierMesh.visible = false;
      }
    }

    // Animate Switch! Ally Phantom Afterimages
    if (this._switchPhantoms) {
      for (let i = 0; i < this._switchPhantoms.length; i++) {
        const ph = this._switchPhantoms[i];
        if (ph.life > 0) {
          ph.life -= dt;
          if (ph.life <= 0) {
            ph.mesh.visible = false;
          } else {
            ph.mesh.material.opacity = Math.min(0.72, (ph.life / ph.maxLife) * 0.72);
            ph.mesh.position.y += dt * 0.65;
          }
        }
      }
    }

    // Riding Physical Cableway Cage Across Fjord!
    if (this.ridingCage) {
      const { cage, side, destSide } = this.ridingCage;
      const originState = side === 'west' ? 'docked_west' : 'docked_east';
      const destState = destSide === 'east' ? 'docked_east' : 'docked_west';
      if (cage.userData.dockState !== originState) {
        this.ridingCage.departed = true;
      }
      // The cage origin is its floor, level with the ferry stages when docked.
      this.playerPos.copy(cage.position);
      this.playerGroup.position.copy(this.playerPos);
      this.playerYaw = destSide === 'east' ? Math.PI * 0.5 : -Math.PI * 0.5;
      this.playerGroup.rotation.y = this.playerYaw;
      this.playerAvatar?.update?.(dt, {
        speed: 0,
        walkPhase: this.walkPhase || 0,
        time: this.elapsed,
        wade: 0,
        grounded: true,
        turnBank: 0
      });
      if (this.ridingCage.departed && cage.userData.dockState === destState) {
        const destX = destSide === 'east' ? 49.6 : -49.6;
        const destZ = 0;
        this.ridingCage = null;
        detail(this.audio,'chains');
        this.playerPos.set(destX, getFloor15WalkableHeight(destX, destZ), destZ);
        this.playerVel.set(0, 0, 0);
        this.playerAvatar?.setForm?.('combat', { animate: false });
        this.cb.onToast?.(say(
          `🚠 已抵達${destX > 0 ? '東岸採鹽村・索爾特崖' : '西岸主城・布萊恩港'}渡口！`,
          `🚠 Arrived at ${destX > 0 ? 'Saltledge (East Salt Village)' : 'Brinehold (Main Town)'} Cableway!`
        ), 'good');
      }
      return;
    }

    // Platform waiting queue: auto-board when a cage docks, cancel if player walks away or wind halts service
    if (this.waitingForCage) {
      const wf = this.waitingForCage;
      const wDist = Math.hypot(this.playerPos.x - wf.stationX, this.playerPos.z - wf.stationZ);
      const weather = WEATHERS[this.weatherIdx];
      const maxWind = this.state.world_flags.flag_f015_cableway_reinforced ? 16.0 : 14.0;
      if (wDist > 6.5 || weather.wind > maxWind) {
        this.waitingForCage = null;
      } else {
        const docked = this._findDockedCage(wf.side);
        if (docked) {
          this._boardCableCage(docked, wf.side);
          return;
        }
      }
    }

    if (!this.isPlayCam() || this.paused) return;

    // A cage pulling in nudges whoever stands in its berth back onto the stage.
    if (this._insideCage(this.playerPos.x, this.playerPos.z, this.playerPos.y)) {
      const inland = Math.sign(this.playerPos.x) || 1;
      this.playerPos.x += inland * Math.min(4 * dt, 0.4);
    }

    // Input vector relative to camera yaw (S08 action-bridge + arrow keys + mobile virtual joystick)
    let ix = this.touchMove.x, iz = this.touchMove.z;
    if (this.bridgeMoves.forward || this.keys['ArrowUp']) iz += 1;
    if (this.bridgeMoves.back || this.keys['ArrowDown']) iz -= 1;
    if (this.bridgeMoves.left || this.keys['ArrowLeft']) ix -= 1;
    if (this.bridgeMoves.right || this.keys['ArrowRight']) ix += 1;

    // The surface object is reused when crossing the disc boundary.
    this._surfaceScratch.footing = null;
    const surf = getFloor15Surface(this.playerPos.x, this.playerPos.z, this.playerPos.y, this.waterY, this._surfaceScratch);
    // Check slime puddles from Reef-Mist Monitor (friction 0.22!)
    let effFriction = surf.friction;
    for (let i = 0; i < this.slimePatches.length; i++) {
      const sl = this.slimePatches[i];
      if (Math.hypot(this.playerPos.x - sl.x, this.playerPos.z - sl.z) < 3.6) {
        effFriction = 0.22;
        surf.surfaceZh = '礁霧蜥黏液地（friction 0.22！）';
      }
    }
    // Hemp-Cleat Boots clamp minimum traction to 0.56!
    if (this.state.hasBoots && effFriction < 0.56) {
      effFriction = 0.56;
    }
    surf.effFriction = effFriction;
    this.currentSurface = surf;

    // Several core places share one map zone, so each is noted when the hero really walks up to it
    const seen = this.state.visitedSites || (this.state.visitedSites = {});
    for (const l of CORE_PLACES) {
      if (!seen[l.id] && Math.hypot(l.x - this.playerPos.x, l.z - this.playerPos.z) < 25) seen[l.id] = true;
    }

    // S13 Exploration Visit/Walk Recording
    if (surf.zone !== this.lastZoneId) {
      this.exploration?.walkRoute?.(this.lastZoneId, surf.zone);
      this.exploration?.visitLocal?.(surf.zone);
      if (typeof surf.zone === 'string' && surf.zone.startsWith('disc_')) {
        seen[surf.zone.slice(5)] = true;
      }
      this.lastZoneId = surf.zone;
    }
    // The name of the place, as you set foot in it (ground and friction stay in the surface pill)
    const arrived = this.placeTitles.step(placeAt(surf, this.playerPos.x, this.playerPos.z, {
      places: this.disc?.places, names: OUTER_PLACE_NAMES_EN, landmarks: LANDMARKS, isEn: isEn()
    }), this.elapsed);
    if (arrived) this.cb.onPlaceTitle?.(arrived.title, arrived.line);

    // Water depth drag (-25% unarmored/plate vs -6% Brine-Mist Coat!)
    let landed = false, fallSpeed = this.playerVel.y;
    const waterDepth = Math.max(0, this.waterY - this.playerPos.y);
    let speedMult = 1.0;
    if (waterDepth > 0.35) {
      speedMult = this.state.hasCoat ? 0.94 : 0.75;
    }
    const wantsSprint = this.bridgeSprint || this.keys['ShiftRight'];
    const isMovingInput = Math.hypot(ix, iz) > 0.05;
    let sprintingActive = wantsSprint && isMovingInput;
    if (this.statsSys && this.staminaState && this.derivedStats) {
      this._refreshDerivedStats(false);
      let inCombat = false;
      const pxC = this.playerPos.x, pzC = this.playerPos.z;
      for (let i = 0; i < this.monsters.length; i++) {
        const m = this.monsters[i];
        if (!m.alive || !m.mesh.visible) continue;
        const mdx = m.pos.x - pxC, mdz = m.pos.z - pzC;
        if (mdx * mdx + mdz * mdz < 256) { inCombat = true; break; }
      }
      this.staminaState = this.statsSys.tickStamina(
        this.staminaState,
        dt,
        { grounded: this.onGround, sprinting: sprintingActive, in_combat: inCombat, climbing: false },
        this.derivedStats
      );
      sprintingActive = this.staminaState.sprinting;
    }
    const baseSpeed = (sprintingActive ? 12.6 : 8.2) * speedMult;

    // Smooth camera-basis movement with authentic surface traction damping
    const fwdX = -Math.sin(this.camYaw), fwdZ = -Math.cos(this.camYaw);
    const rightX = Math.cos(this.camYaw), rightZ = -Math.sin(this.camYaw);
    let moveX = fwdX * iz + rightX * ix;
    let moveZ = fwdZ * iz + rightZ * ix;
    const mag = Math.hypot(moveX, moveZ);
    if (this.camMode === 'first') {
      if (mag > 0.01) { moveX /= mag; moveZ /= mag; }
      this.playerYaw = Math.atan2(fwdX, fwdZ);
    } else if (mag > 0.01) {
      moveX /= mag; moveZ /= mag;
      const targetYaw = Math.atan2(moveX, moveZ);
      let diff = targetYaw - this.playerYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.playerYaw += diff * Math.min(1, dt * 12);
    }

    const accel = 4.0 + effFriction * 16.0; // Low friction (0.24) = tangible slide momentum!
    if (this._dodgeDashTimer > 0) {
      // Fast out of the start, easing into the walk again; the stick does not bend a roll
      const k = this._dodgeDashTimer / DODGE_TIME;
      const pace = (4 + 8.5 * Math.sqrt(k)) * speedMult;
      this.playerVel.x = this._dodgeDashDir.x * pace;
      this.playerVel.z = this._dodgeDashDir.z * pace;
      if (this.camMode !== 'first') this.playerYaw = Math.atan2(this._dodgeDashDir.x, this._dodgeDashDir.z);
    } else if (lungeSpeed > 0.1) {
      // Collision-safe Sword Skill Root-Motion Lunge (resolved against all colliders below!)
      this.playerVel.x = Math.sin(this.playerYaw) * lungeSpeed;
      this.playerVel.z = Math.cos(this.playerYaw) * lungeSpeed;
    } else {
      const delaySlow = this.combatPhase === 'post_motion_delay' ? 0.28 : 1.0;
      this.playerVel.x = THREE.MathUtils.lerp(this.playerVel.x, moveX * baseSpeed * delaySlow, Math.min(1, dt * accel));
      this.playerVel.z = THREE.MathUtils.lerp(this.playerVel.z, moveZ * baseSpeed * delaySlow, Math.min(1, dt * accel));
    }

    // Apply horizontal motion with circular floor boundary & steep cliff guard
    let nx = this.playerPos.x + this.playerVel.x * dt;
    let nz = this.playerPos.z + this.playerVel.z * dt;
    const rad = Math.hypot(nx, nz);
    const walkR = this.disc?.ready ? WALK_R : 316;
    if (rad > walkR) {
      nx *= walkR / rad;
      nz *= walkR / rad;
    }

    if (this.onNiche) {
      // Constrain player safely on the +20m Shelter Niche ledge
      nx = THREE.MathUtils.clamp(nx, this.onNiche.x - 3.2, this.onNiche.x + 3.2);
      nz = THREE.MathUtils.clamp(nz, this.onNiche.z - 3.8, this.onNiche.z + 3.8);
      this.playerPos.set(nx, this.onNiche.y, nz);
      this.onGround = true;
    } else {
      // Bidirectional cliff rim & steep-wall sliding guard (blocks walking down off cliffs AND climbing up!)
      if (this._isCliffBlocked(this.playerPos.x, this.playerPos.z, nx, nz, !this.onGround)) {
        const blkX = this._isCliffBlocked(this.playerPos.x, this.playerPos.z, nx, this.playerPos.z, !this.onGround);
        const blkZ = this._isCliffBlocked(this.playerPos.x, this.playerPos.z, this.playerPos.x, nz, !this.onGround);
        if (!blkX && blkZ) {
          nz = this.playerPos.z;
          this.playerVel.z = 0;
        } else if (!blkZ && blkX) {
          nx = this.playerPos.x;
          this.playerVel.x = 0;
        } else {
          nx = this.playerPos.x;
          nz = this.playerPos.z;
          this.playerVel.x *= 0.2;
          this.playerVel.z *= 0.2;
        }
      }
      // Resolve solid architecture, prop, steel-pillar, NPC & monster colliders (anti-clipping!)
      const preX = nx, preZ = nz;
      const resolved = this._resolveHorizontalColliders(nx, nz, this.playerPos.y, this.playerRadius, true);
      nx = resolved.x;
      nz = resolved.z;
      if (resolved.hit && this._isCliffBlocked(this.playerPos.x, this.playerPos.z, nx, nz, !this.onGround)) {
        nx = this.playerPos.x; // never let one obstacle push the body into another
        nz = this.playerPos.z;
      }
      if (resolved.hit) {
        // Project velocity onto wall tangent so player slides smoothly without jittering into walls
        const corrX = nx - preX, corrZ = nz - preZ;
        const cLen = Math.hypot(corrX, corrZ);
        if (cLen > 1e-4) {
          const nrmX = corrX / cLen, nrmZ = corrZ / cLen;
          const vn = this.playerVel.x * nrmX + this.playerVel.z * nrmZ;
          if (vn < 0) {
            this.playerVel.x -= vn * nrmX;
            this.playerVel.z -= vn * nrmZ;
          }
        }
      }
      const gndY = getFloor15WalkableHeight(nx, nz, this.playerPos.y);
      this.playerVel.y -= 20.0 * dt;
      fallSpeed = this.playerVel.y;
      // Over deep water the body plunges, comes back up and floats chest-deep instead of dropping to the bed.
      const deep = this.waterY - gndY > 2.2 && this.playerPos.y < this.waterY + 0.3, floatY = this.waterY - 1.3 + 0.04 * Math.sin(this.elapsed * 2.1);
      if (deep && this.playerPos.y < floatY) {
        this.playerVel.y += 20.0 * dt;
        this.playerVel.y += (Math.min(2.4, (floatY - this.playerPos.y) * 4) - this.playerVel.y) * Math.min(1, dt * 11);
        if (Math.abs(this.playerVel.y) < 0.8) this.onGround = true;
      }
      this._swimT = deep ? (this._swimT || 0) + dt : this.onGround ? 0 : this._swimT || 0;
      let ny = this.playerPos.y + this.playerVel.y * dt;
      if (ny <= gndY) {
        ny = gndY;
        landed = !this.onGround;
        this.playerVel.y = 0; this.onGround = true;
      }
      this.playerPos.set(nx, ny, nz);
    }

    // Deep High-Tide Flood Safety Rescue (canon: never unfairly softlock, emergency hoist to +20m Niche!)
    // A few seconds afloat, then the wardens' line; also straight away if anything still holds the body far under.
    const swept = !this.onNiche && (this._swimT > 4 || this.waterY > this.playerPos.y + 4.5);
    if (swept) {
      this._swimT = 0;
      detail(this.audio,'rescue');
    }
    if (swept && outside(this.playerPos.x, this.playerPos.z)) {
      this.state.hp = Math.max(120, this.state.hp - 95);
      const refuge = this.disc.refuge(this.playerPos.x, this.playerPos.z);
      this.playerPos.set(refuge.x, refuge.y, refuge.z);
      this.playerVel.set(0, 0, 0);
      this.audio.playBronzeBell(2);
      this.cb.onToast?.(say(
        `🌊 怒潮淹頂！你被巡潮人拉上「${refuge.name}」避險（-95 HP）。`,
        `🌊 Swept by the surge! Tide wardens hauled you up to ${refuge.name} (-95 HP).`
      ), 'warn');
    } else if (swept) {
      this.state.hp = Math.max(120, this.state.hp - 95);
      const refuge = nicheById('central');
      this.onNiche = { id: refuge.id, x: refuge.x, y: NICHE_FLOOR_Y, z: refuge.z };
      this.playerPos.set(refuge.x, NICHE_FLOOR_Y, refuge.z);
      this.playerVel.set(0, 0, 0);
      this.audio.playBronzeBell(2);
      this.cb.onToast?.(say(
        '🌊 怒潮淹頂！你緊急抓起繩索攀上「中央避潮石龕（+20m）」避險（-95 HP）！',
        '🌊 Swept by the surge! Grabbed the rescue line up to Central Shelter Niche (+20m) (-95 HP)!'
      ), 'warn');
    }

    if (surf.safe && this.state.hp < this.state.hpMax) {
      this.state.hp = Math.min(this.state.hpMax, this.state.hp + dt * 48);
    }

    // Footstep sound & Avatar animation
    const horizSpd = Math.hypot(this.playerVel.x, this.playerVel.z);
    const water = surfaceAtFeet(this);
    this.waterMotion.update(this.audio,this.playerPos,this.playerPos.y,water,fallSpeed,horizSpd,dt);
    footwork(this,horizSpd,landed,fallSpeed,dt);
    if (landed && !this.waterMotion.wet) this.audio.jump?.(true, getFloor15Surface(this.playerPos.x,this.playerPos.z,this.playerPos.y,this.waterY).surface,false);
    if (this.onGround && horizSpd > 1.4) {
      this.stepTimer -= dt * (horizSpd / 6.5);
      if (this.stepTimer <= 0) {
        this.stepTimer = 0.44;
        if (!this.waterMotion.step(this.audio,horizSpd)) {
          const footing = surf.footing || (surf.surfaceZh?.includes('草') ? 'grass' : surf.surface);
          if (footing==='soil') detail(this.audio,'soil');
          else this.audio.playFootstep(footing);
          if (!landed && this._rainWetness > .3 && !this.disc?.inHollow?.(this.playerPos)) {
            detail(this.audio,'rainStep',{gain:this._rainWetness * Math.min(1,horizSpd/9)});
          }
        }
      }
    }
    this.playerGroup.position.copy(this.playerPos);
    this.playerGroup.rotation.y = this.playerYaw;
    this.walkPhase = (this.walkPhase || 0) + dt * horizSpd * 1.45;
    const normSpeed = Math.min(1.2, horizSpd / 10);
    const wadeAmt = Math.min(1, waterDepth / 1.2);
    if (this.playerAvatar?.update) {
      this.playerAvatar.update(this._poseDt ?? dt, {
        speed: normSpeed,
        walkPhase: this.walkPhase,
        time: this.elapsed,
        wade: wadeAmt,
        grounded: this.onGround,
        turnBank: 0
      });
    } else if (this.playerRig?.updatePose) {
      this.playerRig.updatePose({
        speed: Math.min(1, horizSpd / 10),
        walkPhase: this.walkPhase,
        time: this.elapsed,
        combatReady: !surf.safe || this.attackAnim > 0,
        attackType: this.attackAnim > 0 ? (this.skillCd > 3.6 ? 'skill' : 'attack') : 'none',
        attackProg: this.attackAnim > 0 ? (1 - this.attackAnim / 0.35) : 0,
        wading: wadeAmt
      });
    }

    // Sample Open World blade trail AFTER avatar pose update so the ribbon stays locked to the blade (zero 1-frame lag)
    if (this.activeSkillTimeline) {
      this._sampleSkillArc(this.activeSkillTimeline);
      this._lightTrailActive = true;
    } else if (this._lightArc && this.attackAnim > 0.09 && this.attackAnim < 0.26) {
      this._lastBladeTipY = this.playerPos.y + 1.35;
      this._drawArc(this._lightArc, (0.26 - this.attackAnim) / WORLD_ARC_SECONDS);
      this._lightTrailActive = true;
    } else if (this._lightTrailActive) {
      this._lightTrailActive = false;
      this.combatFx?.endTrail();
    }
  }

  _updateMonstersAndWorld(dt) {
    const pxW = this.playerPos.x, pzW = this.playerPos.z;
    const camX = this.camera.position.x, camZ = this.camera.position.z;
    const inCore = this.camMode === 'orbit' || (pxW * pxW + pzW * pzW) < 520 * 520 || (camX * camX + camZ * camZ) < 520 * 520;

    if (inCore) {
      // Update Ore & fill_node cooldowns
      for (const it of this.interactables) {
        if (it.type === 'ore' && it.cooldown > 0) {
          it.cooldown = Math.max(0, it.cooldown - dt);
          if (it.cooldown === 0) this._syncOreVeinScale(it.oreIdx, 1.0);
        } else if (it.type === 'fill_node' && it.cooldown > 0) {
          it.cooldown = Math.max(0, it.cooldown - dt);
          if (it.cooldown === 0) {
            const nv = this.mapFill?.nodeVisuals?.get(it.id);
            if (nv) nv.holder.scale.setScalar(1.0);
          }
        }
      }
    }

    // Decay slime patches
    for (let i = this.slimePatches.length - 1; i >= 0; i--) {
      this.slimePatches[i].life -= dt;
      if (this.slimePatches[i].life <= 0) {
        this.scene.remove(this.slimePatches[i].mesh);
        this.slimePatches.splice(i, 1);
      }
    }

    // Update all 5 canonical monster species AI & animation (skip when far out in outer disc)
    if (inCore) for (const m of this.monsters) {
      if (!m.alive) {
        if (m.rewardPending) continue;
        m.respawnTimer -= dt;
        if (m.respawnTimer <= 0 && m.respawnTimer > -500) {
          m.rewardLife = fieldRewards.life(m.rewardSpawn, m.def.id);
          if (m.rewardLife?.wait) {
            m.respawnTimer = m.rewardLife.wait / 1000;
            continue;
          }
          m.alive = true;
          m.hp = m.def.hpMax;
          m.pos.copy(m.home);
          m.flushed = false;
          m.distractedPos = null;
          m.mesh.visible = true;
        }
        continue;
      }

      // Submerge low-elevation monsters gracefully during High Tide + >125m distance culling for 60 FPS!
      const underHighTide = !m.def.flying && this.waterY > m.home.y + 3.5;
      const distSqToP = (this.playerPos.x - m.pos.x) ** 2 + (this.playerPos.z - m.pos.z) ** 2;
      const isHeavyMob = m.def.id === 'highland_wolf' || m.def.id === 'ruin_sentinel';
      const maxMobDist = isHeavyMob ? 65 : 72;
      const camDistSq = (this.camera.position.x - m.pos.x) ** 2 + (this.camera.position.z - m.pos.z) ** 2;
      const cullDistSq = this.camMode === 'orbit' ? (isHeavyMob ? 95 * 95 : 165 * 165) : maxMobDist * maxMobDist;
      const nearCheckSq = this.camMode === 'qa' ? Math.min(distSqToP, camDistSq) : (this.camMode === 'orbit' ? camDistSq : distSqToP);
      const onCliffHideFloor = this.camMode !== 'orbit' && this.playerPos.y > 24 && this.camera.position.y > 26 && m.pos.y < 6 && camDistSq > 55 * 55;
      const culled = underHighTide || onCliffHideFloor || nearCheckSq > cullDistSq;
      m.mesh.visible = !culled;
      if (underHighTide || (culled && distSqToP > 155 * 155)) continue;
      // Throttle invisible 65-155m monsters to ~5 Hz so off-screen patrols don't burn per-frame physics CPU
      let stepDt = dt;
      if (culled) {
        m._cullDt = (m._cullDt || 0) + dt;
        if (m._cullDt < 0.2) continue;
        stepDt = Math.min(0.25, m._cullDt);
        m._cullDt = 0;
      } else {
        m._cullDt = 0;
      }

      const distToP = Math.sqrt(distSqToP);
      const yDiff = Math.abs(this.playerPos.y - m.pos.y);
      const prevX = m.pos.x;
      const prevZ = m.pos.z;

      if (m.distractedPos) {
        this.attackTokenPool.releaseToken(m.idx);
        m.isWindingUp = false;
        // Stealth decoy lured! Walk to decoy salt crust instead of attacking player
        const dx = m.distractedPos.x - m.pos.x, dz = m.distractedPos.z - m.pos.z;
        const d = Math.hypot(dx, dz);
        if (d > 1.2) {
          m.pos.x += (dx / d) * m.def.speed * stepDt;
          m.pos.z += (dz / d) * m.def.speed * stepDt;
          m.mesh.rotation.y = Math.atan2(dx, dz);
        }
      } else if (!this.currentSurface.safe && !this.onNiche && !this.ridingCage && distToP < m.def.aggroRange && yDiff < 5.0) {
        // Chase, Token-Gated Attack Telegraph & Flank Circling (v4.0 ZeroGcAttackTokenPool!)
        const dx = this.playerPos.x - m.pos.x, dz = this.playerPos.z - m.pos.z;
        this.lastFoeAt = this.elapsed;
        m.mesh.rotation.y = Math.atan2(dx, dz);
        if (m.isWindingUp) {
          // 0.55s Crimson Telegraph Windup (dodge with Shift for Just-Evade or strike to Clash Parry!)
          m.windupTimer -= stepDt;
          this.warnings.progress(m, 1 - m.windupTimer / 0.55);
          if (m.windupTimer <= 0) {
            this.warnings.land(m);
            m.isWindingUp = false;
            m.strikeAnimTimer = 0.62;
            m.atkTimer = 2.1;
            this.attackTokenPool.releaseToken(m.idx);
            if (distToP <= m.def.attackRange + 1.4 && this.dodgeTimer <= 0) {
              if (this.guardParryWindow > 0) {
                this.guardParryWindow = 0;
                this.burstEnergy = Math.min(100, this.burstEnergy + 30);
                m.atkTimer = 3.2;
                this.playerAvatar?.playAction?.('ParryDeflect', { fadeIn: 0.04, duration: 0.42, loop: false });
                this._land({ crit: true });
                this._tmpGlyphPos.set(this.playerPos.x + Math.sin(this.playerYaw) * 0.8, this.playerPos.y + 1.2, this.playerPos.z + Math.cos(this.playerYaw) * 0.8);
                this.combatFx?.spawnGlyph('hex', this._tmpGlyphPos, null, 0xfde047, 2.2, 0, 0.24);
                this.worldAttackFx?.onGuardParry({ playerPos: this.playerPos, yaw: this.playerYaw });
                this.audio.playParryClash?.(contact(this,m.pos));
                this._spawnFloatingText(this.playerPos.x, this.playerPos.y + 2.35, this.playerPos.z, 'JUST PARRY! +30%', '#7deaff');
                this._emitHud();
                continue;
              }
              const guarded = this.guardTimer > 0;
              const rawDmg = Math.max(18, Math.round(m.def.atk * (this.state.hasCoat ? 0.84 : 1.0)));
              const dmg = guarded ? Math.max(5, Math.round(rawDmg * 0.30)) : rawDmg;
              this.state.hp = Math.max(0, this.state.hp - dmg);
              const incoming=contact(this,m.pos);
              if (guarded) this.audio.block(incoming); else this.audio.playHit(false,incoming);
              this.feel.emit(guarded ? 'guard' : 'hurt');
              if (!guarded) this.playerAvatar?.hurt?.();
              this.vfxPool?.spawnSparks(this.playerPos.x, this.playerPos.y + 1.0, this.playerPos.z, guarded ? 16 : 20, guarded ? 0xffd27a : 0xff4d6d, 0.9);
              this._spawnFloatingText(this.playerPos.x, this.playerPos.y + 2.2, this.playerPos.z, guarded ? `GUARD -${dmg}` : `-${dmg}`, guarded ? '#ffd27a' : '#ff5268');
              if (m.def.waterJet && (!this._lastJetToast || this.elapsed - this._lastJetToast > 5.0)) {
                this._lastJetToast = this.elapsed;
                this.cb.onToast?.(say(
                  '💦 潮穴巨螯蝦噴出高壓物理水柱！側閃避開直線彈道！',
                  '💦 Tide-Hollow Lobster fired a high-pressure water jet! Sidestep out of line!'
                ), 'warn');
              }
              if (this.state.hp <= 0) {
                // Non-softlock recovery to Brinehold Teleport Gate
                this.state.hp = this.state.hpMax;
                this.teleportTo('plaza');
                this.cb.onToast?.(say(
                  '💎 HP 歸零前觸發緊急轉移結晶！已送回布萊恩港轉移門廣場。',
                  '💎 Emergency Teleport Crystal triggered! Returned safely to Brinehold Teleport Gate Plaza.'
                ), 'warn');
              }
              this._emitHud();
            }
          }
        } else if (distToP > m.def.attackRange) {
          m.pos.x += (dx / distToP) * m.def.speed * stepDt;
          m.pos.z += (dz / distToP) * m.def.speed * stepDt;
        } else {
          m.atkTimer -= stepDt;
          if (m.atkTimer <= 0 && this.attackTokenPool.requestToken(m.idx)) {
            m.isWindingUp = true; this.audio.warn(this.playerPos, m.pos, this.camera);
            m.windupTimer = 0.55; // 0.55s readable telegraph window!
            this.warnings.show(m, { x: m.pos.x, y: m.pos.y, z: m.pos.z, radius: m.def.attackRange + 1.4 });
          } else {
            // Waiting for Attack Token: strafe menacingly around player's flank!
            const strafeSpd = m.def.speed * 0.52 * m.flankSign;
            m.pos.x += (-dz / Math.max(0.1, distToP)) * strafeSpd * stepDt;
            m.pos.z += (dx / Math.max(0.1, distToP)) * strafeSpd * stepDt;
          }
        }
        // Reef-Mist Monitor drops slippery brine slime puddle (friction 0.22!)
        if (m.def.leavesSlime) {
          m.slimeTimer -= stepDt;
          if (m.slimeTimer <= 0 && this.slimePatches.length < 6) {
            m.slimeTimer = 6.5;
            const sm = new THREE.Mesh(this._sharedSlimeGeo, this._sharedSlimeMat);
            sm.rotation.x = -Math.PI / 2;
            sm.position.set(m.pos.x, getFloor15Height(m.pos.x, m.pos.z) + 0.08, m.pos.z);
            this.scene.add(sm);
            this.slimePatches.push({ x: m.pos.x, z: m.pos.z, mesh: sm, life: 14 });
          }
        }
      } else {
        this.attackTokenPool.releaseToken(m.idx);
        m.isWindingUp = false;
        // Multi-waypoint patrol routes (fallback to gentle loop around home)
        let tx, tz;
        if (m.patrolPts && m.patrolPts.length > 0) {
          const wp = m.patrolPts[m.patrolIdx % m.patrolPts.length];
          tx = wp[0]; tz = wp[1];
          if (Math.hypot(tx - m.pos.x, tz - m.pos.z) < 1.2) {
            m.patrolIdx = (m.patrolIdx + 1) % m.patrolPts.length;
          }
        } else {
          const ang = this.elapsed * 0.55 + m.home.x;
          tx = m.home.x + Math.cos(ang) * 3.5;
          tz = m.home.z + Math.sin(ang) * 3.5;
        }
        const dx = tx - m.pos.x, dz = tz - m.pos.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.3) {
          m.pos.x += (dx / d) * 1.9 * stepDt;
          m.pos.z += (dz / d) * 1.9 * stepDt;
          m.mesh.rotation.y = Math.atan2(dx, dz);
        }
      }
      m.moveSpeed = stepDt > 1e-4 ? Math.hypot(m.pos.x - prevX, m.pos.z - prevZ) / stepDt : 0;

      // Keep ground monsters out of steel pillars, dam walls, each other, and player body!
      if (!m.def.flying) {
        const mr = m.def.elite ? 1.65 : (m.def.id === 'hollow_lobster' ? 1.15 : 0.92);
        const mRes = this._resolveHorizontalColliders(m.pos.x, m.pos.z, m.pos.y, mr, true, m);
        m.pos.x = mRes.x;
        m.pos.z = mRes.z;
        this._keepMonsterOnGround(m, prevX, prevZ, mr, stepDt);
        // Also prevent monster from stepping inside player capsule
        if (Math.abs(this.playerPos.y - m.pos.y) < 2.2) {
          const pdx = m.pos.x - this.playerPos.x;
          const pdz = m.pos.z - this.playerPos.z;
          const minPD = mr + this.playerRadius + 0.15;
          const pdSq = pdx * pdx + pdz * pdz;
          if (pdSq < minPD * minPD && pdSq > 1e-4) {
            const pd = Math.sqrt(pdSq);
            m.pos.x = this.playerPos.x + (pdx / pd) * minPD;
            m.pos.z = this.playerPos.z + (pdz / pd) * minPD;
          }
        }
      }

      m.pos.y = getFloor15WalkableHeight(m.pos.x, m.pos.z, m.pos.y);
      // Organic breathing + crimson attack telegraph recoil + hit-flash micro-stagger (Template 5)
      if (m.hitFlash > 0) m.hitFlash = Math.max(0, m.hitFlash - stepDt);
      if (m.strikeAnimTimer > 0) m.strikeAnimTimer = Math.max(0, m.strikeAnimTimer - stepDt);
      // Skip skeletal mixer, limb bone updates & HP bar projection for culled (invisible) monsters!
      if (!m.mesh.visible) continue;
      const animCtrl = m.mesh.userData.animCtrl;
      const glbVisual = m.mesh.userData.glbVisual;
      const breathe = animCtrl ? 0 : Math.sin(this.elapsed * 3.1 + m.idx * 1.3) * 0.032;
      const windupLift = (!animCtrl && m.isWindingUp) ? (0.18 + Math.sin(this.elapsed * 38) * 0.05) : 0;
      m.mesh.position.set(m.pos.x, m.pos.y + breathe + windupLift, m.pos.z);
      const telegraphScale = m.isWindingUp ? (1.05 + Math.sin(this.elapsed * 34) * 0.03) : (m.hitFlash > 0 ? 0.95 : 1.0);
      m.mesh.scale.setScalar(telegraphScale);

      if (animCtrl) {
        if (m.hitFlash > 0.08) {
          animCtrl.play('hit', { loop: false, timeScale: 1.25, fade: 0.08 });
        } else if (m.strikeAnimTimer > 0) {
          animCtrl.play('attack', { loop: false, timeScale: 1.20, fade: 0.08 });
        } else if (m.isWindingUp) {
          animCtrl.play('windup', { loop: true, timeScale: 1.15, fade: 0.12 });
        } else if (m.moveSpeed > 2.6) {
          animCtrl.play('run', { loop: true, timeScale: 1.12, fade: 0.16 });
        } else if (m.moveSpeed > 0.35) {
          animCtrl.play('walk', { loop: true, timeScale: 1.0, fade: 0.18 });
        } else {
          animCtrl.play('idle', { loop: true, timeScale: 1.0, fade: 0.22 });
        }
        animCtrl.mixer.update(stepDt);
      } else if (glbVisual) {
        // Lively procedural motion for unrigged shared GLBs (canyon wyvern hover/bank & cave arthropod scuttle)
        const gaitAmp = Math.min(1.0, m.moveSpeed / 3.0);
        if (m.def.flying) {
          glbVisual.position.y = Math.sin(this.elapsed * 3.4 + m.idx * 1.7) * 0.42;
          glbVisual.rotation.z = Math.sin(this.elapsed * 2.1 + m.idx) * 0.16;
          glbVisual.rotation.x = m.isWindingUp ? 0.28 : (0.08 + gaitAmp * 0.14);
        } else {
          glbVisual.position.y = Math.abs(Math.sin(this.elapsed * 8.0 + m.idx)) * 0.08 * gaitAmp;
          glbVisual.rotation.z = Math.sin(this.elapsed * 8.0 + m.idx) * 0.06 * gaitAmp;
          glbVisual.rotation.x = m.isWindingUp ? -0.22 : (m.strikeAnimTimer > 0 ? 0.24 : 0);
        }
      }

      // Velocity-coupled Alternating Tripod/Tetrapod Gait & Wing Flapping (zero sliding statues!)
      const limbs = m.mesh.userData.limbs;
      if (limbs) {
        const gaitAmp = Math.min(1.0, m.moveSpeed / 3.0);
        for (let i = 0; i < limbs.length; i++) {
          const l = limbs[i];
          if (m.def.flying) {
            l.rotation.z = (i === 0 ? 1 : -1) * Math.sin(this.elapsed * 9.5 + m.idx) * 0.58;
          } else {
            const side = i % 2 === 0 ? 1 : -1;
            const phase = this.elapsed * (8.5 + gaitAmp * 4.5) + Math.floor(i / 2) * Math.PI + (side > 0 ? 0 : Math.PI);
            l.rotation.y = Math.sin(phase) * (0.04 + 0.28 * gaitAmp) * side;
            l.rotation.x = Math.max(0, Math.cos(phase)) * (0.04 + 0.24 * gaitAmp) + (m.isWindingUp && i < 2 ? -0.45 : 0);
          }
        }
      }
      if (m.mesh.userData.hpWrap) {
        const showHp = !this.burst.cutting && (distSqToP <= 32 * 32 || m.hp < m.def.hpMax);
        m.mesh.userData.hpWrap.visible = showHp;
        if (showHp) {
          m.mesh.userData.hpWrap.lookAt(this.camera.position);
          const ratio = Math.max(0.001, m.hp / m.def.hpMax);
          m.mesh.userData.hpFill.scale.x = ratio;
          m.mesh.userData.hpFill.position.x = -(1 - ratio) * 1.01;
        }
      }
    }

    // Update NPC Quest Markers + 3-tier Zero-GC Distance LOD (<28m shared GLB / 28-85m proxy / >85m hidden!)
    const isOrbit = this.camMode === 'orbit' || this.camera.position.y > 160;
    if (inCore) {
      const npcAlwaysNear = this.camMode === 'qa' || this.camMode === 'orbit';
      for (let idx = 0; idx < this.npcs.length; idx++) {
        const n = this.npcs[idx];
        const dSq = (this.playerPos.x - n.def.x) ** 2 + (this.playerPos.z - n.def.z) ** 2;
        const camDSq = (this.camera.position.x - n.def.x) ** 2 + (this.camera.position.z - n.def.z) ** 2;
        const bestDSq = npcAlwaysNear ? camDSq : Math.min(dSq, camDSq);
        if (bestDSq >= 85 * 85 && !isOrbit) {
          n.mesh.visible = false;
          continue;
        }
        n.mesh.visible = true;
        const reach = n.rig ? 45 : 28;
        const showGlb = !!n.glbVisual && !isOrbit && bestDSq < reach * reach;
        if (showGlb && n.rig) n.rig.update(dt, this.playerPos, this.talkingNpcId === n.def.id);
        if (n.glbVisual) n.glbVisual.visible = showGlb;
        if (n.mesh.userData.procBody) n.mesh.userData.procBody.visible = !showGlb;

        const hasAction = n.def.questIds.some(qid => this.state.quests[qid]?.status !== 'completed');
        if (n.mesh.userData.nameplate) n.mesh.userData.nameplate.visible = !isOrbit && bestDSq < 36 * 36;
        if (n.mesh.userData.ring) n.mesh.userData.ring.visible = !isOrbit && bestDSq < 36 * 36;
        if (n.mesh.userData.questMarker) {
          n.mesh.userData.questMarker.visible = hasAction && !isOrbit && bestDSq < 48 * 48;
          n.mesh.userData.questMarker.position.y = 3.65 + Math.sin(this.elapsed * 3.2) * 0.16;
        }
      }

      // Distance-cull 6 basalt cliff spatial chunks (>175m in play cam!) & distant hero/building groups
      const cliffChunks = this.animRefs?.cliffChunks;
      if (cliffChunks?.length) {
        for (let i = 0; i < cliffChunks.length; i++) {
          const ch = cliffChunks[i];
          if (isOrbit) {
            ch.mesh.visible = true;
          } else {
            const cx = this.camera.position.x - ch.cx;
            const cz = this.camera.position.z - ch.cz;
            ch.mesh.visible = (cx * cx + cz * cz) <= 175 * 175;
          }
        }
      }
      const nearBossSluice = this._isSluiceShown(camX, camZ);
      if (this.animRefs?.bossLabyrinth) this.animRefs.bossLabyrinth.visible = nearBossSluice;
      if (this.animRefs?.sluiceGate) this.animRefs.sluiceGate.visible = nearBossSluice;
      if (this.animRefs?.saltledgePanIm) {
        this.animRefs.saltledgePanIm.visible = isOrbit || (((camX - 86) * (camX - 86) + (camZ + 2) * (camZ + 2)) <= 155 * 155);
      }
      this.town.update(this.camera);
      this.flames.update(this.elapsed);
      this.flora.update(this.camera.position, this.elapsed, false, this.camera);

      // Distance-cull floating 3D landmark sprites in play cam (all visible in Orbit Overview!)
      for (let i = 0; i < this.landmarkLabels.length; i++) {
        const lb = this.landmarkLabels[i];
        if (isOrbit) {
          lb.sprite.visible = true;
        } else {
          const lx = camX - lb.x;
          const lz = camZ - lb.z;
          lb.sprite.visible = (lx * lx + lz * lz) <= 85 * 85;
        }
      }

      // Refresh cableway station prompts (cached 2-station list instead of scanning all ~107 interactables)
      const cables = this._cableInteractables ??= this.interactables.filter((it) => it.type === 'cableway');
      for (let i = 0; i < cables.length; i++) {
        const it = cables[i];
        const destLabel = it.side === 'west' ? '東岸索爾特崖' : '西岸布萊恩港';
        const destEn = it.side === 'west' ? 'Saltledge (East)' : 'Brinehold (West)';
        const docked = this._findDockedCage(it.side);
        const waiting = this.waitingForCage?.side === it.side;
        if (docked) {
          if (it._cState !== 'docked') {
            it._cState = 'docked';
            it.label = `[E] 登上主懸索吊籠前往${destLabel}（進站停靠中）`;
            it.labelEn = `[E] Board Cable-Cage to ${destEn} (Docked)`;
          }
        } else {
          const eta = this._getMinCageEtaSec(it.side);
          const etaSec = Number.isFinite(eta) ? Math.max(1, Math.ceil(eta)) : -1;
          const cState = `${waiting ? 'w' : 'n'}:${etaSec}`;
          if (it._cState !== cState) {
            it._cState = cState;
            const etaTxt = etaSec > 0 ? `約 ${etaSec} 秒進站` : '強風停駛';
            const etaEn = etaSec > 0 ? `arrives in ~${etaSec}s` : 'halted by high winds';
            it.label = waiting
              ? `⏳ 月台候車中（${etaTxt}，自動登籠）`
              : `[E] 在月台候車前往${destLabel}（${etaTxt}）`;
            it.labelEn = waiting
              ? `⏳ Waiting at platform (${etaEn}, auto-boarding)`
              : `[E] Wait at platform for ${destEn} (${etaEn})`;
          }
        }
      }
    }

    // S14 Hysteresis-stabilized Interact Target Selection (gated on >0.1m player movement or 10Hz timer)
    this._interactScanT = (this._interactScanT || 0) - dt;
    const pxI = this.playerPos.x, pyI = this.playerPos.y, pzI = this.playerPos.z;
    const iDx = pxI - (this._lastInteractX ?? 1e9);
    const iDy = pyI - (this._lastInteractY ?? 1e9);
    const iDz = pzI - (this._lastInteractZ ?? 1e9);
    if (this._interactScanT <= 0 || (iDx * iDx + iDy * iDy + iDz * iDz) > 0.01
      || this.interactables.length !== this._lastInteractLen
      || this.talkingNpcId !== this._lastInteractTalk) {
      this._interactScanT = 0.10;
      this._lastInteractX = pxI; this._lastInteractY = pyI; this._lastInteractZ = pzI;
      this._lastInteractLen = this.interactables.length;
      this._lastInteractTalk = this.talkingNpcId;
      const candidates = this._interactCandidates;
      const pool = this._interactPool;
      candidates.length = 0;
      const enLang = isEn();
      let poolN = 0;
      for (let i = 0; i < this.interactables.length; i++) {
        const it = this.interactables[i];
        const r = it.radius;
        const dx = pxI - it.x;
        if (dx > r || dx < -r) continue;
        const dz = pzI - it.z;
        if (dz > r || dz < -r) continue;
        const dy = Math.abs(pyI - it.y);
        if (dy >= 4.5) continue;
        if (it.type === 'ore' && it.cooldown > 0) continue;
        const dSq = dx * dx + dz * dz;
        if (dSq > r * r) continue;
        const d = Math.sqrt(dSq);
        const isNamedNpc = it.type === 'npc' && !String(it.npcId || '').startsWith('crowd:');
        const isQuestObj = it.type === 'disc' || it.type === 'pipe' || it.type === 'winch' || it.type === 'sluice_valve'
          || it.type === 'boss_portal' || it.type === 'puzzle_device' || it.type === 'vault_decoy'
          || it.type === 'vault_stele' || it.type === 'ladder_up' || it.type === 'ladder_dn' || it.type === 'cableway';
        const tier = it.type === 'disc' ? 0 : ((isNamedNpc || isQuestObj) ? 4 : 8);
        let slot = pool[poolN];
        if (!slot) {
          slot = { id: '', distance: 0, range: 0, available: true, prompt: '', _raw: null, use: null };
          slot.use = () => this._executeInteractable(slot._raw);
          pool[poolN] = slot;
        }
        poolN++;
        slot.id = it.id;
        slot.distance = d + tier;
        slot.range = r + tier;
        slot.available = true;
        slot.prompt = enLang ? (it.labelEn || trFrozen(it.label)) : it.label;
        slot._raw = it;
        candidates.push(slot);
      }
      const picked = this.interactTargets.update(candidates);
      let activeRaw = null;
      if (picked) {
        for (let i = 0; i < candidates.length; i++) {
          if (candidates[i].id === picked.id) { activeRaw = candidates[i]._raw; break; }
        }
      }
      this.activeInteractable = activeRaw;
      const promptTxt = picked ? picked.prompt : '';
      if (promptTxt !== this._lastPromptLabel) {
        this._lastPromptLabel = promptTxt;
        this.cb.onInteractPrompt?.(promptTxt, picked);
      }
    }

    // Animate VFX particles (zero geometry leak + proper material disposal!)
    for (let i = this.vfxList.length - 1; i >= 0; i--) {
      const v = this.vfxList[i];
      v.life -= dt;
      v.mesh.position.x += v.vx * dt;
      v.mesh.position.y += v.vy * dt;
      v.mesh.position.z += v.vz * dt;
      if (v.mesh.material) v.mesh.material.opacity = Math.max(0, v.life / v.maxLife);
      if (v.life <= 0) {
        this.scene.remove(v.mesh);
        if (v.disposeMat && v.mesh.material) {
          if (v.mesh.material.map) v.mesh.material.map.dispose();
          v.mesh.material.dispose();
        }
        this.vfxList.splice(i, 1);
      }
    }
  }

  _projectToScreen(x, y, z) {
    this._tmpProj.set(x, y, z).project(this.camera);
    const visible = this._tmpProj.z > -1 && this._tmpProj.z < 1;
    return {
      x: (this._tmpProj.x * 0.5 + 0.5) * window.innerWidth,
      y: (-this._tmpProj.y * 0.5 + 0.5) * window.innerHeight,
      visible
    };
  }

  _spawnFloatingText(x, y, z, text, color = '#ffffff') {
    // Prefer zero-GPU-upload 3D-projected DOM popup (eliminates per-hit CanvasTexture stutter!)
    if (this.cb.onFloatingDamage) {
      const pt = this._projectToScreen(x, y, z);
      if (pt.visible) this.cb.onFloatingDamage(pt.x, pt.y, text, color);
      return;
    }
    const c = document.createElement('canvas');
    c.width = 256; c.height = 64;
    const ctx = c.getContext('2d');
    ctx.font = 'bold 34px "JetBrains Mono", "Microsoft JhengHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    ctx.lineWidth = 5;
    ctx.strokeText(text, 128, 44);
    ctx.fillStyle = color;
    ctx.fillText(text, 128, 44);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthTest: false }));
    sp.position.set(x, y, z);
    sp.scale.set(3.2, 0.8, 1);
    this.scene.add(sp);
    this.vfxList.push({ mesh: sp, vx: 0, vy: 2.2, vz: 0, life: 0.95, maxLife: 0.95, disposeMat: true });
  }

  _spawnShatterBurst(pos) {
    if (this.vfxPool) {
      this.vfxPool.spawnShatter(pos.x, pos.y + 0.6, pos.z, 26);
      this.vfxPool.spawnSparks(pos.x, pos.y + 1.0, pos.z, 24, 0x7deaff, 1.15);
      return;
    }
    for (let i = 0; i < 12; i++) {
      const shard = new THREE.Mesh(
        this._sharedShardGeo,
        new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0x7deaff : 0xffffff, transparent: true, opacity: 1 })
      );
      shard.position.set(pos.x, pos.y + 1.0, pos.z);
      this.scene.add(shard);
      this.vfxList.push({
        mesh: shard,
        vx: (Math.random() - 0.5) * 6,
        vy: 2 + Math.random() * 4,
        vz: (Math.random() - 0.5) * 6,
        life: 0.85, maxLife: 0.85,
        disposeMat: true
      });
    }
  }

  _updateCamera(dt) {
    if (!this.started) {
      // Title screen: over the gorge, clear of the town's roofs, with the falls and the far bank beside the words
      const sway = Math.sin(this.elapsed * 0.22) * 5;
      this.camera.position.set(-60 + sway * 0.3, 58, 60 + sway * 0.4);
      this.camera.lookAt(38, 23, -56);
      return;
    }
    if (this.camMode === 'qa') {
      return;
    }
    if (this.camMode === 'orbit') {
      this.orbit.update();
      return;
    }
    if (this._menuShot) {
      this.followCam.setOptions({ distance: 3.5, height: 1.12 });
      this.followCam.update(this.playerPos, this.playerYaw + 0.42, 0.03, 0);
      this.followCam.apply(this.camera, null);
      const a = window.innerWidth / Math.max(1, window.innerHeight);
      this.camera.setViewOffset(a, 1, -a * this._menuShot / 2, 0, a, 1);
      return;
    }
    if (this.camMode === 'first') {
      const horizSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
      const bobAmp = (this.onGround && !this.ridingCage) ? Math.min(1, horizSpeed / 7.5) * 0.042 : 0;
      const eyeY = this.playerPos.y + 1.62 + Math.sin(this.walkPhase * 2.0) * bobAmp;
      this.camera.position.set(this.playerPos.x, eyeY, this.playerPos.z);
      const lookX = -Math.sin(this.camYaw) * Math.cos(this.camPitch);
      const lookY = -Math.sin(this.camPitch);
      const lookZ = -Math.cos(this.camYaw) * Math.cos(this.camPitch);
      this._tmpTarget.set(this.playerPos.x + lookX * 10, eyeY + lookY * 10, this.playerPos.z + lookZ * 10);
      this.camera.lookAt(this._tmpTarget);
      return;
    }
    // S21 Shared Third-Person Follow Camera with Wall/Pillar/Boss Anti-Clipping
    // The burst cut-in looks the player in the face; both ways it is a cut, not a pan
    const cut = this.burst.cutting;
    if (cut !== this._cutView) { this._cutView = cut; this.followCam.reset?.(); }
    const dist = cut ? 3.1 : this.camDist;
    const h = cut ? 1.45 : 1.85;
    const yaw = cut ? this.playerYaw + 0.5 : this.camYaw;
    const pitch = cut ? 0.04 : this.camPitch + this._cameraLift(yaw, dt);
    const px = this.playerPos.x, py = this.playerPos.y, pz = this.playerPos.z;
    const discReady = Boolean(this.disc?.ready);
    const ci = this._camIdle;
    const shellVersion = this.disc?.placer?.shellVersion ?? 0;
    const st = this.followCam.state;
    const camSettled = Boolean(st?.pivot) && ci.shellVersion === shellVersion
      && Math.abs(px - ci.px) < 1e-4 && Math.abs(py - ci.py) < 1e-4 && Math.abs(pz - ci.pz) < 1e-4
      && Math.abs(yaw - ci.yaw) < 1e-4 && Math.abs(pitch - ci.pitch) < 1e-4
      && dist === ci.dist && h === ci.h && cut === ci.cut && discReady === ci.discReady
      && !this.ridingCage
      && Math.abs(st.pivot.x - px) < 1e-4 && Math.abs(st.pivot.y - (py + h)) < 1e-4 && Math.abs(st.pivot.z - pz) < 1e-4
      && Math.abs(st.arm - ci.lastArm) < 1e-4
      && (this.elapsed - ci.at) < 0.25;
    if (!camSettled) {
      this.followCam.setOptions({ distance: dist, height: h });
      const prevArm = st ? st.arm : -1;
      this.followCam.update(this.playerPos, yaw, pitch, dt);
      ci.px = px; ci.py = py; ci.pz = pz;
      ci.yaw = yaw; ci.pitch = pitch; ci.dist = dist; ci.h = h;
      ci.cut = cut; ci.discReady = discReady;
      ci.shellVersion = shellVersion;
      ci.lastArm = prevArm;
      ci.at = this.elapsed;
    }
    this.followCam.apply(this.camera, this.camMode === 'third' ? this.playerGroup : null);

    this.feel.apply(this.camera, dt, this.burst.cutting);
    if (st?.pivot && st.arm < 1.8 && this.disc?.ready) {
      guardEye(this.camera.position,st.pivot,this.followCam.options.cast,
        this._eyeProbe ??= new THREE.Vector3());
    }
  }

  _emitHud() {
    if (!this.cb.onHudUpdate) return;
    const w = WEATHERS[this.weatherIdx];
    const minToSurge = this.tideHours < 4.0 ? Math.max(0, Math.round((4.0 - this.tideHours) * 60)) : 0;
    const labMinToSurge = Math.max(0, Math.round(minToSurge - 9.25));
    const cd = this._hudCooldowns ??= { dash: 0, main: 0, guard: 0, burst: 0 };
    cd.dash = this.skillCooldowns.dash;
    cd.main = this.skillCooldowns.main;
    cd.guard = this.skillCooldowns.guard;
    cd.burst = this.skillCooldowns.burst;
    const sk = this._hudSkills ??= { equipped: null, cooldowns: cd, burstPct: 0, guardActive: false, comboHits: 0, comboTotalDmg: 0 };
    sk.equipped = this.state.equippedSkills || DEFAULT_EQUIPPED_SKILLS;
    sk.burstPct = Math.round(this.burstEnergy);
    sk.guardActive = this.guardTimer > 0;
    sk.comboHits = this.comboHits;
    sk.comboTotalDmg = this.comboTotalDmg;
    let stOut = null;
    if (this.staminaState) {
      stOut = this._hudStamina ??= { sp: 0, max: 100, exhausted: false };
      stOut.sp = Math.round(this.staminaState.sp);
      stOut.max = this.derivedStats?.sp_max || 100;
      stOut.exhausted = !!this.staminaState.exhausted;
    }
    const p = this._hudPayload ??= {};
    p.state = this.state;
    p.pos = this.playerPos;
    p.yaw = this.playerYaw;
    p.surface = this.currentSurface;
    p.waterY = this.waterY;
    p.tideHours = this.tideHours;
    p.tidePhase = this.tidePhase;
    p.minToSurge = minToSurge;
    p.labMinToSurge = labMinToSurge;
    p.pillarHz = this.pillarHz;
    p.weather = w;
    p.monsters = this.monsters;
    p.npcs = this.npcs;
    p.fps = this.currentFps;
    p.drawCalls = this._perfStats.mainDrawCalls;
    p.totalDrawCalls = this._perfStats.drawCalls;
    p.triangles = this._perfStats.triangles;
    p.qualityMode = this.qualityMode;
    p.stamina = stOut;
    p.loadTier = this.derivedStats?.load_tier || null;
    p.avatarMode = this.playerAvatar?.rigMode || (this.playerRig ? 'legacy-11' : 'fallback');
    p.skills = sk;
    this.cb.onHudUpdate(p);
  }

  /**
   * Floor-041-style 640x360 Real-Time Planar Sea Reflection with dynamic tide clipping plane,
   * ~20Hz throttling, stationary reuse & reflectedDetails culling (zero per-frame allocations).
   */
  /** Draws the coarse shadow of everything within FAR_SHADOW_R, at most every two seconds. */
  _bakeFarShadow() {
    this.skylight?.update(this.scene, this.camera, this.farSun, THREE.MathUtils.smoothstep(this._shadowDir.y, 0.02, 0.3));
    const p = this.playerPos, f = this._farAt ??= { x: 1e9, z: 1e9, t: -9, sun: new THREE.Vector3() };
    const moved = Math.hypot(p.x - f.x, p.z - f.z) > FAR_SHADOW_R * 0.35;
    const built = this.disc?.placer?.batches.length ?? 0, dir = this._shadowDir;
    if (!moved && f.built === built && !skyMoved(dir, f.sun, this.elapsed - f.t)) return;
    if (!moved && this.elapsed - f.t < 2 && dir.distanceToSquared(f.sun) < 0.01) return;
    Object.assign(f, { x: p.x, z: p.z, t: this.elapsed, built }); f.sun.copy(dir);
    const base = outside(p.x, p.z) ? p.y : 24;
    this.farSun.target.position.set(p.x, base, p.z);
    this.farSun.target.updateMatrixWorld();
    this.farSun.position.copy(this.farSun.target.position).addScaledVector(dir, 700);
    this.farSun.updateMatrixWorld();
    for (const b of this.disc?.placer?.batches ?? []) b.listFar(p.x, p.z, FAR_SHADOW_R * 1.3);
    this.farSun.shadow.needsUpdate = true;
    this.renderer.shadowMap.needsUpdate = true;
    this.skylight?.request(p.x, p.z, FAR_SHADOW_R, this.disc?.placer?.lights);
  }

  _updateMirrorReflection() {
    if (!this.useMirrorReflection) return;
    if (!this.mirrorRT) {
      this.mirrorRT = new THREE.WebGLRenderTarget(320, 180, {
        depthBuffer: true,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        internalFormat: 'RGBA8'
      });
      if (this.waterUniforms?.uMirror) this.waterUniforms.uMirror.value = this.mirrorRT.texture;
    }
    if (this.camera.position.y <= this.waterY + 0.15) return;
    if (outside(this.camera.position.x, this.camera.position.z)) return; // the inner fjord is out of sight
    // Skip mirror render when inland away from fjord in balanced mode (sky fallback keeps water crisp!)
    if (this.qualityMode !== 'cinema' && Math.abs(this.camera.position.x) > 95 && this.camera.position.y > 22) {
      if (this.waterUniforms?.uUseMirror) this.waterUniforms.uUseMirror.value = 0.0;
      return;
    }
    if (this.waterUniforms?.uUseMirror) this.waterUniforms.uUseMirror.value = 1.0;
    this.camera.updateMatrixWorld();
    const now = performance.now();
    const waterChanged = Math.abs(this.waterY - this._refWaterY) > 0.04;
    const moodChanged = this.lightingMood !== this._refMood;
    const camSame = this._priorCamMat.equals(this.camera.matrixWorld) && this.mirrorCam.aspect === this.camera.aspect;
    if (camSame && !waterChanged && !moodChanged && now - this._refStamp < 900) return;
    if (!moodChanged && now - this._refStamp < 160) return;

    this._refStamp = now;
    this._refWaterY = this.waterY;
    this._refMood = this.lightingMood;
    this._priorCamMat.copy(this.camera.matrixWorld);

    const wy = this.waterY;
    this.mirrorClip.constant = -wy + 0.05;
    this.mirrorCam.position.copy(this.camera.position);
    this.mirrorCam.position.y = 2 * wy - this.camera.position.y;
    this.camera.getWorldDirection(this._refCamDir);
    this._refCamDir.y *= -1;
    this.mirrorCam.up.set(0, -1, 0);
    this._refLookTarget.copy(this.mirrorCam.position).add(this._refCamDir);
    this.mirrorCam.lookAt(this._refLookTarget);
    this.mirrorCam.aspect = this.camera.aspect;
    this.mirrorCam.projectionMatrix.copy(this.camera.projectionMatrix);
    this.mirrorCam.updateMatrixWorld();
    this.mirrorVP.multiplyMatrices(this.mirrorCam.projectionMatrix, this.mirrorCam.matrixWorldInverse);
    applyObliqueClip(this.mirrorCam, this.mirrorClip);

    const prevWaterVis = this.waterMesh.visible;
    const prevBoreVis = this.boreMesh.visible;
    const prevTone = this.renderer.toneMapping;
    const prevShadowAuto = this.renderer.shadowMap.autoUpdate;

    // Save exact pre-mirror visibility of non-essential layers so culled meshes never flicker!
    const saved = this._mirrorSaveVis;
    saved.length = 0;
    const hideTmp = (obj) => {
      if (!obj || !obj.visible) return;
      saved.push(obj);
      obj.visible = false;
    };
    this.waterMesh.visible = false;
    this.boreMesh.visible = false;
    for (let i = 0; i < this.reflectedDetails.length; i++) hideTmp(this.reflectedDetails[i]);
    hideTmp(this.mapFill?.root);
    hideTmp(this.expansion?.root);
    hideTmp(this.trainingDummies?.root);
    hideTmp(this.playerGroup);
    for (let i = 0; i < this.npcs.length; i++) hideTmp(this.npcs[i].mesh);
    for (let i = 0; i < this.monsters.length; i++) hideTmp(this.monsters[i].mesh);
    for (let i = 0; i < this.landmarkLabels.length; i++) hideTmp(this.landmarkLabels[i].sprite);

    if (this.skyMesh) this.skyMesh.position.copy(this.mirrorCam.position);
    // The reflection must use the very same shader programs as the main pass: clipping planes, tone
    // mapping or output colour space of its own would compile a second set of ~35 programs (a freeze
    // of many seconds) and re-select every material's program twice per update.
    //   direct mode: main pass draws tone-mapped sRGB to the canvas -> so does the mirror
    //   cinema mode: main pass draws linear colour to a render target -> so does the mirror
    // three r170 (pinned in index.html) treats a target flagged isXRRenderTarget like the canvas.
    const direct = !(this.useCinemaPipeline && this.postPipeline);
    this.mirrorRT.isXRRenderTarget = direct;
    this.mirrorRT.texture.colorSpace = direct ? this.renderer.outputColorSpace : THREE.NoColorSpace;
    this.waterUniforms.uMirrorEncoded.value = direct ? 1.0 : 0.0;
    if (!direct) this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.shadowMap.autoUpdate = false;

    try {
      this.renderer.setRenderTarget(this.mirrorRT);
      this.renderer.render(this.scene, this.mirrorCam);
    } finally {
      this.renderer.setRenderTarget(null);
      this.renderer.toneMapping = prevTone;
      this.renderer.shadowMap.autoUpdate = prevShadowAuto;
      if (this.skyMesh) this.skyMesh.position.copy(this.camera.position);
      this.waterMesh.visible = prevWaterVis;
      this.boreMesh.visible = prevBoreVis;
      for (let i = 0; i < saved.length; i++) saved[i].visible = true;
      saved.length = 0;
    }
  }

  _animate() {
    if (this._disposed) return;
    this._rafId = requestAnimationFrame(() => this._animate());
    if (this._contextLost) {
      this.clock.getDelta();
      return;
    }
    if (document.hidden) {
      this.clock.getDelta(); // drain delta so tab-switch never causes a huge physics jump
      return;
    }
    // Suspend redundant 3D scene draws behind open aincrad-ui dialogs (re-draw only when menuDirty)
    if (this.paused && this._wasPaused && !this.menuDirty) {
      this.clock.getDelta();
      return;
    }
    const redrawOnly = this.paused && this.menuDirty;
    if (!redrawOnly) this.fpsMeter?.tick(performance.now());
    if (this._wasPaused && !this.paused) this.clock.getDelta();
    this._wasPaused = this.paused;
    this.menuDirty = false;
    const rawDt = this.clock.getDelta();
    const dt = redrawOnly ? 0 : Math.min(0.05, rawDt);
    this.elapsed += dt;

    // v4.0 Adaptive DRS Governor (smooth pixelRatio lock around 60 FPS)
    if (!redrawOnly && this.started && this.drs) {
      this.drs.tick(rawDt);
    }

    // Lightweight rolling FPS telemetry + automatic Auto-LOD downshift if cinema mode drops <26fps
    if (rawDt > 0 && rawDt < 0.5) {
      this._fpsFrames++;
      this._fpsAccum += rawDt;
      if (this._fpsAccum >= 1.2) {
        this.currentFps = Math.round(this._fpsFrames / this._fpsAccum);
        this._fpsFrames = 0;
        this._fpsAccum = 0;
        if (this.started && !this._qualityPinned && this.qualityMode === 'cinema') {
          if (this.currentFps < 26) {
            this._lowFpsStreak++;
            if (this._lowFpsStreak >= 3) {
              this._lowFpsStreak = 0;
              this.setQuality('balanced', true);
              this.cb.onToast?.(say(
                '⚡ 偵測到幀率偏低，已自動切換至「平衡 60fps」模式提升順暢度（可於選單「設定」隨時調整畫質）。',
                '⚡ Low FPS detected—auto-switched to Balanced 60fps (adjust anytime in Settings).'
              ), 'info');
            }
          } else {
            this._lowFpsStreak = 0;
          }
        } else if (this.started && !this._qualityPinned && this.qualityMode === 'balanced' && this.useCinemaPipeline) {
          this._lowFpsStreak = this.currentFps < 28 ? this._lowFpsStreak + 1 : 0;
          if (this._lowFpsStreak >= 4) { this._lowFpsStreak = 0; this._postTooSlow = true; this.setQuality('balanced', true); this._qualityPinned = false; }
        }
      }
    }

    // Hitstop freeze frames (45–68ms visceral impact pause while camera shake & VFX stay snappy!)
    let simDt = dt;
    if (this.hitstopTimer > 0 && !redrawOnly) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      simDt = dt * 0.08;
    }
    const cast = redrawOnly ? null : this.burst.update(dt);
    if (cast) this._releaseSkill(cast);
    this._poseDt = simDt;
    if (this.burst.cutting) { simDt = 0; this._poseDt = dt; } // the fight waits, the hero does not
    if (!redrawOnly && this.started) this.travel.step(dt);
    if (this.travel.moving) simDt = 0;

    this._updateTideAndWeather(simDt);
    this._updatePlayer(simDt);
    this._updateMonstersAndWorld(simDt);
    this.vfxPool?.update(dt, getFloor15Height);
    this.combatFx?.update(simDt, this.camera);
    this.worldAttackFx?.update(simDt, this.camera, this.playerPos.y);
    if (this.started) {
      this.npcRegistry.upsert('player', { group: 'player', x: this.playerPos.x, y: this.playerPos.y, z: this.playerPos.z, yaw: this.playerYaw || 0, r: 0.38, priority: PRIO.PLAYER, moving: true, active: true });
      this.npcRegistry.sortByX();
      this.npcCore?.update(simDt);
      this.townCrowd?.update(simDt);
      this._syncTownCrowdInteractables(simDt);
    }
    this.warnings?.sweep((m) => m.alive && m.isWindingUp);
    this.warnings?.update(simDt);
    this.trainingDummies?.update(dt);
    this._updateCamera(dt);
    sight.update(this.playerPos, dt, this.started && this.camMode === 'third' && !this.burst.cutting); // S21：擋住主角的細物件變透

    // SAO Critical HP (<20%) pulsing crimson vignette + 420Hz lowpass acoustic tension!
    const hpRatio = this.state.hp / Math.max(1, this.state.hpMax);
    const isCriticalHp = this.started && hpRatio < 0.20;
    if (this.postPipeline?.setDangerPulse) {
      const pulse = isCriticalHp ? (0.45 + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(this.elapsed * 6.8), 2.0)) : 0.0;
      this.postPipeline.setDangerPulse(pulse);
    }
    this.audio.setCriticalHpMode?.(isCriticalHp);

    // Update GPU-instanced biome wind shader, intertidal crabs, soaring seabirds & salt-spray mist (zero GC!)
    if (this.ecology) {
      const w = WEATHERS[this.weatherIdx];
      this.ecology.update(simDt, this.elapsed, this.waterY, w.wind, this.playerPos, this._fenFactor, this._surgeFactor, this.camera.position.y);
    }
    this.mapFill?.update?.(simDt, this.elapsed, this.waterY, this.state, this.playerPos, this.camera.position);
    this.gorgeScene.update(this.elapsed, this.waterY);
    this.vista?.update?.(this.elapsed, this.waterY, this.scene.fog);
    this._treadGrass();
    this.disc?.update();
    this.updateFootContact();
    this.expansion?.update?.(simDt, this.elapsed, this.waterY, this.playerPos, this.camera.position);
    if (this.expansion?.syncChests && this.state.openedChests) {
      let openedN = 0;
      for (const k in this.state.openedChests) if (this.state.openedChests[k]) openedN++;
      if (openedN !== this._lastOpenedChestCount) {
        this._lastOpenedChestCount = openedN;
        this.expansion.syncChests(this.state.openedChests);
      }
    }

    // S04 Update shared AincradSky v0.3 + lighting + near-camera weather (preserve preloaded 2K HDRI PMREM!)
    if (this.aincradSky) {
      const tMs = this.aincradClock.tick(simDt);
      this.aincradSky.update(tMs, dt);
      this._applySkyLight(false, dt);
    }
    this.postPipeline?.setWaterline(this.waterY);
    this._syncNearWeather();
    this.nearWeather?.update?.(dt);

    this.lightSlots.update(dt, this.playerPos);
    if (this.renderer.info.memory.geometries !== this._culledGeometries) {
      this._culledGeometries = this.renderer.info.memory.geometries;
      this.instanceCuller.scan();
      this.smallMeshCuller.scan();
      this._cullGen++;
    }

    // Keep sky dome centered on camera & update Floor-041-style planar mirrorRT sea reflection (throttled ~6Hz)
    if (this.skyMesh) this.skyMesh.position.copy(this.camera.position);
    this._updateMirrorReflection();

    // Keep the two cached maps aligned even when the player waits for sunset.
    if (this.sun?.castShadow && this._shadowPass) {
      const moved = Math.hypot(this.playerPos.x - this._lastShadowX, this.playerPos.z - this._lastShadowZ);
      const key = this.aincradSky?.lighting.keyDir ?? this.skyUniforms.uSunDir.value;
      const drift = skyMoved(key, this._shadowDir, this.elapsed - (this._lastShadowTime ?? -1));
      if (this._shadowDirty || moved > 5.5 || drift) {
        const halfE = this._shadowHalfExtent || 88;
        const snap = (2 * halfE) / Math.max(512, this.sun.shadow.mapSize.x);
        // The shared sky has just aimed the light: the baked shadow has to fall the same way as the shading.
        const sd = this._shadowDir.copy(key).normalize();
        this._lastShadowTime = this.elapsed;
        const sx = Math.round(this.playerPos.x / snap) * snap;
        const sz = Math.round(this.playerPos.z / snap) * snap;
        const lift = outside(this.playerPos.x, this.playerPos.z) ? this.playerPos.y - 16 : 0; // follow the highlands
        this.sun.target.position.set(sx, 12 + lift, sz);
        this.sun.target.updateMatrixWorld();
        this.sun.position.copy(this.sun.target.position).addScaledVector(sd, 210);
        this._lastShadowX = this.playerPos.x;
        this._lastShadowZ = this.playerPos.z;
        this._shadowDirty = false;
        // Anything that walks keeps out of the cached map, or its shadow stays behind as a ghost until the next bake.
        const cc = this._calmCasters ??= [];
        cc.length = 0;
        cc.push(this.playerGroup);
        if (this.disc?.crowd?.group) cc.push(this.disc.crowd.group);
        for (let i = 0; i < this.monsters.length; i++) cc.push(this.monsters[i].mesh);
        calmCasters(cc);
        this.sun.shadow.needsUpdate = true;
        this.renderer.shadowMap.needsUpdate = true;
      }
      this._bakeFarShadow();
    }

    this._updateFeet(simDt);

    // Throttle Web Audio environment param scheduling to ~10Hz (zero audible diff, 6x lower CPU)
    const audioTick = Math.floor(this.elapsed * 10);
    if (audioTick !== this._lastAudioTick) {
      this._lastAudioTick = audioTick;
      const w = WEATHERS[this.weatherIdx];
      this.audio.updateEnvironment({ world: this, landmarks: LANDMARKS,
        zone: this.currentSurface.zone,
        waterY: this.waterY,
        windSpeed: w.wind, rain: w.rain, safe: this.currentSurface.safe, fighting: pursuitActive(this.elapsed, this.lastFoeAt),
        pillarHz: this.pillarHz,
        nearHollow: Math.hypot(this.playerPos.x - HOLLOW.x, this.playerPos.z - HOLLOW.z) < 32,
        calibrated: this.state.world_flags.flag_f015_resonance_pipes_calibrated,
        elapsed: this.elapsed
      });
    }

    if (Math.floor(this.elapsed * 6) !== this._lastHudTick) {
      this._lastHudTick = Math.floor(this.elapsed * 6);
      this._emitHud();
    }

    this.renderer.info.reset();
    let mainDrawCalls = 0;
    if (this.useCinemaPipeline && this.postPipeline && !this.postPipeline.isBroken?.()) {
      if (!LITE && this.sun) {
        const wSize = this.qualityMode === 'cinema' ? 1024 : 512;
        const w = this.walkerShadows ??= new WalkerShadows(this.renderer, wSize), on = this._shadowPass ? THREE.MathUtils.smoothstep(this.sun.intensity, 0.2, 1.2) : 0;
        w.setSize(wSize);
        const wc = this._walkerCasters ??= [];
        wc.length = 0;
        wc.push(this.playerGroup);
        if (this.disc?.crowd?.group) wc.push(this.disc.crowd.group);
        const tc = this.townCrowd?.casters;
        if (tc) for (let i = 0; i < tc.length; i++) wc.push(tc[i]);
        for (let i = 0; i < this.monsters.length; i++) wc.push(this.monsters[i].mesh);
        w.draw(this.camera, this.playerPos, this._shadowDir, on, wc, this.qualityMode === 'cinema' ? 1 : 2);
        this.postPipeline.setWalkers(w);
      }
      mainDrawCalls = this.postPipeline.render();
      if (this.postPipeline.isBroken?.()) {
        this.useCinemaPipeline = false;
        this.setQuality('balanced', true);
      }
    } else {
      this.renderer.render(this.scene, this.camera);
      mainDrawCalls = this.renderer.info.render.calls;
    }

    this._perfStats.fps = this.currentFps;
    this._perfStats.drawCalls = this.renderer.info.render.calls;
    this._perfStats.mainDrawCalls = mainDrawCalls;
    this._perfStats.triangles = this.renderer.info.render.triangles;
    this._perfStats.geometries = this.renderer.info.memory.geometries;
    this._perfStats.textures = this.renderer.info.memory.textures;
    this._perfStats.programs = this.renderer.info.programs ? this.renderer.info.programs.length : 0;
    this._perfStats.dpr = this.renderer.getPixelRatio();
    this._perfStats.drsScale = this.drs ? Number(this.drs.scale.toFixed(2)) : 1;
    this._perfStats.shadowMapSize = this.sun?.castShadow && this._shadowPass ? this.sun.shadow.mapSize.x : 0;
    this._perfStats.qualityMode = this.qualityMode;
    this._perfStats.hasEnvironmentIBL = this._hasEnvIBL || Boolean(this.scene.environment);
  }

  /**
   * v4.0 Deterministic QA Verification Rig (`window.__QA_RIG__`):
   * Supports golden camera presets, mathematical downward grounding raycast audit,
   * diagnostic clay/albedo pass, and live engine telemetry.
   */
  _attachQaRig() {
    if (typeof window === 'undefined') return;
    window.__demo = {
      engine: devMode ? this : null,
      renderer: this.renderer,
      scene: this.scene,
      camera: this.camera,
      setView: (view) => {
        if (view?.camera?.position) {
          this.started = true;
          this.camMode = 'qa';
          this.orbit.enabled = false;
          const p = view.camera.position;
          const t = view.camera.target || [0, 14, 0];
          this.camera.position.set(p[0], p[1], p[2]);
          this.camera.lookAt(t[0], t[1], t[2]);
          this.camera.updateMatrixWorld(true);
          this._cullGen++;
          const isHighV = this.camera.position.y > 160;
          const cxV = this.camera.position.x;
          const czV = this.camera.position.z;
          const ccV = this.animRefs?.cliffChunks;
          if (ccV?.length) {
            for (let i = 0; i < ccV.length; i++) {
              const ch = ccV[i];
              ch.mesh.visible = isHighV || ((cxV - ch.cx) ** 2 + (czV - ch.cz) ** 2) <= 175 * 175;
            }
          }
          const nearBossV = this._isSluiceShown(cxV, czV);
          if (this.animRefs?.bossLabyrinth) this.animRefs.bossLabyrinth.visible = nearBossV;
          if (this.animRefs?.sluiceGate) this.animRefs.sluiceGate.visible = nearBossV;
          if (this.animRefs?.saltledgePanIm) {
            this.animRefs.saltledgePanIm.visible = isHighV || ((cxV - 86) ** 2 + (czV + 2) ** 2) <= 155 * 155;
          }
          this.town.update(this.camera, true); this.flora.update(this.camera.position, this.elapsed, true, this.camera);
          for (let i = 0; i < this.landmarkLabels.length; i++) {
            const lb = this.landmarkLabels[i];
            lb.sprite.visible = isHighV || ((cxV - lb.x) ** 2 + (czV - lb.z) ** 2) <= 85 * 85;
          }
          this.expansion?.update?.(0, this.elapsed, this.waterY, this.playerPos, this.camera.position);
          this.mapFill?.update?.(0, this.elapsed, this.waterY, this.state, this.playerPos, this.camera.position);
          this.gorgeScene.update(this.elapsed, this.waterY);
          this.vista?.update?.(this.elapsed, this.waterY, this.scene.fog);
          this.disc?.update();
          this.updateFootContact();
          this.ecology?.update?.(0, this.elapsed, this.waterY, this.weather?.wind ?? 8.1, this.playerPos, 0, 0, this.camera.position.y);
        }
      }
    };
    if (!devMode) return;
    const presets = {
      orbit_disc:     { pos: [-310, 275, 340],  lookAt: [0, 14, 0] },
      training_grounds: { pos: [-114.2, 35.1, 4.9], lookAt: [-120.6, 33.4, -0.3] },
      brinehold_plaza:{ pos: [-206, 41, 17],    lookAt: [-168, 38, -6] },
      west_bazaar:    { pos: [-189, 38, 33],    lookAt: [-185, 35, 64] },
      east_saltledge: { pos: [62, 35.0, 20],    lookAt: [82, 30.0, -4] },
      windmill_town:  { pos: [176, 44.5, 32],   lookAt: [222, 34.0, 10] },
      nw_ruins:       { pos: [-106, 26.5, -192],lookAt: [-115, 22.0, -212] },
      sw_reef_cove:   { pos: [-168, 30.0, 142], lookAt: [-198, 20.0, 166] },
      se_lighthouse:  { pos: [184, 52.0, 182],  lookAt: [225, 44.0, 212] },
      boss_gate:      { pos: [4.5, 11.5, -124], lookAt: [0, 10.0, -162] },
      dusk_vista:     { pos: [-152, 54.0, 48],  lookAt: [40, 22.0, -20] },
      hero_spawn:     { pos: [-184, 36, 3],     lookAt: [-150, 42, 0] },
      ground_contact: { pos: [-96, 33.4, 3.5],  lookAt: [-104, 32.6, 2.0] },
      boss_vista:     { pos: [6.2, 9.2, -121],  lookAt: [0, 9.2, -154] },
      hud_ring_menu:  { pos: [-82, 42.0, -28],  lookAt: [-78, 36.0, 26] },
      crustflat_tide: { pos: [-24, 7.8, 22],    lookAt: [2, 8.5, 58] },
      east_village:   { pos: [60, 32.8, 12],    lookAt: [71, 29.0, -5] },
      east_boardwalk: { pos: [72.5, 31.8, -28], lookAt: [74.0, 26.2, -68] },
      low_tide_gathering: { pos: [-28, 7.2, -14], lookAt: [-16, 1.0, -28] },
      ruins_and_boss_approach: { pos: [14, 11.2, -124], lookAt: [0, 2.5, -154] },
      north_ruins:    { pos: [-56, 36.5, -62],  lookAt: [-74, 29.0, -82] },
      qa_niche_central: { pos: [-41.8, 22.4, 9.2], lookAt: [-47.2, 22.0, 4.0] },
      qa_niche_east4:   { pos: [41.8, 22.4, -44.8], lookAt: [47.2, 22.0, -50.0] },
      qa_ramp_b:        { pos: [59.5, 30.8, 30.5], lookAt: [38.0, 12.0, 40.0] },
      qa_east_npcs:     { pos: [61.5, 30.2, 5.2], lookAt: [65.5, 29.2, -2.5] },
      qa_kirito_closeup: { pos: [-101.6, 33.4, 3.8], lookAt: [-104.0, 33.0, 2.0] },
      qa_cableway_ride:  { pos: [6.0, 38.0, 14.0], lookAt: [0.0, 34.5, -2.0] }
    };
    const raycaster = new THREE.Raycaster();
    const downDir = new THREE.Vector3(0, -1, 0);
    const box = new THREE.Box3();
    const origin = new THREE.Vector3();
    const diagClayMat = new THREE.MeshStandardMaterial({ color: 0xc8c8c8, roughness: 0.82, metalness: 0.04 });

    const renderFrames = (count = 8) => {
      let mainDC = 0;
      for (let i = 0; i < count; i++) {
        this._updateMirrorReflection();
        this.renderer.info.reset();
        if (this.useCinemaPipeline && this.postPipeline) mainDC = this.postPipeline.render();
        else {
          this.renderer.render(this.scene, this.camera);
          mainDC = this.renderer.info.render.calls;
        }
      }
      this._perfStats.drawCalls = this.renderer.info.render.calls;
      this._perfStats.mainDrawCalls = mainDC;
      this._perfStats.triangles = this.renderer.info.render.triangles;
    };

    window.__QA_RIG__ = {
      ready: true,
      presets: Object.keys(presets),
      teleportAndSettle: (id) => {
        const p = presets[id] || presets.hero_spawn;
        this.started = true;
        this.camMode = 'qa';
        this.orbit.enabled = false;
        this.orbit.target.set(p.lookAt[0], p.lookAt[1], p.lookAt[2]);
        this.camera.position.set(p.pos[0], p.pos[1], p.pos[2]);
        this.camera.lookAt(p.lookAt[0], p.lookAt[1], p.lookAt[2]);
        this.camera.updateMatrixWorld(true);
        if (this.aincradSky) {
          const targetHr = id === 'dusk_vista' || this.lightingMood === 'dusk' ? this._lowSunHour(17.9, -0.3) : this.lightingMood === 'dawn' ? this._lowSunHour(6.2, 0.3) : this.lightingMood === 'night' ? NIGHT_HOUR : CLEAR_DAY_HOUR;
          this.aincradClock.setHours(targetHr);
          this.aincradSky.update(this.aincradClock.ms, 0);
          this.aincradSky.refreshLighting?.({ environment: false });
          this._applySkyLight();
        }
        // Immediately snap fog density for crisp high-altitude orbit & accurate dusk/afternoon views!
        if (this.scene.fog) {
          const isHigh = this.camera.position.y > 120;
          this.scene.fog.density = isHigh ? 0.00065 : 0.0029;
          this.scene.fog.color.copy(this._moodFogColor);
        }
        this._syncNearWeather();
        this.nearWeather?.update?.(0);
        if (this.skyMesh) this.skyMesh.position.copy(this.camera.position);
        this.expansion?.update?.(0.016, this.elapsed, this.waterY, this.playerPos, this.camera.position);
        // Sync NPC & monster LOD immediately for the QA camera viewpoint
        const isHighQa = this.camera.position.y > 160;
        for (let i = 0; i < this.npcs.length; i++) {
          const n = this.npcs[i];
          const camDSq = (this.camera.position.x - n.def.x) ** 2 + (this.camera.position.z - n.def.z) ** 2;
          const showGlb = !!n.glbVisual && !isHighQa && camDSq < 28 * 28;
          n.mesh.visible = camDSq < 85 * 85 || isHighQa;
          if (n.glbVisual) n.glbVisual.visible = showGlb;
          if (n.mesh.userData.procBody) n.mesh.userData.procBody.visible = !showGlb;
          if (n.mesh.userData.nameplate) n.mesh.userData.nameplate.visible = !isHighQa && camDSq < 36 * 36;
          if (n.mesh.userData.ring) n.mesh.userData.ring.visible = !isHighQa && camDSq < 36 * 36;
          if (n.mesh.userData.questMarker) {
            const hasAct = n.def.questIds.some(qid => this.state.quests[qid]?.status !== 'completed');
            n.mesh.userData.questMarker.visible = hasAct && !isHighQa && camDSq < 48 * 48;
          }
        }
        const cliffChunksQa = this.animRefs?.cliffChunks;
        const cxQa = this.camera.position.x;
        const czQa = this.camera.position.z;
        if (cliffChunksQa?.length) {
          for (let i = 0; i < cliffChunksQa.length; i++) {
            const ch = cliffChunksQa[i];
            if (isHighQa) ch.mesh.visible = true;
            else {
              const cx = cxQa - ch.cx;
              const cz = czQa - ch.cz;
              ch.mesh.visible = (cx * cx + cz * cz) <= 175 * 175;
            }
          }
        }
        const nearBossQa = this._isSluiceShown(cxQa, czQa);
        if (this.animRefs?.bossLabyrinth) this.animRefs.bossLabyrinth.visible = nearBossQa;
        if (this.animRefs?.sluiceGate) this.animRefs.sluiceGate.visible = nearBossQa;
        if (this.animRefs?.saltledgePanIm) {
          this.animRefs.saltledgePanIm.visible = isHighQa || ((cxQa - 86) ** 2 + (czQa + 2) ** 2) <= 155 * 155;
        }
        this.town.update(this.camera, true); this.flora.update(this.camera.position, this.elapsed, true);
        for (let i = 0; i < this.monsters.length; i++) {
          const m = this.monsters[i];
          const isHeavyMob = m.def.id === 'highland_wolf' || m.def.id === 'ruin_sentinel';
          const camDSq = (cxQa - m.pos.x) ** 2 + (czQa - m.pos.z) ** 2;
          const onCliffHideFloor = !isHighQa && this.playerPos.y > 24 && this.camera.position.y > 26 && m.pos.y < 6 && camDSq > 55 * 55;
          m.mesh.visible = m.alive && !onCliffHideFloor && camDSq <= (isHeavyMob ? 65 * 65 : 72 * 72);
        }
        for (let i = 0; i < this.landmarkLabels.length; i++) {
          const lb = this.landmarkLabels[i];
          if (isHighQa) {
            lb.sprite.visible = true;
          } else {
            const lx = cxQa - lb.x;
            const lz = czQa - lb.z;
            lb.sprite.visible = (lx * lx + lz * lz) <= 85 * 85;
          }
        }
        this.vista?.update?.(this.elapsed, this.waterY, this.scene.fog);
        this.mapFill?.update?.(0, this.elapsed, this.waterY, this.state, this.playerPos, this.camera.position);
        this._shadowDirty = true;
        this._cullGen++;
        this._priorCamMat.makeScale(0, 0, 0);
        renderFrames(4);
        return { preset: id, pos: p.pos, lookAt: p.lookAt };
      },
      openNpc: (id) => this.cb.onOpenNpc?.(id),
      openPuzzle: (cfg) => this.cb.onOpenPuzzle?.(cfg),
      getShops: () => Object.keys(this.shops || {}),
      triggerSwordSkill: (slotOrId, opts) => this.triggerSwordSkill(slotOrId, opts),
      setBurstEnergy: (pct) => { this.burstEnergy = Math.max(0, Math.min(100, Number(pct) || 0)); this._emitHud(); },
      movePlayer: (x, z, yaw = Math.PI * 0.5) => {
        const y = getFloor15WalkableHeight(x, z);
        this.playerPos.set(x, y, z);
        this.playerYaw = yaw;
        this.playerGroup.position.set(x, y, z);
        this.playerGroup.rotation.y = yaw;
        this._emitHud();
      },
      stepCombat: (seconds = 0.25, stepDt = 0.016) => {
        const steps = Math.max(1, Math.round(seconds / stepDt));
        for (let i = 0; i < steps; i++) {
          this.elapsed += stepDt;
          this._updatePlayer(stepDt);
          this.playerAvatar?.update?.(stepDt, { speed: 0, walkPhase: 0, wade: 0, grounded: true });
          this.vfxPool?.update(stepDt, getFloor15WalkableHeight);
          this.combatFx?.update(stepDt, this.camera);
          this.worldAttackFx?.update(stepDt, this.camera, this.playerPos.y);
          this.trainingDummies?.update(stepDt);
        }
        if (this.useCinemaPipeline && this.postPipeline) this.postPipeline.render();
        else this.renderer.render(this.scene, this.camera);
        return {
          comboHits: this.comboHits,
          comboTotalDmg: this.comboTotalDmg,
          burstPct: Math.round(this.burstEnergy),
          cooldowns: { ...this.skillCooldowns }
        };
      },
      auditGroundingRayCasts: () => {
        const violations = [];
        const groundMeshes = [this.terrainMesh].filter(Boolean);
        const checkRoot = (obj, label, maxSink = -0.35) => {
          if (!obj || !obj.visible) return;
          box.setFromObject(obj);
          if (box.isEmpty()) return;
          const cx = (box.min.x + box.max.x) * 0.5;
          const cz = (box.min.z + box.max.z) * 0.5;
          // Elevated +20m Shelter Niche shrines rest on the stone ledge at y=20.6m
          const isNicheShrine = box.min.y > 18.0 && NICHES.some((n) => Math.hypot(cx - n.x + n.dir * 1.95, cz - n.z + 2.1) < 4);
          if (isNicheShrine) return;
          const expectedY = getFloor15WalkableHeight(cx, cz);
          origin.set(cx, box.min.y + 1.5, cz);
          raycaster.set(origin, downDir);
          const hits = raycaster.intersectObjects(groundMeshes, true);
          const groundY = hits.length > 0 ? Math.max(hits[0].point.y, expectedY) : expectedY;
          const gap = box.min.y - groundY;
          if (gap > 0.08 || gap < maxSink) {
            violations.push({
              name: label,
              gapMeters: Number(gap.toFixed(3)),
              x: Number(cx.toFixed(1)),
              z: Number(cz.toFixed(1))
            });
          }
        };
        for (let i = 0; i < this.npcs.length; i++) {
          checkRoot(this.npcs[i].mesh, `npc_${this.npcs[i].def.id}`, -0.18);
        }
        for (let i = 0; i < this.monsters.length; i++) {
          const m = this.monsters[i];
          if (m.alive && !m.def.flying) checkRoot(m.mesh, `mob_${m.def.id}_${m.idx}`, -0.22);
        }
        const roots = [...(this.animRefs?.qaAuditRoots || []), ...(this.mapFill?.qaRoots || [])];
        for (let i = 0; i < roots.length; i++) {
          checkRoot(roots[i], roots[i].name || `arch_${i}`, -0.45);
        }
        return violations;
      },
      setDiagnosticAlbedoMode: (enabled) => {
        this.scene.overrideMaterial = enabled ? diagClayMat : null;
        renderFrames(2);
      },
      getPlayerSnapshot: () => ({
        y: Number(this.playerPos.y.toFixed(3)),
        onGround: this.onGround,
        bridgeSprint: this.bridgeSprint,
        activeAction: this.playerAvatar?.getState?.()?.activeAction || null
      }),
      getAvatarInfo: () => ({
        rigMode: this.playerAvatar?.rigMode || (this.playerRig ? 'legacy-11' : 'fallback'),
        clipsCount: this.playerAvatar?.animations?.length || 0,
        state: this.playerAvatar?.getState?.() || null,
        eastNpcRigs: (this.mapFill?.extraNpcs || []).map((n) => ({ id: n.def.id, hasRig: Boolean(n.rig) }))
      }),
      setPlayerForQa: (x, z, yaw = 0, camPos = null, lookAt = null) => {
        const y = getFloor15WalkableHeight(x, z);
        this.onNiche = null;
        this.ridingCage = null;
        this.waitingForCage = null;
        this.playerPos.set(x, y, z);
        this.playerVel.set(0, 0, 0);
        this.playerYaw = yaw;
        this.playerGroup.position.copy(this.playerPos);
        this.playerGroup.rotation.y = yaw;
        this.playerGroup.visible = true;
        if (this.playerAvatar?.group) this.playerAvatar.group.visible = true;
        this.playerAvatar?.setForm?.('combat', { animate: false });
        for (let k = 0; k < 4; k++) {
          this.playerAvatar?.update?.(0.08, { speed: 0, walkPhase: 0, time: this.elapsed + k * 0.08, wade: 0, grounded: true, turnBank: 0 });
        }
        if (camPos && lookAt) {
          this.camMode = 'qa';
          this.camera.position.set(camPos[0], camPos[1], camPos[2]);
          this.camera.lookAt(lookAt[0], lookAt[1], lookAt[2]);
          this.camera.updateMatrixWorld(true);
        }
        renderFrames(4);
      },
      placeCableRideQa: () => {
        const cage = this.animRefs?.cages?.[0];
        if (!cage) return null;
        cage.userData.phase = 0.32;
        this._updateTideAndWeather(0.016);
        this.ridingCage = { cage, side: 'west', destSide: 'east', departed: true };
        this.playerAvatar?.setForm?.('relaxed', { animate: false });
        this._updatePlayer(0.016);
        for (let k = 0; k < 4; k++) {
          this.playerAvatar?.update?.(0.08, { speed: 0, walkPhase: 0, time: this.elapsed + k * 0.08, wade: 0, grounded: true, turnBank: 0 });
        }
        this.camMode = 'qa';
        this.camera.position.set(cage.position.x + 4.8, cage.position.y - 1.6, cage.position.z + 8.5);
        this.camera.lookAt(cage.position.x, cage.position.y - 2.6, cage.position.z);
        this.camera.updateMatrixWorld(true);
        renderFrames(4);
        return {
          cagePos: [cage.position.x, cage.position.y, cage.position.z].map((v) => Number(v.toFixed(2))),
          playerPos: [this.playerPos.x, this.playerPos.y, this.playerPos.z].map((v) => Number(v.toFixed(2)))
        };
      },
      runNewBugFixesChecks: () => {
        const savedPos = this.playerPos.clone();
        const savedVel = this.playerVel.clone();
        const savedYaw = this.camYaw;
        const savedPYaw = this.playerYaw;
        const savedMode = this.camMode;
        const savedStarted = this.started;
        const savedPaused = this.paused;
        const savedOnGround = this.onGround;
        const savedNiche = this.onNiche;
        const savedRide = this.ridingCage;
        const savedWait = this.waitingForCage;
        const savedCages = (this.animRefs?.cages || []).map((c) => c.userData.phase);

        this.started = true; this.paused = false; this.camMode = 'third'; this.onNiche = null; this.ridingCage = null; this.waitingForCage = null;

        // 1. Shift tap/hold via engine check (world-ui.js bridge checked in Playwright DOM too)
        this.playerPos.set(-96, 32.1, 2); this.playerVel.set(0, 0, 0); this.onGround = true;
        const yBeforeShift = this.playerPos.y;
        this.bridgeSprint = true;
        this._updatePlayer(0.1);
        const yDuringShift = this.playerPos.y;
        this.bridgeSprint = false;

        // 2. Jump animation completes and clears activeAction (not stuck!)
        this.playerAvatar?.setForm?.('combat', { animate: false });
        this.onGround = true;
        this.triggerJump();
        const actionRightAfterJump = this.playerAvatar?.getState?.()?.activeAction || null;
        for (let i = 0; i < 60; i++) {
          this.onGround = i > 30;
          this.playerAvatar?.update?.(0.02, { speed: 0, walkPhase: 0, time: this.elapsed + i * 0.02, wade: 0, grounded: this.onGround, turnBank: 0 });
        }
        const actionAfter1_2s = this.playerAvatar?.getState?.()?.activeAction || null;

        // 3. Cableway: mid-span -> MUST wait (no levitation!), then when cage docks -> boards THAT cage!
        const cages = this.animRefs?.cages || [];
        cages.forEach((c) => { c.userData.phase = 0.32; });
        this._updateTideAndWeather(0.016);
        const cableW = this.interactables.find((i) => i.id === 'cable_w');
        this.playerPos.set(cableW.x, cableW.y, cableW.z);
        this.state.col = Math.max(this.state.col, 100);
        this._executeInteractable(cableW);
        const midRide = this.ridingCage;
        const midWait = this.waitingForCage;
        const midEta = this._getMinCageEtaSec('west');
        // Now dock cage 0 at west station and tick player -> auto-boards cage 0!
        cages[0].userData.phase = 0.02;
        this._updateTideAndWeather(0.016);
        this._updatePlayer(0.016);
        const dockedRideOk = Boolean(this.ridingCage && this.ridingCage.cage === cages[0]);
        const rideDeltaY = this.ridingCage ? (this.playerPos.y - cages[0].position.y) : null;
        this.ridingCage = null;
        this.waitingForCage = null;

        // 4. Cliff rim blocking (walk East off Brinehold rim, walk West up cliff from Crustflat, walk down Ramp B)
        this.playerPos.set(-55.5, 32.1, 16); this.playerVel.set(0, 0, 0); this.onGround = true;
        this.camYaw = -Math.PI * 0.5; // East (+X)
        this.bridgeMoves.forward = true;
        for (let i = 0; i < 40; i++) this._updatePlayer(0.025);
        const rimDropY = this.playerPos.y;
        const rimDropX = this.playerPos.x;

        this.playerPos.set(-41.5, getFloor15WalkableHeight(-41.5, 16), 16); this.playerVel.set(0, 0, 0); this.onGround = true;
        this.camYaw = Math.PI * 0.5; // West (-X)
        for (let i = 0; i < 40; i++) this._updatePlayer(0.025);
        const climbUpY = this.playerPos.y;
        const climbUpX = this.playerPos.x;

        // Ramp B walkability test (58, 28, 32 -> toward 32, 0.35, 42)
        const rampStartY = getFloor15WalkableHeight(58, 32);
        this.playerPos.set(58, rampStartY, 32); this.playerVel.set(0, 0, 0); this.onGround = true;
        const rampDirX = 32 - 58, rampDirZ = 42 - 32;
        this.camYaw = Math.atan2(-rampDirX, -rampDirZ);
        for (let i = 0; i < 60; i++) this._updatePlayer(0.03);
        const rampEndY = this.playerPos.y;
        const rampEndX = this.playerPos.x;
        this.bridgeMoves.forward = false;

        // Restore
        cages.forEach((c, i) => { c.userData.phase = savedCages[i]; });
        this._updateTideAndWeather(0.016);
        this.playerPos.copy(savedPos); this.playerVel.copy(savedVel);
        this.camYaw = savedYaw; this.playerYaw = savedPYaw; this.camMode = savedMode;
        this.started = savedStarted; this.paused = savedPaused;
        this.onGround = savedOnGround; this.onNiche = savedNiche;
        this.ridingCage = savedRide; this.waitingForCage = savedWait;

        return {
          shiftDeltaY: Number((yDuringShift - yBeforeShift).toFixed(3)),
          actionRightAfterJump,
          actionAfter1_2s,
          cableMidSpanRiding: Boolean(midRide),
          cableMidSpanWaiting: Boolean(midWait),
          cableMidEtaSec: Number((midEta || 0).toFixed(2)),
          cableDockedAutoBoarded: dockedRideOk,
          cableRideDeltaY: rideDeltaY !== null ? Number(rideDeltaY.toFixed(3)) : null,
          cliffRimDropBlocked: rimDropY > 28.0,
          cliffRimDropEnd: { x: Number(rimDropX.toFixed(2)), y: Number(rimDropY.toFixed(2)) },
          cliffClimbUpBlocked: climbUpY < 5.0,
          cliffClimbUpEnd: { x: Number(climbUpX.toFixed(2)), y: Number(climbUpY.toFixed(2)) },
          rampBStartY: Number(rampStartY.toFixed(2)),
          rampBEnd: { x: Number(rampEndX.toFixed(2)), y: Number(rampEndY.toFixed(2)) },
          rampBWalkable: rampEndY < rampStartY - 3.0
        };
      },
      getTelemetry: () => ({
        drawCalls: this._perfStats.drawCalls,
        mainDrawCalls: this._perfStats.mainDrawCalls,
        triangles: this._perfStats.triangles,
        geometries: this._perfStats.geometries,
        textures: this._perfStats.textures,
        hasEnvironmentIBL: this._hasEnvIBL || Boolean(this.scene.environment),
        fps: this.currentFps,
        qualityMode: this.qualityMode,
        drsScale: this.drs ? Number(this.drs.scale.toFixed(2)) : 1,
        attackTokensInUse: this.attackTokenPool.countActive()
      }),
      runFunctionalChecks: () => {
        // 1. Camera-relative W movement test (rotate yaw +90°, press forward, check dot product)
        const savedPos = this.playerPos.clone();
        const savedYaw = this.camYaw;
        const savedMode = this.camMode;
        const savedStarted = this.started;
        const savedPaused = this.paused;
        this.started = true; this.paused = false; this.camMode = 'third';
        this.playerPos.set(-96, 32.1, 2); this.playerVel.set(0, 0, 0);
        this.camYaw = 0.0; // Facing -Z (North)
        this.bridgeMoves.forward = true;
        this._updatePlayer(0.15);
        const dxN = this.playerPos.x - (-96), dzN = this.playerPos.z - 2;
        const lenN = Math.hypot(dxN, dzN) || 1;
        const dotNorth = (dxN * 0 + dzN * (-1)) / lenN;
        // Now rotate camera 90° to face +X (East: camYaw = -PI/2)
        this.playerPos.set(-96, 32.1, 2); this.playerVel.set(0, 0, 0);
        this.camYaw = -Math.PI * 0.5;
        this._updatePlayer(0.15);
        const dxE = this.playerPos.x - (-96), dzE = this.playerPos.z - 2;
        const lenE = Math.hypot(dxE, dzE) || 1;
        const dotEast = (dxE * 1 + dzE * 0) / lenE;
        this.bridgeMoves.forward = false;

        // 2. Low-tide sunken iron quest link test
        const prevIron = this.state.quests.quench_seal.sunkenIron || 0;
        const prevWater = this.waterY;
        this.waterY = 0.25;
        const ironNode = this.interactables.find((i) => i.id === 'sunken_iron_1');
        if (ironNode) { ironNode.cooldown = 0; this._executeInteractable(ironNode); }
        const afterIron = this.state.quests.quench_seal.sunkenIron || 0;
        // Restore
        this.state.quests.quench_seal.sunkenIron = prevIron;
        if (ironNode) ironNode.cooldown = 0;
        this.waterY = prevWater;
        this.playerAvatar?.setForm?.('combat', { animate: false });

        // 3. East village interactables count (X >= 55 && X <= 105)
        const eastTypes = [...new Set(this.interactables.filter((i) => i.x >= 55 && i.x <= 105).map((i) => i.type))];
        const eastCount = this.interactables.filter((i) => i.x >= 55 && i.x <= 105).length;

        this.playerPos.copy(savedPos); this.camYaw = savedYaw; this.camMode = savedMode;
        this.started = savedStarted; this.paused = savedPaused;
        return {
          camRelDotNorth: Number(dotNorth.toFixed(3)),
          camRelDotEast: Number(dotEast.toFixed(3)),
          sunkenIronBefore: prevIron,
          sunkenIronAfter: afterIron,
          eastInteractableCount: eastCount,
          eastInteractableTypes: eastTypes,
          monsterCount: this.monsters.length,
          totalInteractables: this.interactables.length
        };
      }
    };
  }

  /** 每 0.25 秒整理主城可見行人互動點（最多 2 個；任務對象與固定設施優先，不搶 E 鍵） */
  /** 草在主角與身旁路人的腳邊倒下，走過後彈回 */
  _treadGrass() {
    const p = this.playerPos, near = (this._treadNear ??= []);
    near.length = 0;
    for (const q of this.disc?.crowd?.active || []) {
      const x = q.wx ?? q.x, z = q.wz ?? q.z, d = (x - p.x) ** 2 + (z - p.z) ** 2;
      if (d < 400) near.push({ x, y: q.wy ?? q.y0, z, d });
    }
    near.sort((a, b) => a.d - b.d);
    (this._tread ??= new Tread()).update(p, this.elapsed, near);
  }

  _syncTownCrowdInteractables(dt) {
    this._townCrowdSyncT = (this._townCrowdSyncT || 0) - dt;
    if (this._townCrowdSyncT > 0) return;
    this._townCrowdSyncT = 0.25;
    this._townCrowdLive ??= new Map();

    const p = this.playerPos;
    const want = new Map();
    if (this.townCrowd?.nearby) {
      // Yield to any non-crowd interactable (core NPC, quest object, shop, inn, etc.) within 3.8m
      const blocked = this.interactables.some((it) => {
        if (it._crowd) return false;
        const d = Math.hypot(it.x - p.x, it.z - p.z);
        return d < Math.min(3.8, it.radius || 3.8) && Math.abs((it.y ?? p.y) - p.y) < 3.0;
      });
      if (!blocked) {
        const near = this.townCrowd.nearby(p, 3.2, 2);
        for (const m of near) {
          const per = personaForTownCrowd(m);
          const id = `crowd:${m.index}`;
          want.set(id, {
            id,
            _crowd: true,
            type: 'npc',
            npcId: id,
            x: m.x,
            y: m.y,
            z: m.z,
            radius: 3.1,
            label: `[E] 與${per.roleZh}・${per.nameZh}交談`,
            labelEn: `[E] Talk to ${per.nameEn} (${per.roleEn})`
          });
        }
      }
    }

    for (const [id, obj] of this._townCrowdLive) {
      if (!want.has(id)) {
        const idx = this.interactables.indexOf(obj);
        if (idx >= 0) this.interactables.splice(idx, 1);
        this._townCrowdLive.delete(id);
      }
    }
    for (const [id, obj] of want) {
      const cur = this._townCrowdLive.get(id);
      if (cur) Object.assign(cur, obj);
      else {
        this._townCrowdLive.set(id, obj);
        this.interactables.push(obj);
      }
    }
  }

  /** Clean GPU, audio & RAF resource teardown (v4.0 §0.4 #14 zero-leak compliance) */
  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    closeFiles();
    if (this._rafId) cancelAnimationFrame(this._rafId);
    if (this._onContextLost) this.canvas?.removeEventListener?.('webglcontextlost', this._onContextLost);
    if (this._onContextRestored) this.canvas?.removeEventListener?.('webglcontextrestored', this._onContextRestored);
    this.burst.dispose();
    this.travel.dispose();
    this.townCrowd?.dispose();
    for (const n of this.npcs) n.rig?.dispose();
    this.fpsMeter?.dispose();
    this.warnings?.dispose();
    this.audio?.dispose?.();
    this.postPipeline?.dispose?.();
    this.mirrorRT?.dispose?.();
    this._mirrorDummyTex?.dispose?.();
    this._envRT?.dispose?.();
    this.vfxPool?.dispose?.();
    this.combatFx?.dispose?.();
    this.worldAttackFx?.dispose?.();
    this.nearWeather?.dispose?.();
    this.almanac?.dispose();
    this.aincradSky?.dispose?.();
    this.playerAvatar?.dispose?.();
    this.interactTargets?.clear?.();
    this.followCam?.clearBlockers?.();
    this.scene.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        const ms = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (let i = 0; i < ms.length; i++) ms[i]?.dispose?.();
      }
    });
    this.renderer?.dispose?.();
    try { this.renderer?.forceContextLoss?.(); } catch {}
  }
}
