/**
 * SAO 100 Floors — Floor 015 Full Playable 3D Open-World Engine
 * Combines Floor 001's PBR 3D RPG immersion + Floor 080's full-floor survival & orbit telemetry
 * with ALL Floor 015 lore: 12h dynamic tide (0m <-> 18m), 45/20/5m E2 bells, 68->132Hz steel gauge,
 * rideable high-altitude cableway, 5 NPCs, 5 quests (incl. @bruceko Lotti), 5 monster species,
 * 6 canonical items, tavern rumors, and seamless Boss Chamber portal -> ./boss.html.
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { createAincradCinemaPipeline } from '../floor-001/aincrad-lighting.js';
import { loadSharedGlb } from './shared-rig-loader.js';
import { Floor015WorldAudio } from './world-audio.js';
import {
  WEAPONS, ITEMS, MATERIALS, LANDMARKS, TIDE_PHASES, WEATHERS,
  MONSTER_DEFS, NPC_DEFS, loadPersistedState, persistState
} from './world-data.js';
import {
  createFloor15Materials, getFloor15Height, getFloor15Surface,
  buildFloor15Terrain, buildWorldArchitecture, buildNpcRig, buildMonsterRig, makeFloatingLabel
} from './world-assets.js';

const PBR_BASE = new URL('../floor-001/textures/pbr/', import.meta.url).href;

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

    // Tide & Weather Simulation (starts at 1.2h = Low Tide so players can immediately explore!)
    this.tideHours = 1.2;
    this.timeScale = 60; // 60x: 1 game hour = 60 real seconds
    this.weatherIdx = 0;
    this.weatherTimer = 0;
    this.lastBellFired = -1;
    this.waterY = 0.25;
    this.pillarHz = 68;
    this.tidePhase = TIDE_PHASES[0];

    // Camera Mode: 'third' (playable RPG) | 'orbit' (Floor-080-style full-floor overview)
    this.camMode = 'third';
    this.camYaw = Math.PI * 0.48;
    this.camPitch = 0.28;
    this.camDist = 9.5;
    this.dragging = false;
    this.lastPtr = { x: 0, y: 0 };

    // Player Kinematics & Combat
    this.keys = {};
    this.touchMove = { x: 0, z: 0 };
    this.playerPos = new THREE.Vector3(-104, 32.0, 2);
    this.playerVel = new THREE.Vector3();
    this.playerYaw = Math.PI * 0.5;
    this.onGround = true;
    this.onNiche = null; // { id, x, y, z } when standing atop a +20m Shelter Niche!
    this.ridingCage = null; // { fromX, toX, fromY, toY, t, speed }
    this.stepTimer = 0;
    this.attackCd = 0;
    this.skillCd = 0;
    this.dodgeTimer = 0;
    this.attackAnim = 0;
    this.comboStep = 0;
    this.currentSurface = { zone: 'brinehold', zoneZh: '主城：索橋鎮・布萊恩港', safe: true, surface: 'basalt', surfaceZh: '防滑玄武岩板', friction: 0.76 };
    this.lastZoneId = 'brinehold';

    // Performance, Quality & Zero-GC Scratch Pool
    const isCoarse = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)')?.matches;
    const lowCores = typeof navigator !== 'undefined' && navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4;
    this.qualityMode = (isCoarse || lowCores) ? 'balanced' : 'cinema';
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
    this._sharedShardGeo = new THREE.TetrahedronGeometry(0.24, 0);
    this._sharedSlimeGeo = new THREE.CircleGeometry(3.5, 16);
    this._sharedSlimeMat = new THREE.MeshBasicMaterial({ color: 0x3b8b7c, transparent: true, opacity: 0.45 });

    this.npcs = [];
    this.monsters = [];
    this.interactables = [];
    this.slimePatches = [];
    this.vfxList = [];
    this.activeInteractable = null;

    this._initRenderer();
    this._initScene();
    this._initPlayer();
    this._initWorld();
    this._initEvents();
    this.setQuality(this.qualityMode, true);
    this._syncWorldFlagsVisuals();
    this._animate();
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }

  setQuality(mode = 'cinema', silent = false) {
    if (!['cinema', 'balanced', 'fast'].includes(mode)) mode = 'cinema';
    this.qualityMode = mode;
    if (!silent) this._qualityPinned = true;
    const dpr = window.devicePixelRatio || 1;
    if (mode === 'cinema') {
      this.renderer.setPixelRatio(Math.min(dpr, 1.5));
      this.renderer.shadowMap.enabled = true;
      if (this.sun) this.sun.castShadow = true;
      this.useCinemaPipeline = !!this.cinemaPipeline;
    } else if (mode === 'balanced') {
      this.renderer.setPixelRatio(Math.min(dpr, 1.25));
      this.renderer.shadowMap.enabled = true;
      if (this.sun) this.sun.castShadow = true;
      this.useCinemaPipeline = false;
    } else {
      this.renderer.setPixelRatio(Math.min(dpr, 1.0));
      this.renderer.shadowMap.enabled = false;
      if (this.sun) this.sun.castShadow = false;
      this.useCinemaPipeline = false;
    }
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.cb.onQualityChange?.(mode);
    if (!silent) {
      const labels = {
        cinema: '🎬 電影畫質（4× MSAA Contact AO + Bloom）',
        balanced: '⚡ 平衡高幀（ACES Filmic 直出 60fps）',
        fast: '🪶 極速省電（行動裝置／內顯最高流暢度）'
      };
      this.cb.onToast?.(`⚙ 畫質模式已切換：${labels[mode]}`, 'info');
    }
  }

  _initScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x527fa6);
    this.scene.fog = new THREE.FogExp2(0x7ca2c0, 0.0024);

    this.camera = new THREE.PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.3, 1200);
    this.camera.position.set(-116, 40, 12);

    this.orbit = new OrbitControls(this.camera, this.canvas);
    this.orbit.enableDamping = true;
    this.orbit.enabled = false;
    this.orbit.maxDistance = 420;
    this.orbit.minDistance = 16;
    this.orbit.target.set(0, 14, 0);

    // Official Floor 001/041 4x MSAA Depth-Aware Contact AO + Linear Bloom Cinema Pipeline (MIT)
    this.lightingMood = 'afternoon';
    this.cinemaPipeline = createAincradCinemaPipeline(this.renderer, this.camera);
    this.cinemaPipeline?.setMood('afternoon');

    // Shared CC0 HDRI environment from Floor 001 with PMREM pre-filtering (zero duplication & faster IBL!)
    new RGBELoader().load(`${PBR_BASE}aincrad_sky_1k.hdr`, (hdr) => {
      try {
        const pmrem = new THREE.PMREMGenerator(this.renderer);
        const envRT = pmrem.fromEquirectangular(hdr);
        this.scene.environment = envRT.texture;
        this.scene.environmentIntensity = 0.68;
        hdr.dispose();
        pmrem.dispose();
      } catch {
        hdr.mapping = THREE.EquirectangularReflectionMapping;
        this.scene.environment = hdr;
        this.scene.environmentIntensity = 0.65;
      }
    }, undefined, () => {});

    // Atmospheric Coastal Fjord Lighting
    this.hemi = new THREE.HemisphereLight(0xbbe0ff, 0x3b4856, 1.15);
    this.scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight(0xfff1d6, 2.25);
    this.sun.position.set(-120, 165, 85);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.near = 20;
    this.sun.shadow.camera.far = 480;
    const d = 160;
    this.sun.shadow.camera.left = -d;
    this.sun.shadow.camera.right = d;
    this.sun.shadow.camera.top = d;
    this.sun.shadow.camera.bottom = -d;
    this.sun.shadow.bias = -0.0005;
    this.scene.add(this.sun);

    // Custom Rayleigh/Mie Coastal Fjord Sky Dome
    this.skyUniforms = {
      uZenith: { value: new THREE.Color(0x164178) },
      uHorizon: { value: new THREE.Color(0x9bc4de) },
      uSunDir: { value: new THREE.Vector3(-0.52, 0.56, 0.36).normalize() },
      uSunCol: { value: new THREE.Color(0xfff0cc) }
    };
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(560, 32, 20),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: this.skyUniforms,
        vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `
          uniform vec3 uZenith, uHorizon, uSunDir, uSunCol;
          varying vec3 vDir;
          void main() {
            float h = clamp(vDir.y * 0.85 + 0.15, 0.0, 1.0);
            vec3 col = mix(uHorizon, uZenith, pow(h, 0.58));
            float sunDot = max(dot(normalize(vDir), uSunDir), 0.0);
            col += uSunCol * (pow(sunDot, 24.0) * 0.35 + pow(sunDot, 220.0) * 1.1);
            gl_FragColor = vec4(col, 1.0);
          }
        `
      })
    );
    this.scene.add(sky);

    // Dynamic Translucent Animated Fjord Ocean Plane (Organic multi-directional ripples — ZERO polka dots!)
    this.waterUniforms = {
      uTime: { value: 0 },
      uDeepCol: { value: new THREE.Color(0x0b3550) },
      uShallowCol: { value: new THREE.Color(0x1b6e87) },
      uFoamCol: { value: new THREE.Color(0xdaf1f8) },
      uSurge: { value: 0 }
    };
    const waterGeo = new THREE.PlaneGeometry(420, 420, 84, 84);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.ShaderMaterial({
      transparent: true,
      uniforms: this.waterUniforms,
      vertexShader: `
        uniform float uTime, uSurge;
        varying vec3 vWorldPos;
        varying float vCrest;
        void main() {
          vec3 p = position;
          float w1 = sin(p.x * 0.11 + p.z * 0.07 + uTime * 1.45) * 0.18;
          float w2 = sin(p.x * -0.06 + p.z * 0.19 - uTime * 1.95) * 0.12;
          float w3 = cos(p.x * 0.27 - p.z * 0.22 + uTime * 2.4) * 0.05;
          float h = (w1 + w2 + w3) * (1.0 + uSurge * 1.6);
          p.y += h;
          vCrest = h;
          vec4 wp = modelMatrix * vec4(p, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uDeepCol, uShallowCol, uFoamCol;
        uniform float uTime, uSurge;
        varying vec3 vWorldPos;
        varying float vCrest;
        void main() {
          vec2 uv = vWorldPos.xz;
          float r1 = sin(uv.x * 0.42 + uv.y * 0.29 + uTime * 1.9);
          float r2 = sin(uv.x * -0.31 + uv.y * 0.53 - uTime * 2.3);
          float r3 = sin(uv.x * 0.77 - uv.y * 0.61 + uTime * 3.1);
          float ripple = (r1 + r2 + r3) / 3.0;
          vec3 col = mix(uDeepCol, uShallowCol, clamp(0.45 + ripple * 0.35 + vCrest * 0.3, 0.0, 1.0));
          // Delicate directional sun glint & surge foam streaks
          float glint = pow(max(0.0, ripple), 5.0) * 0.42;
          float surgeStreak = smoothstep(0.28, 0.62, vCrest) * (0.14 + uSurge * 0.48);
          col += uFoamCol * (glint + surgeStreak);
          gl_FragColor = vec4(col, 0.84);
        }
      `
    });
    this.waterMesh = new THREE.Mesh(waterGeo, waterMat);
    this.waterMesh.position.y = this.waterY;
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
    this.playerRig = null;

    // Load shared Floor 001 Kirito-style Swordsman GLB + Straight Sword (zero binary duplication!)
    this.walkPhase = 0;
    loadSharedGlb('player_swordsman.glb', { targetHeight: 1.78, role: 'player' })
      .then((rig) => {
        if (!rig || !rig.group) return;
        fallback.visible = false;
        this.playerRig = rig;
        this.playerGroup.add(rig.group);
        // Attach shared blade to rightHandBone socket
        loadSharedGlb('weapon_straight_sword.glb', { targetHeight: 1.24, role: 'weapon_sword' }).then(w => {
          if (w?.group && rig.rightHandBone) {
            w.group.rotation.set(Math.PI * 0.46, 0, 0);
            w.group.position.set(0, -0.02, 0.06);
            rig.rightHandBone.add(w.group);
          }
        }).catch(() => {});
      })
      .catch(() => {});

    // Physical Sword Swing Slash Arc VFX Mesh
    this.slashArc = new THREE.Mesh(
      new THREE.RingGeometry(1.1, 3.2, 24, 1, -Math.PI * 0.55, Math.PI * 1.1),
      new THREE.MeshBasicMaterial({ color: 0x6ce8ff, transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    this.slashArc.rotation.x = -Math.PI / 2;
    this.slashArc.position.y = 1.15;
    this.playerGroup.add(this.slashArc);
  }

  _initWorld() {
    this.mats = createFloor15Materials();
    this.terrainMesh = buildFloor15Terrain(this.mats);
    this.scene.add(this.terrainMesh);
    this.animRefs = buildWorldArchitecture(this.scene, this.mats);

    // 1. SPAWN ALL 5 CANONICAL FLOOR 015 NPCs
    NPC_DEFS.forEach(def => {
      const mesh = buildNpcRig(def);
      const y = getFloor15Height(def.x, def.z);
      mesh.position.set(def.x, y, def.z);
      mesh.rotation.y = def.rotY;
      this.scene.add(mesh);
      this.npcs.push({ def, mesh, y });
      this.interactables.push({
        id: `npc_${def.id}`,
        type: 'npc',
        npcId: def.id,
        x: def.x, y, z: def.z,
        radius: 4.5,
        label: `[E] 與 ${def.name} 交談`
      });
    });

    // 2. SPAWN INTERACTABLE WORLD OBJECTS (Cableway, Inn Rumors, Pipes, Ore, Niches, Quench-Vault, Sluice Winches, Boss Portal!)
    // Main Triple Cableway West & East Stations
    this.interactables.push(
      { id: 'cable_w', type: 'cableway', side: 'west', x: -55, y: 32, z: 0, radius: 5.5, label: '[E] 搭乘主懸索吊籠前往東岸索爾特崖' },
      { id: 'cable_e', type: 'cableway', side: 'east', x: 55, y: 28, z: 0, radius: 5.5, label: '[E] 搭乘主懸索吊籠返回西岸布萊恩港' }
    );
    // Tidemark Inn Rumor Board & Rest
    this.interactables.push({
      id: 'tidemark_inn', type: 'inn', x: -94, y: 32, z: 24, radius: 5.0,
      label: '[E] 進入「潮痕亭」酒館（閱讀 3 則異聞 ＆ 休息回復）'
    });
    // 3 Bronze Resonance Pipe Sockets (Heinz's Quest)
    [
      { idx: 0, x: -12, z: 6,    name: '一號點（白殼鹽灘中段）' },
      { idx: 1, x: -6,  z: 48,   name: '二號點（鋼柱潮穴入口）' },
      { idx: 2, x: -10, z: -134, name: '三號點（沉潮海閘塔北口前）' }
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
        label: `[E] 打入青銅共鳴水位管 · ${p.name}`
      });
    });

    // 3 Harvestable Weathered Steel Ore Veins inside Rivet-Pillar Hollow
    [[-10, 52], [8, 56], [-4, 62]].forEach(([ox, oz], idx) => {
      const oy = getFloor15Height(ox, oz);
      const vein = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 0), this.mats.oreGlow);
      vein.position.set(ox, oy + 0.55, oz);
      this.scene.add(vein);
      this.interactables.push({
        id: `ore_${idx}`, type: 'ore', mesh: vein, cooldown: 0, x: ox, y: oy, z: oz, radius: 3.6,
        label: '[E] 採集「風蝕精鋼原礦」'
      });
    });

    // 4 Elevated +20m Shelter Niche Ladders (Base climb UP & Top climb DOWN + Lotti Quest interactables!)
    [
      { id: 'north',   name: '北避潮石龕（+20m）', x: -40.3, topX: -44, z: -78 },
      { id: 'central', name: '中央避潮石龕（+20m）', x: -41.3, topX: -45, z: 6 },
      { id: 'south',   name: '南避潮石龕（+20m）', x: -40.3, topX: -44, z: 92 },
      { id: 'east4',   name: '東4號避潮石龕（+20m）', x: 41.3, topX: 45, z: -48 }
    ].forEach(n => {
      const baseY = getFloor15Height(n.x, n.z);
      this.interactables.push(
        { id: `ladder_up_${n.id}`, type: 'ladder_up', niche: n, x: n.x, y: baseY, z: n.z, radius: 4.8, label: `[E] 攀爬鐵梯登上 ${n.name}` },
        { id: `ladder_dn_${n.id}`, type: 'ladder_dn', niche: n, x: n.topX, y: 20.5, z: n.z, radius: 4.5, label: `[E] 沿鐵梯下回白殼鹽灘 / 檢視石龕` }
      );
    });

    // Hidden Submerged Quench-Vault Interactables (Klaus's Hidden Quest — F014 -> F033!)
    this.interactables.push(
      { id: 'vault_decoy', type: 'vault_decoy', x: -39, y: 0.25, z: 56, radius: 4.0, label: '[E] 敲碎入口乾鹽殼（聲東擊西引開巨螯蝦！）' },
      { id: 'vault_stele', type: 'vault_stele', x: -50, y: 0.25, z: 56, radius: 4.2, label: '[E] 拓印「無名鍛造大師鹽浴銘文石碑」' }
    );

    // Sunken Sluice Labyrinth: 3 Counterweight Winches + West Auxiliary Pressure Valve + Boss Portal!
    [-8.5, 0, 8.5].forEach((wx, idx) => {
      this.interactables.push({
        id: `winch_${idx}`, type: 'winch', idx, x: wx, y: 4.1, z: -162, radius: 3.8,
        label: `[E] 轉動青銅配重絞盤 (${idx + 1}/3)`
      });
    });
    this.interactables.push(
      { id: 'sluice_valve', type: 'sluice_valve', x: -12, y: 4.1, z: -158, radius: 4.2, label: '[E] 拉動西側副洩水閥（高壓水柱沖離重裝蟹衛！）' },
      { id: 'boss_portal', type: 'boss_portal', x: 0, y: 8.5, z: -178, radius: 6.5, label: '[E] 推開海閘巨門 · 迎戰守層 Boss「斷潮重螯・克萊斯」⚔' }
    );

    // 3. SPAWN ALL 5 CANONICAL FLOOR 015 MONSTER SPECIES!
    const spawns = [
      // White Crustflat: Brine-Crust Hermits (Lv.26)
      { type: 'brine_hermit', x: -16, z: -14 },
      { type: 'brine_hermit', x: 14,  z: -28 },
      { type: 'brine_hermit', x: -24, z: 10, nicheCentral: true },
      { type: 'brine_hermit', x: -32, z: 4,  nicheCentral: true },
      { type: 'brine_hermit', x: 18,  z: 22 },
      // Southwest Brine-Mist Fen: Reef-Mist Monitors (Lv.27)
      { type: 'reef_monitor', x: -84,  z: 92 },
      { type: 'reef_monitor', x: -108, z: 112 },
      { type: 'reef_monitor', x: -78,  z: 124 },
      // East Cliffline Walk: Cable-Ospreys (Lv.28)
      { type: 'cable_osprey', x: 72, z: -50 },
      { type: 'cable_osprey', x: 74, z: -78 },
      { type: 'cable_osprey', x: 68, z: -104 },
      // Rivet-Pillar Hollow & Quench-Vault: Tide-Hollow Lobsters (Lv.29)
      { type: 'hollow_lobster', x: -8,  z: 58 },
      { type: 'hollow_lobster', x: 12,  z: 50 },
      { type: 'hollow_lobster', x: -47, z: 56, vaultGuard: true },
      // Sunken Sluice Labyrinth: Sluice Armored Guards (Lv.30 Elite)
      { type: 'sluice_guard', x: -5, z: -165, labyrinthGuard: true },
      { type: 'sluice_guard', x: 6,  z: -165, labyrinthGuard: true }
    ];
    spawns.forEach((sp, idx) => this._spawnMonster(sp, idx));

    // Floating 3D Landmark Signs so Orbit Overview & Exploration feel instantly readable!
    [
      { txt: '索橋鎮・布萊恩港', sub: 'BRINEHOLD +32m', x: -94, y: 49, z: 6, col: '#fde68a' },
      { txt: '雙擺青銅潮鐘樓', sub: 'E2 TIDE BELL', x: -78, y: 61, z: 26, col: '#fbbf24' },
      { txt: '650m 主懸索渡口', sub: 'TRIPLE CABLEWAY', x: 0, y: 45, z: 0, col: '#7dd3fc' },
      { txt: '東岸採鹽村・索爾特崖', sub: 'SALTLEDGE +28m', x: 74, y: 44, z: 4, col: '#7dd3fc' },
      { txt: '白殼鹽灘', sub: 'CRUSTFLAT 0m', x: 0, y: 12, z: -16, col: '#e2e8f0' },
      { txt: '鋼柱潮穴 (6×8m 鋼柱)', sub: '68Hz -> 132Hz', x: 0, y: 39, z: 54, col: '#f87171' },
      { txt: '隱藏：沉鐵淬火室', sub: 'LOW TIDE < 1.2m', x: -46, y: 11, z: 56, col: '#f59e0b' },
      { txt: '海霧鹽沼', sub: 'BRINE-MIST FEN', x: -96, y: 16, z: 108, col: '#34e0a1' },
      { txt: '北岬前哨・錨石站', sub: 'ANCHORPOST +22m', x: 44, y: 35, z: -124, col: '#fde68a' },
      { txt: '沉潮海閘塔 / BOSS 廳', sub: 'SUNKEN SLUICE', x: 0, y: 36, z: -166, col: '#fb7185' }
    ].forEach(l => {
      const sp = makeFloatingLabel(l.txt, l.sub, l.col);
      sp.scale.set(16, 4.0, 1);
      sp.position.set(l.x, l.y, l.z);
      this.scene.add(sp);
    });
  }

  _spawnMonster(sp, idx) {
    const def = MONSTER_DEFS[sp.type];
    const mesh = buildMonsterRig(sp.type, this.mats);
    const y = getFloor15Height(sp.x, sp.z);
    mesh.position.set(sp.x, y, sp.z);
    this.scene.add(mesh);
    this.monsters.push({
      id: `mob_${idx}`,
      def,
      mesh,
      home: new THREE.Vector3(sp.x, y, sp.z),
      pos: new THREE.Vector3(sp.x, y, sp.z),
      hp: def.hpMax,
      alive: true,
      respawnTimer: 0,
      atkTimer: 1.5,
      slimeTimer: 4,
      hitFlash: 0,
      flushed: false,
      distractedPos: null,
      nicheCentral: !!sp.nicheCentral,
      vaultGuard: !!sp.vaultGuard,
      labyrinthGuard: !!sp.labyrinthGuard
    });
  }

  _initEvents() {
    window.addEventListener('resize', () => {
      const w = window.innerWidth, h = window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    });

    window.addEventListener('keydown', (e) => {
      if (this.paused) return;
      const code = e.code;
      this.keys[code] = true;
      if (e.repeat) return;
      if (code === 'KeyE') this.triggerInteract();
      if (code === 'KeyJ') this.performAttack(false);
      if (code === 'KeyR') this.performAttack(true);
      if (code === 'KeyF') this.useFillet();
      if (code === 'KeyG') this.useOil();
      if (code === 'KeyV') this.toggleCameraMode();
      if (code === 'Digit1') this.equipWeapon('hammer');
      if (code === 'Digit2') this.equipWeapon('sword');
      if (code === 'Digit3') this.equipWeapon('rapier');
      if (code === 'Digit4' && this.state.hasFalchion) this.equipWeapon('falchion');
      if (code === 'Space') this.triggerJump();
    });
    window.addEventListener('keyup', (e) => { this.keys[e.code] = false; });

    this.canvas.addEventListener('pointerdown', (e) => {
      if (!this.started || this.paused) return;
      this.audio.ensure();
      if (e.button === 0 && this.camMode === 'third') {
        this.dragging = true;
        this.lastPtr = { x: e.clientX, y: e.clientY };
        this._ptrDownTime = performance.now();
        this._ptrMoved = 0;
      } else if (e.button === 2 && this.camMode === 'third') {
        this.performAttack(true);
      }
    });
    window.addEventListener('pointermove', (e) => {
      if (!this.dragging || this.camMode !== 'third') return;
      const dx = e.clientX - this.lastPtr.x;
      const dy = e.clientY - this.lastPtr.y;
      this._ptrMoved += Math.abs(dx) + Math.abs(dy);
      this.lastPtr = { x: e.clientX, y: e.clientY };
      this.camYaw -= dx * 0.0055;
      this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.0045, 0.06, 1.05);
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
    this.started = true;
    this.audio.ensure();
    this.audio.startBgm('town');
    this.audio.playBronzeBell(1);
    this.cb.onToast?.('🌊 歡迎降臨第 15 層《潮汐鹽峽與懸索渡口》！目前為低潮通行窗，可自由探索全層、對話 NPC 或挑戰野外怪。', 'info');
    this._emitHud();
  }

  setPaused(p) {
    this.paused = !!p;
    if (p) {
      this.keys = {};
      this.touchMove.x = 0;
      this.touchMove.z = 0;
    }
  }

  setTouchMove(x, z) {
    this.touchMove.x = THREE.MathUtils.clamp(x, -1, 1);
    this.touchMove.z = THREE.MathUtils.clamp(z, -1, 1);
  }

  addCameraDrag(dx, dy) {
    if (this.camMode !== 'third') return;
    this.camYaw -= dx * 0.0062;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.0048, 0.06, 1.05);
  }

  triggerJump() {
    if (this.onGround && !this.ridingCage && this.camMode === 'third' && !this.paused) {
      this.playerVel.y = 7.4;
      this.onGround = false;
      this.dodgeTimer = 0.35;
    }
  }

  toggleCameraMode(forceMode = null) {
    this.camMode = forceMode || (this.camMode === 'third' ? 'orbit' : 'third');
    this.orbit.enabled = this.camMode === 'orbit';
    if (this.camMode === 'orbit') {
      this.camera.position.set(-140, 145, 165);
      this.orbit.target.set(0, 14, -10);
      this.orbit.update();
      this.cb.onToast?.('🗺️ 已切換至「全層俯瞰軌道視角」：左鍵旋轉、右鍵平移、滾輪縮放（再按 V 返回第三人稱冒險）', 'info');
    } else {
      this.cb.onToast?.('⚔️ 已返回「第三人稱冒險視角」（WASD 移動、滑鼠左鍵揮劍、E 互動）', 'info');
    }
    this.cb.onCameraMode?.(this.camMode);
  }

  setTimeScale(scale) {
    this.timeScale = scale;
    this.cb.onToast?.(scale === 0 ? '⏸ 潮汐時間已暫停' : `⏱ 潮汐流速切換為 ${scale}×`, 'info');
  }

  setTidePreset(preset) {
    if (preset === 'lowest') this.tideHours = 1.8;
    else if (preset === 'warn20') this.tideHours = 3.66;
    else if (preset === 'surge') this.tideHours = 4.32;
    else if (preset === 'high') this.tideHours = 7.5;
    this.lastBellFired = -1;
    this._updateTideAndWeather(0);
    this.cb.onToast?.(`🌊 已切換潮位：${this.tidePhase.zh}（水位 ${this.waterY.toFixed(1)}m）`, 'info');
  }

  setWeather(idx) {
    this.weatherIdx = idx % WEATHERS.length;
    const w = WEATHERS[this.weatherIdx];
    this.cb.onToast?.(`☁ 天氣切換：${w.zh}（風速 ${w.wind.toFixed(1)} m/s）— ${w.note}`, 'info');
  }

  setLightingMood(mood = 'afternoon') {
    const MOODS = {
      afternoon: { zh: '午後晴空', zenith: 0x164178, horizon: 0x9bc4de, fog: 0x7ca2c0, sun: 0xfff1d6, sunInt: 2.25, hemiSky: 0xbbe0ff, hemiGnd: 0x3b4856, sunDir: [-0.52, 0.56, 0.36] },
      dawn:      { zh: '晨曦薄霧', zenith: 0x1a2c5a, horizon: 0xe2a27c, fog: 0xc29584, sun: 0xffc992, sunInt: 1.95, hemiSky: 0xf4bd9e, hemiGnd: 0x2f3b3a, sunDir: [-0.68, 0.26, -0.58] },
      dusk:      { zh: '黃昏金雲', zenith: 0x161a3f, horizon: 0xd6633b, fog: 0xa45d48, sun: 0xff8b44, sunInt: 2.05, hemiSky: 0xec8c62, hemiGnd: 0x2a1d1a, sunDir: [0.58, 0.20, 0.72] },
      warning:   { zh: '紅蓮警戒', zenith: 0x24070e, horizon: 0x8a1524, fog: 0x52121d, sun: 0xff4c5e, sunInt: 1.90, hemiSky: 0xd9384a, hemiGnd: 0x220f14, sunDir: [0.0, 0.36, -0.88] }
    };
    const m = MOODS[mood] || MOODS.afternoon;
    this.lightingMood = mood;
    this.cinemaPipeline?.setMood(mood);
    this.skyUniforms.uZenith.value.setHex(m.zenith);
    this.skyUniforms.uHorizon.value.setHex(m.horizon);
    this.skyUniforms.uSunCol.value.setHex(m.sun);
    this.skyUniforms.uSunDir.value.set(...m.sunDir).normalize();
    this.scene.background.setHex(m.fog);
    this.scene.fog.color.setHex(m.fog);
    this.sun.color.setHex(m.sun);
    this.sun.intensity = m.sunInt;
    this.hemi.color.setHex(m.hemiSky);
    this.hemi.groundColor.setHex(m.hemiGnd);
    this.cb.onToast?.(`🎬 電影光影切換：${m.zh}（4× MSAA Contact AO）`, 'info');
  }

  teleportTo(landmarkId) {
    const lm = LANDMARKS[landmarkId];
    if (!lm) return;
    this.ridingCage = null;
    this.onNiche = null;
    const y = getFloor15Height(lm.x, lm.z);
    // Warn if teleporting to low-lying fjord floor during high tide
    if (!lm.safe && this.waterY > y + 2.0) {
      this.cb.onToast?.(`⚠️ 目前水位高達 ${this.waterY.toFixed(1)}m，${lm.name} 已遭海水淹沒！已先切換為「最低潮」以便探索。`, 'warn');
      this.tideHours = 1.8;
      this._updateTideAndWeather(0);
    }
    this.playerPos.set(lm.x, y, lm.z);
    this.playerVel.set(0, 0, 0);
    this.camMode = 'third';
    this.orbit.enabled = false;
    this.cb.onCameraMode?.('third');
    this.audio.playUiPing(740);
    this.cb.onZoneBanner?.(lm.name, lm.note);
  }

  equipWeapon(weaponId) {
    if (!WEAPONS[weaponId]) return;
    if (weaponId === 'falchion' && !this.state.hasFalchion) return;
    this.state.weaponId = weaponId;
    persistState(this.state);
    this.audio.playUiPing(960);
    this.cb.onToast?.(`⚔ 已裝備：${WEAPONS[weaponId].name}（${WEAPONS[weaponId].dmgLabel}）`, 'info');
    this._emitHud();
  }

  useFillet() {
    const cnt = this.state.items['item-f015-smoked-fjord-fillet'] || 0;
    if (cnt <= 0) {
      this.cb.onToast?.('背包沒有《煙燻峽鹽魚排》了！可到東岸索爾特崖向托比亞斯購買。', 'warn');
      return;
    }
    this.state.items['item-f015-smoked-fjord-fillet'] = cnt - 1;
    this.state.hp = Math.min(this.state.hpMax, this.state.hp + 380);
    this.state.filletBuffMin = 45;
    persistState(this.state);
    this.audio.playUiPing(660);
    this.cb.onToast?.('🍖 享用《索爾特崖煙燻峽鹽厚切魚排》！回復 380 HP，獲得 45 分鐘「驅寒穩息」。', 'good');
    this._emitHud();
  }

  useOil() {
    const cnt = this.state.items['item-f015-salt-bath-oil'] || 0;
    if (cnt <= 0) {
      this.cb.onToast?.('背包沒有《鹽浴回火防鏽油》了！可找克勞斯或托比亞斯補給。', 'warn');
      return;
    }
    this.state.items['item-f015-salt-bath-oil'] = cnt - 1;
    const hrs = this.state.world_flags.flag_f015_salt_bath_tempering_unlocked ? 24 : 6;
    this.state.oilTimerMin = hrs * 60;
    this.state.durability = Math.min(100, this.state.durability + 15);
    persistState(this.state);
    this.audio.playUiPing(820);
    this.cb.onToast?.(`🧪 已塗抹《鹽浴回火防鏽油》！武器未來 ${hrs} 小時免疫鹽霧腐蝕損耗。`, 'good');
    this._emitHud();
  }

  /* ==========================================================================
   * REAL-TIME COMBAT (COMBOS, SWORD SKILLS, ARMOR BREAK, LOOT & POLYGON SHATTER)
   * ========================================================================== */
  performAttack(isSkill = false) {
    if (!this.started || this.paused || this.ridingCage) return;
    if (isSkill && this.skillCd > 0) return;
    if (!isSkill && this.attackCd > 0) return;

    const wep = WEAPONS[this.state.weaponId] || WEAPONS.hammer;
    this.attackCd = wep.cooldown;
    if (isSkill) this.skillCd = 4.2;
    this.attackAnim = isSkill ? 0.42 : 0.28;
    this.comboStep = (this.comboStep + 1) % 3;

    // Show sword slash arc VFX
    this.slashArc.material.color.setHex(wep.trailHex);
    this.slashArc.material.opacity = isSkill ? 0.92 : 0.62;
    this.slashArc.scale.setScalar(isSkill ? 1.38 : 1.0);
    this.audio.playSlash(isSkill);

    if (isSkill) {
      this.cb.onToast?.(`⚡ 劍技發動：${wep.skillName}！`, 'skill');
    }

    // Soft Melee Target Assist: gently face nearest living monster within strike reach
    let assistTarget = null;
    let assistDist = wep.range + (isSkill ? 2.4 : 1.5);
    for (const m of this.monsters) {
      if (!m.alive || !m.mesh.visible) continue;
      if (Math.abs(m.pos.y - this.playerPos.y) > 4.2) continue;
      const d = Math.hypot(m.pos.x - this.playerPos.x, m.pos.z - this.playerPos.z);
      if (d < assistDist) {
        assistDist = d;
        assistTarget = m;
      }
    }
    if (assistTarget) {
      this.playerYaw = Math.atan2(assistTarget.pos.x - this.playerPos.x, assistTarget.pos.z - this.playerPos.z);
    }

    // Check hits against all living monsters in range (zero per-attack Vector3 allocations)
    const fwd = this._tmpFwd.set(Math.sin(this.playerYaw), 0, Math.cos(this.playerYaw));
    let hitAny = false;
    for (const m of this.monsters) {
      if (!m.alive || !m.mesh.visible) continue;
      const toM = this._tmpToM.subVectors(m.pos, this.playerPos);
      const dist = Math.hypot(toM.x, toM.z);
      if (dist > wep.range + (isSkill ? 1.6 : 0.7)) continue;
      const dot = dist > 0.1 ? (toM.x * fwd.x + toM.z * fwd.z) / dist : 1;
      if (dot < -0.15) continue;

      hitAny = true;
      let dmg = isSkill ? wep.skillDmg : wep.baseDmg;
      let note = '';

      // Physical Damage-Type vs Armor Shell Mechanics (canon!)
      if (m.def.armored) {
        dmg = Math.round(dmg * wep.shellBonus);
        if (wep.dmgType === 'blunt') note = '破殼!';
        else if (wep.dmgType === 'slash' && !wep.antiRust) note = '硬甲減傷';
      }
      // Sluice Armored Guard frontal dual-claw shield block!
      if (m.def.shieldFront && !m.flushed && !isSkill) {
        const mobFwd = this._tmpMobFwd.set(Math.sin(m.mesh.rotation.y), 0, Math.cos(m.mesh.rotation.y));
        const invD = dist > 0.001 ? 1 / dist : 0;
        const facingPlayer = mobFwd.x * (-toM.x * invD) + mobFwd.z * (-toM.z * invD);
        if (facingPlayer > 0.35) {
          dmg = Math.round(dmg * 0.35);
          note = '正面雙螯格擋! 請繞側或用劍技';
        }
      }
      // Low weapon durability penalty
      if (this.state.durability < 25) dmg = Math.round(dmg * 0.72);

      m.hp -= dmg;
      m.hitFlash = 0.22;
      this.audio.playHit(m.def.armored && wep.dmgType !== 'blunt');
      this._spawnFloatingText(m.pos.x, m.pos.y + 2.2, m.pos.z, `${dmg} ${note}`.trim(), isSkill ? '#fde047' : '#ff8a80');

      // Weapon salt-corrosion durability wear (1.20x in salty/wet zones without oil!)
      const salty = !this.currentSurface.safe;
      const protectedOil = this.state.oilTimerMin > 0 || wep.antiRust;
      const wear = salty && !protectedOil ? 1.45 : 0.45;
      this.state.durability = Math.max(5, +(this.state.durability - wear).toFixed(1));

      if (m.hp <= 0) {
        this._killMonster(m);
      }
    }
    if (hitAny) this._emitHud();
  }

  _killMonster(m) {
    m.alive = false;
    m.mesh.visible = false;
    m.respawnTimer = 42;
    this.audio.playShatter();
    this._spawnShatterBurst(m.pos);

    this.state.col += m.def.colReward;
    this.state.exp += m.def.expReward;
    if (this.state.exp >= this.state.expNext) {
      this.state.lv += 1;
      this.state.exp -= this.state.expNext;
      this.state.expNext = Math.round(this.state.expNext * 1.28);
      this.state.hpMax += 45;
      this.state.hp = this.state.hpMax;
      this.cb.onToast?.(`✨ LEVEL UP！達到 Lv.${this.state.lv}（HP 全滿）`, 'good');
    }

    const matKey = m.def.dropMat;
    if (matKey) {
      this.state.materials[matKey] = (this.state.materials[matKey] || 0) + 1;
    }
    const matName = MATERIALS[matKey]?.name || '素材';
    this.cb.onToast?.(`💎 擊破 ${m.def.name} Lv.${m.def.lv}！獲得 ${m.def.colReward} Col ＆ ${matName} ×1`, 'good');

    // Quest Progress Hooks!
    // 1. Salt Convoy Branch A (Canyon Convoy Escort kills)
    if (this.state.quests.salt_convoy.status === 'active' && this.state.quests.salt_convoy.choice === 'A' &&
        (m.def.id === 'brine_hermit' || m.def.id === 'hollow_lobster')) {
      this.state.quests.salt_convoy.canyonKills = (this.state.quests.salt_convoy.canyonKills || 0) + 1;
      if (this.state.quests.salt_convoy.canyonKills >= 3) {
        this.cb.onToast?.('📜 《鹽道渡口的第一班籠》底谷清道完成！請回報東岸托比亞斯。', 'good');
      }
    }
    // 2. Lotti's Quest Central Niche Branch A (Clear Hermit Crabs by Force!)
    if (m.nicheCentral && this.state.quests.tide_niche_keeper.status === 'active' && !this.state.quests.tide_niche_keeper.centralResolved) {
      const remaining = this.monsters.filter(x => x.nicheCentral && x.alive).length;
      if (remaining === 0) {
        this.state.quests.tide_niche_keeper.centralResolved = 'force';
        this.state.world_flags.flag_f015_central_niche_cleared_by_force = true;
        this.state.materials.salt_shell_shard = (this.state.materials.salt_shell_shard || 0) + 3;
        this.cb.onToast?.('🪜 已以劍技清除中央避潮石龕蟹群（分支 A）！獲得結晶鹽甲片 ×3，請向洛緹回報。', 'good');
      }
    }
    // 3. Quench-Vault Guardian Killed (Branch A — cracked lower stele!)
    if (m.vaultGuard && this.state.quests.quench_seal.status === 'active' && !this.state.quests.quench_seal.rubbed) {
      this.state.quests.quench_seal.choice = 'A';
      this.state.materials.weathered_steel_ore = (this.state.materials.weathered_steel_ore || 0) + 3;
      this.cb.onToast?.('🔨 激戰擊破巨螯蝦獲得精鋼碎塊 ×3！但石碑下方三分之一刻字已震裂，現在可上前拓印殘文。', 'warn');
    }

    persistState(this.state);
    this._emitHud();
  }

  /* ==========================================================================
   * INTERACTION DISPATCHER (E KEY)
   * ========================================================================== */
  triggerInteract() {
    if (!this.activeInteractable || this.paused) return;
    const it = this.activeInteractable;
    this.audio.playUiPing(840);

    if (it.type === 'npc') {
      this.cb.onOpenNpc?.(it.npcId);
      return;
    }
    if (it.type === 'inn') {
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
        this.cb.onToast?.(`🚩 瑪爾塔拉下停駛紅旗！目前陣風 ${weather.wind.toFixed(1)} m/s 超過 ${maxWind} m/s 安全紅線（完成瑪爾塔主索重絞可放寬至 16 m/s）！`, 'warn');
        return;
      }
      const fare = this.state.freeCablePass ? 0 : 15;
      if (this.state.col < fare) {
        this.cb.onToast?.('柯爾不足（單程票價 15 Col）！', 'warn');
        return;
      }
      this.state.col -= fare;
      const goingEast = it.side === 'west';
      const speed = this.state.world_flags.flag_f015_cableway_reinforced ? 0.165 : 0.125;
      this.ridingCage = {
        fromX: goingEast ? -54 : 54,
        toX: goingEast ? 54 : -54,
        fromY: goingEast ? 32.5 : 28.5,
        toY: goingEast ? 28.5 : 32.5,
        t: 0,
        speed
      };
      this.audio.playCableWinch(this.state.world_flags.flag_f015_cableway_reinforced);
      this.cb.onToast?.(`🚠 搭乘高空懸索吊籠橫渡 650 公尺潮汐鹽峽${fare === 0 ? '（瑪爾塔終身免票！）' : '（支付 15 Col）'}`, 'info');
      persistState(this.state);
      this._emitHud();
      return;
    }
    if (it.type === 'pipe') {
      const q = this.state.quests.bell_listener;
      if (q.status === 'available') {
        q.status = 'active';
      }
      if (q.pipes[it.idx]) {
        this.cb.onToast?.('這根青銅共鳴水位管已打入完成！', 'info');
        return;
      }
      q.pipes[it.idx] = true;
      this.animRefs.resonancePipes[it.idx].visible = true;
      this.audio.playTuningFork(it.idx === 2 ? 132 : 68, true);
      const doneCount = q.pipes.filter(Boolean).length;
      if (doneCount < 3) {
        this.cb.onToast?.(`🔔 已打入青銅共鳴水位管（${doneCount}/3）！管內傳來清晰 ${this.pillarHz.toFixed(0)} Hz 共鳴。`, 'good');
      } else {
        this.cb.onToast?.('🔔 三根青銅共鳴水位管全數釘妥！測得迷宮北口精確提前 9 分 15 秒湧潮——請回報鐘樓下的海因茨！', 'good');
      }
      persistState(this.state);
      this._emitHud();
      return;
    }
    if (it.type === 'ore') {
      if (it.cooldown > 0) {
        this.cb.onToast?.('這處風蝕精鋼礦脈剛採完，請稍候再來。', 'info');
        return;
      }
      it.cooldown = 30;
      it.mesh.scale.setScalar(0.45);
      this.state.materials.weathered_steel_ore = (this.state.materials.weathered_steel_ore || 0) + 1;
      this.audio.playHit(true);
      this.cb.onToast?.('⛏️ 採得 Act II 核心礦材「風蝕精鋼碎塊 ×1」！', 'good');
      persistState(this.state);
      this._emitHud();
      return;
    }
    if (it.type === 'ladder_up') {
      const n = it.niche;
      this.onNiche = { id: n.id, x: n.topX, y: 20.6, z: n.z };
      this.playerPos.set(n.topX, 20.6, n.z);
      this.playerVel.set(0, 0, 0);
      this.audio.playFootstep('wood');
      this.cb.onToast?.(`🪜 已登上 ${n.name}！此處高於滿潮 +18m，完全安全。`, 'good');

      // Lotti's Quest (@bruceko) Niche Inspection Hooks!
      const lq = this.state.quests.tide_niche_keeper;
      if (n.id === 'south' && lq.status === 'active' && !lq.southInspected) {
        lq.southInspected = true;
        this.cb.onToast?.('📜 在南龕空補給箱蓋內側發現粉筆字：「借繩固定傷者，北龕見，必還」與斷裂黃銅牌扣！', 'skill');
      }
      if (n.id === 'north' && lq.status === 'active' && lq.southInspected && !lq.northRopeFound) {
        lq.northRopeFound = true;
        this.cb.onToast?.('🪢 在北龕發現傷者留下的臨時擔架與半捆可用繩索！材料現在夠修「兩座半」了！', 'good');
      }
      if (n.id === 'east4' && this.state.quests.bell_listener.status === 'active' && !this.state.quests.bell_listener.ladderRepaired) {
        this.state.quests.bell_listener.ladderRepaired = true;
        this.state.world_flags.flag_f015_canyon_ladders_repaired = true;
        this.cb.onToast?.('🔧 順手以備用鐵釘修好了東 4 號避潮石龕鏽斷的三階鐵梯（海因茨分支 B 達成）！', 'good');
      }
      if (n.id === 'central' && lq.status === 'active' && !lq.centralResolved && (this.state.materials.salted_crab_bait || 0) > 0) {
        this.state.materials.salted_crab_bait -= 1;
        lq.centralResolved = 'relocated';
        this.state.world_flags.flag_f015_central_niche_nest_relocated = true;
        this.monsters.filter(m => m.nicheCentral).forEach(m => { m.alive = false; m.mesh.visible = false; m.respawnTimer = 9999; });
        this.cb.onToast?.('🐟 投放《鹽漬魚餌筐》和平誘遷中央龕寄居蟹群（分支 B）！中央龕永久解除佔窩，請向洛緹回報！', 'good');
      }
      persistState(this.state);
      return;
    }
    if (it.type === 'ladder_dn') {
      const n = it.niche;
      const baseY = getFloor15Height(n.x, n.z);
      if (this.waterY > baseY + 1.8) {
        this.cb.onToast?.(`🌊 下方底谷目前水位 ${this.waterY.toFixed(1)}m 過深！請等待退潮或透過右上方傳送回布萊恩港。`, 'warn');
        return;
      }
      this.onNiche = null;
      this.playerPos.set(n.x, baseY, n.z);
      this.cb.onToast?.('🪜 已沿鐵梯返回白殼鹽灘底谷。', 'info');
      return;
    }
    if (it.type === 'vault_decoy') {
      if (this.waterY > 1.2) {
        this.cb.onToast?.('🌊 目前水位超過 1.2m，沉鐵淬火室洞口被海水淹沒！', 'warn');
        return;
      }
      const guard = this.monsters.find(m => m.vaultGuard && m.alive);
      if (guard) {
        guard.distractedPos = new THREE.Vector3(-33, 0.25, 58);
        this.state.quests.quench_seal.stealthLured = true;
        this.audio.playFootstep('salt_crust');
        this.cb.onToast?.('🤫 遠遠敲碎入口乾鹽殼發出「喀滋」假腳步聲！洞內巨螯蝦被聲響引向洞口淺水區，趁現在潛入拓印石碑！', 'skill');
      } else {
        this.cb.onToast?.('洞內巨螯蝦已被解決或引開，直接前往石碑拓印吧。', 'info');
      }
      return;
    }
    if (it.type === 'vault_stele') {
      if (this.waterY > 1.2) {
        this.cb.onToast?.('🌊 需在最低潮（水位 < 1.2m）才能乾燥拓印石碑銘文！', 'warn');
        return;
      }
      const q = this.state.quests.quench_seal;
      if (q.status === 'available') q.status = 'active';
      if (q.rubbed) {
        this.cb.onToast?.('已完成石碑銘文拓印！請帶回鹽崖鍛造街交給防鏽鐵匠克勞斯。', 'info');
        return;
      }
      q.rubbed = true;
      const guardAlive = this.monsters.some(m => m.vaultGuard && m.alive);
      if (guardAlive) {
        q.choice = 'B';
        this.state.world_flags.flag_f015_f033_forgemaster_clue_intact = true;
        this.cb.onToast?.('📜 零破壞完美拓印石碑（分支 B）！「風已切、鹽已馴；下一爐在三十三層沉岩深處…」請帶回給克勞斯！', 'good');
      } else {
        q.choice = 'A';
        this.cb.onToast?.('📜 已拓印石碑上半部「鹽浴回火溫度配比」（分支 A）！請帶回鹽崖鍛造街交給克勞斯。', 'good');
      }
      this.audio.playQuestComplete();
      persistState(this.state);
      this._emitHud();
      return;
    }
    if (it.type === 'winch') {
      const mq = this.state.quests.before_the_bell;
      if (mq.winches[it.idx]) {
        this.cb.onToast?.('這座青銅配重絞盤已鎖定就位。', 'info');
        return;
      }
      mq.winches[it.idx] = true;
      this.audio.playCableWinch(true);
      const count = mq.winches.filter(Boolean).length;
      if (count >= 3) {
        this.state.world_flags.flag_f015_sluice_gate_balanced = true;
        this.audio.playQuestComplete();
        this.cb.onToast?.('⚙️ 三座青銅配重絞盤全數平衡！頂層「斷潮重螯・克萊斯」Boss 廳青銅巨門正式開啟！', 'good');
      } else {
        this.cb.onToast?.(`⚙️ 已鎖定青銅配重絞盤（${count}/3），配重水壓抬升中！`, 'good');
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
      this.audio.playShatter();
      this.cb.onToast?.('🌊 主線分支 B：拉動西側副洩水閥！高壓水流將左翼重裝蟹衛沖離絞盤並震開雙螯防禦！', 'skill');
      persistState(this.state);
      return;
    }
    if (it.type === 'boss_portal') {
      // Save full Floor 015 progress & gear so boss.html loads it seamlessly!
      persistState(this.state);
      this.cb.onEnterBoss?.();
    }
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
        this.cb.onToast?.('🔔【連響急鐘 — 5 分鐘！】怒潮白浪牆即將封谷！請立刻爬上 +20m 避潮石龕！', 'warn');
      } else if (minToSurge <= 20.5 && minToSurge > 5.5 && this.lastBellFired !== 20 && this.lastBellFired !== 5) {
        this.lastBellFired = 20;
        this.audio.playBronzeBell(2);
        this.cb.onToast?.('🔔【雙響促鐘 — 20 分鐘】沉潮海閘塔北口（提早 9m15s）已開始進水！', 'warn');
      } else if (minToSurge <= 45.5 && minToSurge > 20.5 && this.lastBellFired === -1) {
        this.lastBellFired = 45;
        this.audio.playBronzeBell(1);
        this.cb.onToast?.('🔔【單響慢鐘 — 45 分鐘】布萊恩港雙擺青銅鐘報時，請規劃返程退路。', 'info');
      }
    } else if (h > 5.5) {
      this.lastBellFired = -1;
    }

    // Update 3D Water Mesh, Tidal Bore Wall, Bell Pendulum & Beacon
    this.waterMesh.position.y = this.waterY;
    this.waterUniforms.uTime.value = this.elapsed;
    this.waterUniforms.uSurge.value = surgeFactor;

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

    // Weather visuals (fog & rain & cable flags)
    const w = WEATHERS[this.weatherIdx];
    const inFen = this.currentSurface.zone === 'fen';
    const coatFogRelief = this.state.hasCoat ? 0.62 : 1.0;
    const baseFog = inFen ? 0.011 * coatFogRelief : 0.0022;
    this.scene.fog.density = THREE.MathUtils.lerp(this.scene.fog.density, baseFog * w.fogMult, dt * 1.8);
    this.rainLines.visible = w.rain;
    if (w.rain) {
      const posArr = this.rainLines.geometry.attributes.position.array;
      for (let i = 0; i < this._rainPts.length; i++) {
        const pt = this._rainPts[i];
        pt.y -= dt * 36;
        if (pt.y < -4) pt.y = 36;
        const bx = this.playerPos.x + pt.x;
        const by = this.playerPos.y + pt.y - 6;
        const bz = this.playerPos.z + pt.z;
        posArr[i * 6] = bx; posArr[i * 6 + 1] = by; posArr[i * 6 + 2] = bz;
        posArr[i * 6 + 3] = bx + 0.55; posArr[i * 6 + 4] = by - 2.2; posArr[i * 6 + 5] = bz;
      }
      this.rainLines.geometry.attributes.position.needsUpdate = true;
    }

    // Animate Cableway Waterwheels, Status Flags & Wooden-Iron Cages
    const maxWind = this.state.world_flags.flag_f015_cableway_reinforced ? 16.0 : 14.0;
    const halted = w.wind > maxWind;
    this.animRefs.cableFlags.forEach(f => {
      f.mat.color.setHex(halted ? 0xef4444 : (this.state.world_flags.flag_f015_cableway_reinforced ? 0xf59e0b : 0x22c55e));
      f.mesh.rotation.y = Math.sin(this.elapsed * (4 + w.wind * 0.4)) * 0.28;
    });
    const cageSpd = halted ? 0 : (this.state.world_flags.flag_f015_cableway_reinforced ? 0.085 : 0.062);
    this.animRefs.waterwheels.forEach(wh => { wh.rotation.z += dt * (halted ? 0 : 1.1); });
    this.animRefs.cages.forEach(c => {
      c.userData.phase = (c.userData.phase + dt * cageSpd) % 1;
      const ping = c.userData.phase < 0.5 ? c.userData.phase * 2 : (1 - c.userData.phase) * 2;
      const t = c.userData.dir > 0 ? ping : 1 - ping;
      const cx = -55 + t * 110;
      const cy = (32 + 8.6) * (1 - t) + (28 + 8.6) * t - Math.sin(t * Math.PI) * 3.4;
      c.position.set(cx, cy, c.userData.zOffset);
      c.rotation.z = Math.sin(this.elapsed * 2.1 + c.userData.zOffset) * (0.04 + w.wind * 0.004);
    });
    if (this.animRefs.sealMesh) this.animRefs.sealMesh.rotation.z += dt * 0.22;
    if (this.animRefs.bossPortalRing) this.animRefs.bossPortalRing.rotation.z -= dt * 0.85;
    this.animRefs.winchHandles.forEach((wh, idx) => {
      if (this.state.quests.before_the_bell.winches[idx]) wh.rotation.z += dt * 1.4;
    });
  }

  _updatePlayer(dt) {
    this.attackCd = Math.max(0, this.attackCd - dt);
    this.skillCd = Math.max(0, this.skillCd - dt);
    this.dodgeTimer = Math.max(0, this.dodgeTimer - dt);
    if (this.attackAnim > 0) {
      this.attackAnim = Math.max(0, this.attackAnim - dt);
      this.slashArc.material.opacity = Math.max(0, this.attackAnim * 2.1);
      this.slashArc.rotation.z = (0.35 - this.attackAnim) * 9.0;
    }

    // Riding Animated Cableway Cage Across Fjord!
    if (this.ridingCage) {
      this.ridingCage.t += dt * this.ridingCage.speed;
      const t = Math.min(1, this.ridingCage.t);
      const cx = THREE.MathUtils.lerp(this.ridingCage.fromX, this.ridingCage.toX, t);
      const cy = THREE.MathUtils.lerp(this.ridingCage.fromY, this.ridingCage.toY, t) - Math.sin(t * Math.PI) * 3.4 + 4.4;
      this.playerPos.set(cx, cy, 0);
      this.playerGroup.position.copy(this.playerPos);
      this.playerYaw = this.ridingCage.toX > this.ridingCage.fromX ? Math.PI * 0.5 : -Math.PI * 0.5;
      this.playerGroup.rotation.y = this.playerYaw;
      if (t >= 1) {
        const destX = this.ridingCage.toX > 0 ? 58 : -58;
        this.ridingCage = null;
        this.playerPos.set(destX, getFloor15Height(destX, 0), 0);
        this.cb.onToast?.(`🚠 已抵達${destX > 0 ? '東岸採鹽村・索爾特崖' : '西岸主城・布萊恩港'}渡口！`, 'good');
      }
      return;
    }

    if (this.camMode !== 'third' || this.paused) return;

    // Input vector relative to camera yaw (keyboard WASD + mobile virtual joystick)
    let ix = this.touchMove.x, iz = this.touchMove.z;
    if (this.keys['KeyW'] || this.keys['ArrowUp']) iz += 1;
    if (this.keys['KeyS'] || this.keys['ArrowDown']) iz -= 1;
    if (this.keys['KeyA'] || this.keys['ArrowLeft']) ix -= 1;
    if (this.keys['KeyD'] || this.keys['ArrowRight']) ix += 1;

    const surf = getFloor15Surface(this.playerPos.x, this.playerPos.z, this.playerPos.y, this.waterY);
    // Check slime puddles from Reef-Mist Monitor (friction 0.22!)
    let effFriction = surf.friction;
    for (const sl of this.slimePatches) {
      if (Math.hypot(this.playerPos.x - sl.x, this.playerPos.z - sl.z) < 3.6) {
        effFriction = 0.22;
        surf.surfaceZh = '礁霧蜥黏液地（friction 0.22！）';
      }
    }
    // Hemp-Cleat Boots clamp minimum traction to 0.56!
    if (this.state.hasBoots && effFriction < 0.56) {
      effFriction = 0.56;
    }
    this.currentSurface = { ...surf, effFriction };

    // Zone Banner on Zone Change
    if (surf.zone !== this.lastZoneId) {
      this.lastZoneId = surf.zone;
      this.cb.onZoneBanner?.(surf.zoneZh, `地表：${surf.surfaceZh} · 摩擦係數 ${effFriction.toFixed(2)}`);
    }

    // Water depth drag (-25% unarmored/plate vs -6% Brine-Mist Coat!)
    const waterDepth = Math.max(0, this.waterY - this.playerPos.y);
    let speedMult = 1.0;
    if (waterDepth > 0.35) {
      speedMult = this.state.hasCoat ? 0.94 : 0.75;
    }
    const baseSpeed = (this.keys['ShiftLeft'] || this.keys['ShiftRight'] ? 12.6 : 8.2) * speedMult;

    // Smooth camera-basis movement with authentic surface traction damping
    const fwdX = -Math.sin(this.camYaw), fwdZ = -Math.cos(this.camYaw);
    const rightX = Math.cos(this.camYaw), rightZ = -Math.sin(this.camYaw);
    let moveX = fwdX * iz + rightX * ix;
    let moveZ = fwdZ * iz + rightZ * ix;
    const mag = Math.hypot(moveX, moveZ);
    if (mag > 0.01) {
      moveX /= mag; moveZ /= mag;
      const targetYaw = Math.atan2(moveX, moveZ);
      let diff = targetYaw - this.playerYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.playerYaw += diff * Math.min(1, dt * 12);
    }

    const accel = 4.0 + effFriction * 16.0; // Low friction (0.24) = tangible slide momentum!
    this.playerVel.x = THREE.MathUtils.lerp(this.playerVel.x, moveX * baseSpeed, Math.min(1, dt * accel));
    this.playerVel.z = THREE.MathUtils.lerp(this.playerVel.z, moveZ * baseSpeed, Math.min(1, dt * accel));

    // Apply horizontal motion with circular floor boundary & steep cliff guard
    let nx = this.playerPos.x + this.playerVel.x * dt;
    let nz = this.playerPos.z + this.playerVel.z * dt;
    const rad = Math.hypot(nx, nz);
    if (rad > 192) {
      nx *= 192 / rad;
      nz *= 192 / rad;
    }

    if (this.onNiche) {
      // Constrain player safely on the +20m Shelter Niche ledge
      nx = THREE.MathUtils.clamp(nx, this.onNiche.x - 3.2, this.onNiche.x + 3.2);
      nz = THREE.MathUtils.clamp(nz, this.onNiche.z - 3.8, this.onNiche.z + 3.8);
      this.playerPos.set(nx, this.onNiche.y, nz);
      this.onGround = true;
    } else {
      const curY = getFloor15Height(this.playerPos.x, this.playerPos.z);
      const nextY = getFloor15Height(nx, nz);
      // Smooth axis-separated cliff wall sliding (prevents sticky stop/rebound along steep canyon rims!)
      if (nextY - curY > 2.35 && this.onGround) {
        const yOnlyX = getFloor15Height(nx, this.playerPos.z);
        const yOnlyZ = getFloor15Height(this.playerPos.x, nz);
        const canX = (yOnlyX - curY) <= 2.35;
        const canZ = (yOnlyZ - curY) <= 2.35;
        if (canX && !canZ) {
          nz = this.playerPos.z;
          this.playerVel.z = 0;
        } else if (canZ && !canX) {
          nx = this.playerPos.x;
          this.playerVel.x = 0;
        } else {
          nx = this.playerPos.x;
          nz = this.playerPos.z;
          this.playerVel.x *= 0.25;
          this.playerVel.z *= 0.25;
        }
      }
      const gndY = getFloor15Height(nx, nz);
      this.playerVel.y -= 20.0 * dt;
      let ny = this.playerPos.y + this.playerVel.y * dt;
      if (ny <= gndY) {
        ny = gndY;
        this.playerVel.y = 0;
        this.onGround = true;
      }
      this.playerPos.set(nx, ny, nz);
    }

    // Deep High-Tide Flood Safety Rescue (canon: never unfairly softlock, emergency hoist to +20m Niche!)
    if (!this.onNiche && this.waterY > this.playerPos.y + 2.2) {
      this.state.hp = Math.max(120, this.state.hp - 95);
      this.onNiche = { id: 'central', x: -45, y: 20.6, z: 6 };
      this.playerPos.set(-45, 20.6, 6);
      this.playerVel.set(0, 0, 0);
      this.audio.playBronzeBell(2);
      this.cb.onToast?.('🌊 怒潮淹頂！你緊急抓起繩索攀上「中央避潮石龕（+20m）」避險（-95 HP）！', 'warn');
    }

    // Safe area passive HP recovery
    if (surf.safe && this.state.hp < this.state.hpMax) {
      this.state.hp = Math.min(this.state.hpMax, this.state.hp + dt * 48);
    }

    // Footstep sound & Avatar animation
    const horizSpd = Math.hypot(this.playerVel.x, this.playerVel.z);
    if (this.onGround && horizSpd > 1.4) {
      this.stepTimer -= dt * (horizSpd / 6.5);
      if (this.stepTimer <= 0) {
        this.stepTimer = 0.44;
        this.audio.playFootstep(waterDepth > 0.25 ? 'water' : surf.surface);
      }
    }
    this.playerGroup.position.copy(this.playerPos);
    this.playerGroup.rotation.y = this.playerYaw;
    this.walkPhase = (this.walkPhase || 0) + dt * horizSpd * 1.45;
    if (this.playerRig?.updatePose) {
      this.playerRig.updatePose({
        speed: Math.min(1, horizSpd / 10),
        walkPhase: this.walkPhase,
        time: this.elapsed,
        combatReady: !surf.safe || this.attackAnim > 0,
        attackType: this.attackAnim > 0 ? (this.skillCd > 3.6 ? 'skill' : 'attack') : 'none',
        attackProg: this.attackAnim > 0 ? (1 - this.attackAnim / 0.35) : 0,
        wading: Math.min(1, waterDepth / 1.2)
      });
    }
  }

  _updateMonstersAndWorld(dt) {
    // Update Ore cooldowns
    for (const it of this.interactables) {
      if (it.type === 'ore' && it.cooldown > 0) {
        it.cooldown = Math.max(0, it.cooldown - dt);
        if (it.cooldown === 0) it.mesh.scale.setScalar(1.0);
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

    // Update all 5 canonical monster species AI & animation
    for (const m of this.monsters) {
      if (!m.alive) {
        m.respawnTimer -= dt;
        if (m.respawnTimer <= 0 && m.respawnTimer > -500) {
          m.alive = true;
          m.hp = m.def.hpMax;
          m.pos.copy(m.home);
          m.flushed = false;
          m.distractedPos = null;
          m.mesh.visible = true;
        }
        continue;
      }

      // Submerge low-elevation monsters gracefully during High Tide!
      const underHighTide = !m.def.flying && this.waterY > m.home.y + 3.5;
      m.mesh.visible = !underHighTide;
      if (underHighTide) continue;

      const distToP = Math.hypot(this.playerPos.x - m.pos.x, this.playerPos.z - m.pos.z);
      const yDiff = Math.abs(this.playerPos.y - m.pos.y);

      if (m.distractedPos) {
        // Stealth decoy lured! Walk to decoy salt crust instead of attacking player
        const dx = m.distractedPos.x - m.pos.x, dz = m.distractedPos.z - m.pos.z;
        const d = Math.hypot(dx, dz);
        if (d > 1.2) {
          m.pos.x += (dx / d) * m.def.speed * dt;
          m.pos.z += (dz / d) * m.def.speed * dt;
          m.mesh.rotation.y = Math.atan2(dx, dz);
        }
      } else if (!this.currentSurface.safe && !this.onNiche && !this.ridingCage && distToP < m.def.aggroRange && yDiff < 5.0) {
        // Chase & Attack Player
        const dx = this.playerPos.x - m.pos.x, dz = this.playerPos.z - m.pos.z;
        m.mesh.rotation.y = Math.atan2(dx, dz);
        if (distToP > m.def.attackRange) {
          m.pos.x += (dx / distToP) * m.def.speed * dt;
          m.pos.z += (dz / distToP) * m.def.speed * dt;
        } else {
          m.atkTimer -= dt;
          if (m.atkTimer <= 0) {
            m.atkTimer = 2.0;
            if (this.dodgeTimer <= 0) {
              const dmg = Math.max(18, Math.round(m.def.atk * (this.state.hasCoat ? 0.84 : 1.0)));
              this.state.hp = Math.max(0, this.state.hp - dmg);
              this.audio.playHit(false);
              this._spawnFloatingText(this.playerPos.x, this.playerPos.y + 2.2, this.playerPos.z, `-${dmg}`, '#ff5268');
              if (m.def.waterJet && (!this._lastJetToast || this.elapsed - this._lastJetToast > 5.0)) {
                this._lastJetToast = this.elapsed;
                this.cb.onToast?.('💦 潮穴巨螯蝦噴出高壓物理水柱！側閃避開直線彈道！', 'warn');
              }
              if (this.state.hp <= 0) {
                // Non-softlock recovery to Brinehold Teleport Gate
                this.state.hp = this.state.hpMax;
                this.teleportTo('plaza');
                this.cb.onToast?.('💎 HP 歸零前觸發緊急轉移結晶！已送回布萊恩港轉移門廣場。', 'warn');
              }
              this._emitHud();
            }
          }
        }
        // Reef-Mist Monitor drops slippery brine slime puddle (friction 0.22!)
        if (m.def.leavesSlime) {
          m.slimeTimer -= dt;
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
        // Gentle idle patrol around home coordinate
        const ang = this.elapsed * 0.55 + m.home.x;
        const tx = m.home.x + Math.cos(ang) * 3.5;
        const tz = m.home.z + Math.sin(ang) * 3.5;
        const dx = tx - m.pos.x, dz = tz - m.pos.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.3) {
          m.pos.x += (dx / d) * 1.4 * dt;
          m.pos.z += (dz / d) * 1.4 * dt;
          m.mesh.rotation.y = Math.atan2(dx, dz);
        }
      }

      m.pos.y = getFloor15Height(m.pos.x, m.pos.z);
      m.mesh.position.copy(m.pos);

      // Animate limbs/wings & HP bar billboard
      if (m.mesh.userData.limbs) {
        m.mesh.userData.limbs.forEach((l, i) => {
          if (m.def.flying) l.rotation.z = (i === 0 ? 1 : -1) * Math.sin(this.elapsed * 9) * 0.55;
          else l.rotation.x = Math.sin(this.elapsed * 6 + i) * 0.22;
        });
      }
      if (m.mesh.userData.hpWrap) {
        m.mesh.userData.hpWrap.lookAt(this.camera.position);
        const ratio = Math.max(0.001, m.hp / m.def.hpMax);
        m.mesh.userData.hpFill.scale.x = ratio;
        m.mesh.userData.hpFill.position.x = -(1 - ratio) * 1.01;
      }
    }

    // Update NPC Quest Markers (! if quest available or ready)
    this.npcs.forEach(n => {
      const hasAction = n.def.questIds.some(qid => this.state.quests[qid]?.status !== 'completed');
      if (n.mesh.userData.questMarker) {
        n.mesh.userData.questMarker.visible = hasAction;
        n.mesh.userData.questMarker.position.y = 3.65 + Math.sin(this.elapsed * 3.2) * 0.16;
      }
    });

    // Find Closest Interactable
    let best = null, bestD = Infinity;
    for (const it of this.interactables) {
      const d = Math.hypot(this.playerPos.x - it.x, this.playerPos.z - it.z);
      const dy = Math.abs(this.playerPos.y - it.y);
      if (d < it.radius && dy < 4.5 && d < bestD) {
        best = it;
        bestD = d;
      }
    }
    this.activeInteractable = this.camMode === 'third' ? best : null;
    const promptTxt = this.camMode === 'third' && best ? best.label : '';
    if (promptTxt !== this._lastPromptLabel) {
      this._lastPromptLabel = promptTxt;
      this.cb.onInteractPrompt?.(promptTxt);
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
      // Dramatic arrival panorama overlooking Brinehold Harbor, Bell Tower, Triple Cableway & Salt Fjord!
      const sway = Math.sin(this.elapsed * 0.22) * 14;
      this.camera.position.set(-124 + sway * 0.3, 56, 54 + sway * 0.4);
      this.camera.lookAt(-12, 22, -4);
      return;
    }
    if (this.camMode === 'orbit') {
      this.orbit.update();
      return;
    }
    this._tmpTarget.set(this.playerPos.x, this.playerPos.y + 2.0, this.playerPos.z);
    const cx = this._tmpTarget.x + Math.sin(this.camYaw) * Math.cos(this.camPitch) * this.camDist;
    const cy = this._tmpTarget.y + Math.sin(this.camPitch) * this.camDist + 1.1;
    const cz = this._tmpTarget.z + Math.cos(this.camYaw) * Math.cos(this.camPitch) * this.camDist;
    this._tmpCamDesired.set(cx, Math.max(cy, getFloor15Height(cx, cz) + 1.3), cz);
    // Frame-rate-independent smoothing (consistent feel on 60Hz, 120Hz & 144Hz monitors!)
    const alpha = 1 - Math.exp(-10.5 * dt);
    this.camera.position.lerp(this._tmpCamDesired, alpha);
    this.camera.lookAt(this._tmpTarget);
  }

  _emitHud() {
    const w = WEATHERS[this.weatherIdx];
    const minToSurge = this.tideHours < 4.0 ? Math.max(0, Math.round((4.0 - this.tideHours) * 60)) : 0;
    const labMinToSurge = Math.max(0, Math.round(minToSurge - 9.25));
    this.cb.onHudUpdate?.({
      state: this.state,
      pos: this.playerPos,
      yaw: this.playerYaw,
      surface: this.currentSurface,
      waterY: this.waterY,
      tideHours: this.tideHours,
      tidePhase: this.tidePhase,
      minToSurge,
      labMinToSurge,
      pillarHz: this.pillarHz,
      weather: w,
      monsters: this.monsters,
      npcs: this.npcs,
      fps: this.currentFps,
      qualityMode: this.qualityMode
    });
  }

  _animate() {
    requestAnimationFrame(() => this._animate());
    if (document.hidden) {
      this.clock.getDelta(); // drain delta so tab-switch never causes a huge physics jump
      return;
    }
    const rawDt = this.clock.getDelta();
    const dt = Math.min(0.05, rawDt);
    this.elapsed += dt;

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
              this.cb.onToast?.('⚡ 偵測到幀率偏低，已自動切換至「平衡 60fps」模式提升順暢度（可於右上角 🌊 隨時切回電影 4×AO）。', 'info');
            }
          } else {
            this._lowFpsStreak = 0;
          }
        }
      }
    }

    this._updateTideAndWeather(dt);
    this._updatePlayer(dt);
    this._updateMonstersAndWorld(dt);
    this._updateCamera(dt);

    // Throttle Web Audio environment param scheduling to ~10Hz (zero audible diff, 6x lower CPU)
    const audioTick = Math.floor(this.elapsed * 10);
    if (audioTick !== this._lastAudioTick) {
      this._lastAudioTick = audioTick;
      const w = WEATHERS[this.weatherIdx];
      this.audio.updateEnvironment({
        zone: this.currentSurface.zone,
        waterY: this.waterY,
        windSpeed: w.wind,
        pillarHz: this.pillarHz,
        nearHollow: Math.hypot(this.playerPos.x, this.playerPos.z - 54) < 32,
        calibrated: this.state.world_flags.flag_f015_resonance_pipes_calibrated,
        elapsed: this.elapsed
      });
    }

    if (Math.floor(this.elapsed * 6) !== this._lastHudTick) {
      this._lastHudTick = Math.floor(this.elapsed * 6);
      this._emitHud();
    }

    if (this.useCinemaPipeline && this.cinemaPipeline) {
      this.cinemaPipeline.render(this.scene);
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }
}
