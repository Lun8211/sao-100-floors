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
 * - Winding Flagstone Cobble Road + Rustic Fence + 80,000 Slender Curved Grass Blades + 12,000 Wildflowers
 */

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { TownAudioEngine } from './town-audio.js?v=2';
import { loadSmartGlb } from './glb-rig-loader.js?v=15';
import { createAincradCinemaPipeline } from './aincrad-lighting.js?v=1';
import {
  createTownPBRMaterials,
  buildBlackIronPalace,
  buildMedievalTownHouse,
  buildSouthGatehouse,
  buildOrganicOakTree,
  buildStreetLamp,
  buildLabyrinthCitadel,
  buildStonePlanterAndBench,
  buildMossyBoulder,
  buildPlazaBuntingGarlands,
  makePetalFlowerTexture
} from './town-assets.js?v=13';

const WEAPONS = {
  sword: { id: 'sword', name: '新手單手直劍', bladeLen: 1.18, bladeCol: 0xdbe4ef, width: 0.068 },
  rapier: { id: 'rapier', name: '精鋼細劍', bladeLen: 1.28, bladeCol: 0xedf2f7, width: 0.028 },
  curved: { id: 'curved', name: '單手曲刀', bladeLen: 1.24, bladeCol: 0xe2dfd9, width: 0.072 }
};

const TIME_PRESETS = {
  afternoon: {
    sunDir: new THREE.Vector3(0.45, 0.42, -0.78).normalize(),
    zenith: new THREE.Color(0x0b2e74),
    horizon: new THREE.Color(0x69aee2),
    sunColor: new THREE.Color(0xffe9b0),
    fogColor: new THREE.Color(0x88b9de),
    fogDensity: 0.0024,
    hemiSky: 0x8bc6f8,
    hemiGnd: 0x2f4624,
    dirColor: 0xfff0cc,
    dirIntensity: 2.35,
    sssColor: new THREE.Color(0x8fc41c),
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
    sssColor: new THREE.Color(0xdea832),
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
    sssColor: new THREE.Color(0xe07b24),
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
    sssColor: new THREE.Color(0xd92638),
    warning: 1.0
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

  return Math.max(-0.35, hills) * blend * roadFlat * towerFlat;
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
  pmrem.dispose();
  return rt.texture;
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
    this.timeKey = 'afternoon';
    this.zone = 'town';

    this.keys = {};
    // Default Spawn faces NORTH toward the Black Iron Palace & Teleport Plaza (Episode 1 Canon!)
    this.camYaw = 0.0;
    this.camPitch = 0.11;
    this.camDist = 7.8;
    this.isDragging = false;
    this.lastPtr = { x: 0, y: 0 };

    this.player = { x: 0, y: 0.16, z: 0, vx: 0, vy: 0, vz: 0, yaw: Math.PI, grounded: true, walkPhase: 0, turnBank: 0 };
    this.teleportBeamAlpha = 1.0;
    this.interactables = [];
    this.activeInteract = null;
    this.npcCursors = [];
    this.colliders = [];
    this.windTimeUniform = { value: 0 };

    this._initRenderer();
    this.mats = createTownPBRMaterials(this.windTimeUniform);
    this._buildAtmosphericSky();
    this._buildFloor002CloudVeiledContinent();
    this._buildTerrainAndCobbleRoad();
    this._buildCanonTownOfBeginnings();
    this._buildCausticsFountain();
    this._buildGpuEmeraldGrassAndWildflowers();
    this._buildOrganicTreesAndLabyrinth();
    this._buildVolumetricRaysAndParticles();
    this._buildTeleportBeam();
    this._buildPlayerAndNpcs();
    this._initEpisode1ArrivalAtmosphere();
    this._buildKayabaWarningAvatar();
    this._bindInputs();
    // Defer heavy .glb meshopt decode + CPU auto-skinning slightly so Frame 1 & LINK START respond instantly (<16ms)!
    setTimeout(() => this._tryLoadPlayerGlb(), 180);

    this.setTimeOfDay('afternoon');
    this.clock = new THREE.Clock();
    this._loop();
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
    }, false);

    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setClearColor(0x0b172a, 1);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // 2026 Three.js Cinema Standard: AgX Filmic Tone Mapping!
    this.renderer.toneMapping = THREE.AgXToneMapping || THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x88b9de, 0.0024);
    try {
      this.scene.environment = createSunlitEnvMap(this.renderer);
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
        this.scene.environment = envRT.texture;
        this.scene.environmentIntensity = 1.05;
        hdrTex.dispose();
        pmrem.dispose();
      });
    } catch {}

    this.camera = new THREE.PerspectiveCamera(48, 1, 0.2, 720);
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();

    // Aincrad Cinema Post-Processing Pipeline:
    // 1x 4x MSAA WebGL2 RenderTarget + DepthTexture (14-tap golden-angle Contact AO + quarter-res soft linear Bloom
    // + SAO anime filmic color grade), with zero HalfFloat MRT traps and instant fallback to direct rendering.
    this.cinemaPipeline = null;
    try {
      this.cinemaPipeline = createAincradCinemaPipeline(this.renderer, this.camera);
    } catch {
      this.cinemaPipeline = null;
    }

    this.hemiLight = new THREE.HemisphereLight(0x8bc6f8, 0x2f4624, 0.96);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff0cc, 2.35);
    this.sunLight.position.set(45, 42, -78);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.normalBias = 0.032;
    this.sunLight.shadow.bias = -0.00025;
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 220;
    this.sunLight.shadow.camera.left = -58;
    this.sunLight.shadow.camera.right = 58;
    this.sunLight.shadow.camera.top = 58;
    this.sunLight.shadow.camera.bottom = -58;
    this.scene.add(this.sunLight);

    window.addEventListener('resize', () => {
      const nw = this.canvas.clientWidth || window.innerWidth;
      const nh = this.canvas.clientHeight || window.innerHeight;
      this.renderer.setSize(nw, nh, false);
      this.camera.aspect = nw / nh;
      this.camera.updateProjectionMatrix();
    });
  }

  /* =========================================================
   * 1. PHYSICAL RAYLEIGH/MIE SKY + VOLUMETRIC FBM CLOUDS
   *    + SAO EPISODE 1 BLOOD-RED WARNING HEX GRID SKYBOX!
   * ========================================================= */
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
    this.scene.add(new THREE.Mesh(new THREE.SphereGeometry(520, 48, 28), skyMat));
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
          float r = length(vLocalPos.xz);
          float ang = atan(vLocalPos.z, vLocalPos.x);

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
          float alpha = smoothstep(235.0, 175.0, r) * 0.92;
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
        uSunColor: this.skyUniforms.uSunColor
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
        varying vec2 vUv;
        void main() {
          float w = sin(vUv.x * 38.0 + uTime * 0.25) * 0.5 + 0.5;
          float w2 = cos(vUv.x * 21.0 - uTime * 0.18) * 0.5 + 0.5;
          float band = sin(vUv.y * 3.14159);
          float a = band * band * (0.14 + 0.22 * w * w2);
          gl_FragColor = vec4(mix(vec3(0.88, 0.92, 0.97), uSunColor, 0.28), a);
        }
      `
    });
    const cloudBelt = new THREE.Mesh(new THREE.CylinderGeometry(165, 195, 28, 64, 1, true), cloudBeltMat);
    cloudBelt.position.y = -14;
    group.add(cloudBelt);

    this.floor2Group = group;
    this.scene.add(group);
  }

  /* =========================================================
   * 3. TEXTURED ROLLING TERRAIN + WINDING FLAGSTONE COBBLE ROAD
   * ========================================================= */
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
      map: makeGroundMeadowTexture(),
      roughness: 0.92,
      metalness: 0.02
    });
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
      roadUvs.push(0, t * 14, 1, t * 14);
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
    roadMat.map = this.mats.plazaCobbleMat.map.clone();
    roadMat.map.repeat.set(1.8, 22);
    roadMat.map.needsUpdate = true;
    roadMat.color = new THREE.Color(0xd2c4aa);
    const roadMesh = new THREE.Mesh(roadGeo, roadMat);
    roadMesh.receiveShadow = true;
    this.scene.add(roadMesh);

    // Rustic Wooden Road-Side Fence Posts & Stone Milestones lining the Emerald Plains road!
    const postGeo = new THREE.CylinderGeometry(0.09, 0.11, 1.15, 7);
    const railGeo = new THREE.BoxGeometry(0.08, 0.1, 4.2);
    for (let z = 32; z <= 96; z += 4.2) {
      const cx = getRoadCenterX(z);
      [-3.3, 3.3].forEach(side => {
        if ((Math.floor(z) % 12 === 0) && side > 0) return; // Natural rustic gaps
        const px = cx + side;
        const py = getTerrainHeight(px, z);
        const post = new THREE.Mesh(postGeo, this.mats.oakWoodMat);
        post.position.set(px, py + 0.55, z);
        post.castShadow = true;
        this.scene.add(post);

        const rail = new THREE.Mesh(railGeo, this.mats.oakWoodMat);
        rail.position.set(px, py + 0.82, z + 2.0);
        this.scene.add(rail);
      });
    }

    // Raised Radial Carved Marble Teleport Gate Amphitheater Dais at Spawn (0, 0, 0)
    const spawnPad = new THREE.Mesh(new THREE.CylinderGeometry(5.8, 6.6, 0.22, 48), this.mats.marbleDaisMat);
    spawnPad.position.set(0, 0.08, 0);
    spawnPad.receiveShadow = true;
    this.scene.add(spawnPad);

    const spawnRing = new THREE.Mesh(new THREE.TorusGeometry(5.65, 0.095, 10, 56), this.mats.brassMat);
    spawnRing.rotation.x = Math.PI / 2;
    spawnRing.position.set(0, 0.20, 0);
    this.scene.add(spawnRing);

    this.sealMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(10.0, 10.0),
      new THREE.MeshBasicMaterial({
        map: makeTeleportSealTexture(),
        transparent: true,
        opacity: 0.88,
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
    this.palaceCtrl.group.position.set(0, 0, -51);
    this.scene.add(this.palaceCtrl.group);

    // SAO Launch-Day Festival Pennant Bunting & Warm Overhead Lantern Garlands along East/West Tudor Streets!
    this.scene.add(buildPlazaBuntingGarlands(this.mats));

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
    this.colliders.push({ x: -12.5, z: -32.8, r: 6.2 });
    this.colliders.push({ x: 12.5, z: -32.8, r: 6.2 });

    // Interactive Monument of Life Inspector inside the Grand Public Hall
    this.interactables.push({
      id: 'monument_of_life',
      name: '黑鐵宮・生命之碑（Monument of Life）',
      role: 'CARDINAL SYSTEM REGISTRY',
      x: 0, y: 3.5, z: -61.5,
      radius: 10.5,
      prompt: 'E · 查閱《生命之碑》10,000 人存活名錄與本計畫開源建造者',
      type: 'monument'
    });

    // West & East Multi-Story Half-Timbered Tudor Medieval Streetscape!
    const houses = [
      { x: -22.5, z: -15, rot: Math.PI / 2, w: 10.5, h: 10.4, d: 8.6, useSlate: false, hasAwning: true },
      { x: -23.0, z: -1.5, rot: Math.PI / 2, w: 11.2, h: 11.8, d: 9.0, useSlate: true, hasAwning: true },
      { x: -22.2, z: 12.5, rot: Math.PI / 2, w: 10.2, h: 9.4, d: 8.4, useSlate: false, hasAwning: true },
      { x: 22.5, z: -15, rot: -Math.PI / 2, w: 10.5, h: 11.2, d: 8.6, useSlate: true, hasAwning: true },
      { x: 23.0, z: -1.5, rot: -Math.PI / 2, w: 11.2, h: 9.8, d: 9.0, useSlate: false, hasAwning: true },
      { x: 22.2, z: 12.5, rot: -Math.PI / 2, w: 10.2, h: 11.0, d: 8.4, useSlate: false, hasAwning: true },
      // Framing corner towers behind plaza
      { x: -21, z: -27, rot: Math.PI * 0.32, w: 9.2, h: 12.8, d: 8.2, useSlate: true, hasAwning: false },
      { x: 21, z: -27, rot: -Math.PI * 0.32, w: 9.2, h: 12.8, d: 8.2, useSlate: true, hasAwning: false }
    ];
    houses.forEach(cfg => {
      const h = buildMedievalTownHouse(this.mats, cfg);
      h.position.set(cfg.x, 0, cfg.z);
      h.rotation.y = cfg.rot;
      this.scene.add(h);
      this.colliders.push({ x: cfg.x, z: cfg.z, r: Math.max(cfg.w, cfg.d) * 0.56 });
    });

    // Ornate Wrought-Iron Plaza Streetlamps lining the Teleport Gate Square
    [
      [-12.5, -12, 0], [12.5, -12, Math.PI],
      [-12.5, 4, 0], [12.5, 4, Math.PI],
      [-12.5, 18, 0], [12.5, 18, Math.PI]
    ].forEach(([lx, lz, rot]) => {
      const lamp = buildStreetLamp(this.mats);
      lamp.position.set(lx, 0.04, lz);
      lamp.rotation.y = rot;
      this.scene.add(lamp);
    });

    // Carved Plaza Stone Benches & Flowering Shrub Planters framing the Teleport Square
    [
      [-11.8, -5.5, Math.PI / 2],
      [11.8, -5.5, -Math.PI / 2],
      [-11.8, 12.2, Math.PI / 2],
      [11.8, 12.2, -Math.PI / 2]
    ].forEach(([bx, bz, rot]) => {
      const prop = buildStonePlanterAndBench(this.mats);
      prop.position.set(bx, 0.04, bz);
      prop.rotation.y = rot;
      this.scene.add(prop);
    });

    // Blacksmith Wooden Armory Stall (East Plaza)
    const stall = new THREE.Group();
    stall.position.set(13.2, 0.04, 4.8);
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
    this.scene.add(stall);
    this.colliders.push({ x: 13.2, z: 4.8, r: 2.0 });

    // South Monumental Vaulted European Medieval Gatehouse leading out to Emerald Plains
    const gate = buildSouthGatehouse(this.mats);
    gate.position.set(0, 0, 26);
    this.scene.add(gate);
    [-8.6, 8.6].forEach(gx => {
      this.colliders.push({ x: gx, z: 26, r: 4.3 });
    });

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
          float border = step(0.11, vUv.x) * step(vUv.x, 0.89);
          float crest = smoothstep(0.17, 0.13, length((vUv - vec2(0.5, 0.56)) * vec2(1.0, 1.5)));
          vec3 col = mix(uColorB, uColorA, border);
          col = mix(col, uColorB, crest);
          col *= 0.82 + 0.24 * sin(vUv.y * 10.0);
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    [
      [-6.8, 7.8, 22.6], [6.8, 7.8, 22.6],
      [-9.2, 11.4, -24.5], [9.2, 11.4, -24.5],
      [-16.2, 7.0, -6], [16.2, 7.0, -6]
    ].forEach(([bx, by, bz]) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 4.7, 4, 14), clothMat);
      m.position.set(bx, by, bz);
      if (Math.abs(bx) > 15) m.rotation.y = bx > 0 ? -Math.PI / 2 : Math.PI / 2;
      this.scene.add(m);
    });
  }

  /* =========================================================
   * 5. CUSTOM GLSL CAUSTICS + FRESNEL PLAZA FOUNTAIN
   *    (Hollow Carved Travertine Basin — ZERO Z-fighting!)
   * ========================================================= */
  _buildCausticsFountain() {
    const fGroup = new THREE.Group();
    fGroup.position.set(0, 0, 12.2);
    // Use smooth carved travertine/marble (NOT coarse stretched castle bricks!) for the fountain sculpture
    const stone = this.mats.marbleDaisMat;
    const brass = this.mats.brassMat;

    // Sculpted Outer Basin Wall (OPEN-ENDED hollow cylinder + sunken wet stone floor so water NEVER Z-fights!)
    const basinOuter = new THREE.Mesh(new THREE.CylinderGeometry(3.88, 4.08, 0.72, 48, 1, true), stone);
    basinOuter.position.y = 0.36;
    basinOuter.castShadow = true;
    basinOuter.receiveShadow = true;
    fGroup.add(basinOuter);

    const basinInner = new THREE.Mesh(
      new THREE.CylinderGeometry(3.52, 3.52, 0.68, 48, 1, true),
      new THREE.MeshStandardMaterial({ color: 0x3b4e54, roughness: 0.42, metalness: 0.08, side: THREE.BackSide })
    );
    basinInner.position.y = 0.34;
    fGroup.add(basinInner);

    // Sunken wet basin floor safely at y = 0.14 (far below water at y = 0.60 -> ZERO radial Z-fighting!)
    const basinFloor = new THREE.Mesh(
      new THREE.CircleGeometry(3.58, 40),
      new THREE.MeshStandardMaterial({ color: 0x163842, roughness: 0.55, metalness: 0.1 })
    );
    basinFloor.rotation.x = -Math.PI / 2;
    basinFloor.position.y = 0.14;
    fGroup.add(basinFloor);

    const outerRim = new THREE.Mesh(new THREE.TorusGeometry(3.72, 0.24, 14, 48), stone);
    outerRim.rotation.x = Math.PI / 2;
    outerRim.position.y = 0.72;
    outerRim.castShadow = true;
    fGroup.add(outerRim);

    // Stepped Fluted Pedestal + Carved Double-Tier Bowls + Sculpted Bronze Urn Finial (NO raw octahedron!)
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.18, 0.55, 24), stone);
    plinth.position.y = 0.38;
    fGroup.add(plinth);

    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.68, 2.3, 20), stone);
    pedestal.position.y = 1.65;
    pedestal.castShadow = true;
    fGroup.add(pedestal);

    const bowlUpper = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 0.42, 0.46, 32), stone);
    bowlUpper.position.y = 2.75;
    bowlUpper.castShadow = true;
    fGroup.add(bowlUpper);
    const bowlLip = new THREE.Mesh(new THREE.TorusGeometry(1.52, 0.09, 10, 36), stone);
    bowlLip.rotation.x = Math.PI / 2;
    bowlLip.position.y = 2.98;
    fGroup.add(bowlLip);

    const urnNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.34, 0.58, 16), brass);
    urnNeck.position.y = 3.24;
    fGroup.add(urnNeck);
    const urnSpout = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12), brass);
    urnSpout.position.y = 3.54;
    fGroup.add(urnSpout);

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
    fGroup.add(new THREE.Points(sprayGeo, sprayMat));

    this.scene.add(fGroup);
    this.colliders.push({ x: 0, z: 12.2, r: 4.1 });
  }

  /* =========================================================
   * 6. 80,000 SLENDER CURVED GRASS BLADES + 12,000 WILDFLOWERS
   * ========================================================= */
  _buildGpuEmeraldGrassAndWildflowers() {
    // 7-vertex slender naturally-arching grass blade (no chunky flat triangles!)
    const baseGeo = new THREE.BufferGeometry();
    const bladeVerts = new Float32Array([
      -0.032, 0.00, 0.00,   0.032, 0.00, 0.00,
      -0.024, 0.22, 0.02,   0.024, 0.22, 0.02,
      -0.014, 0.46, 0.07,   0.014, 0.46, 0.07,
       0.000, 0.68, 0.16
    ]);
    const bladeUvs = new Float32Array([
      0, 0,   1, 0,
      0, 0.35, 1, 0.35,
      0, 0.72, 1, 0.72,
      0.5, 1.0
    ]);
    baseGeo.setAttribute('position', new THREE.BufferAttribute(bladeVerts, 3));
    baseGeo.setAttribute('uv', new THREE.BufferAttribute(bladeUvs, 2));
    baseGeo.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4, 4, 5, 6]);

    const COUNT = 80000;
    const offsets = new Float32Array(COUNT * 3);
    const scales = new Float32Array(COUNT);
    const rots = new Float32Array(COUNT);
    const tints = new Float32Array(COUNT);

    let placed = 0, attempts = 0;
    while (placed < COUNT && attempts < COUNT * 3) {
      attempts++;
      const z = 27.2 + Math.pow(Math.random(), 0.85) * 90.0;
      const x = (Math.random() - 0.5) * 144.0;
      if (Math.abs(x - getRoadCenterX(z)) < 3.1 && z < 110) continue;
      if (Math.hypot(x, z - 122) < 16.5) continue;

      const y = getTerrainHeight(x, z);
      offsets[placed * 3] = x;
      offsets[placed * 3 + 1] = y - 0.02;
      offsets[placed * 3 + 2] = z;
      scales[placed] = 0.58 + Math.random() * 0.78;
      rots[placed] = Math.random() * Math.PI * 2;
      tints[placed] = Math.random();
      placed++;
    }

    const instGeo = new THREE.InstancedBufferGeometry();
    instGeo.index = baseGeo.index;
    instGeo.attributes.position = baseGeo.attributes.position;
    instGeo.attributes.uv = baseGeo.attributes.uv;
    instGeo.instanceCount = placed;
    instGeo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offsets, 3));
    instGeo.setAttribute('aScale', new THREE.InstancedBufferAttribute(scales, 1));
    instGeo.setAttribute('aRot', new THREE.InstancedBufferAttribute(rots, 1));
    instGeo.setAttribute('aTint', new THREE.InstancedBufferAttribute(tints, 1));

    this.grassUniforms = {
      uTime: this.windTimeUniform,
      uPlayerPos: { value: new THREE.Vector3(0, 0, 0) },
      uSunDir: this.skyUniforms.uSunDir,
      uFogColor: { value: TIME_PRESETS.afternoon.fogColor.clone() },
      uFogDensity: { value: TIME_PRESETS.afternoon.fogDensity },
      uSssColor: { value: TIME_PRESETS.afternoon.sssColor.clone() }
    };

    const grassMat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: this.grassUniforms,
      vertexShader: /* glsl */ `
        attribute vec3 aOffset;
        attribute float aScale;
        attribute float aRot;
        attribute float aTint;
        uniform float uTime;
        uniform vec3 uPlayerPos;
        varying float vHeight;
        varying float vWave;
        varying float vTint;
        varying float vDist;
        varying vec3 vWorldPos;

        void main() {
          vHeight = uv.y;
          vTint = aTint;
          float c = cos(aRot), s = sin(aRot);
          vec3 local = vec3(position.x * c - position.z * s, position.y * aScale, position.x * s + position.z * c);

          float wave1 = sin(aOffset.x * 0.085 + aOffset.z * 0.068 - uTime * 2.1);
          float wave2 = cos(aOffset.x * 0.21 - aOffset.z * 0.15 + uTime * 3.0) * 0.42;
          float gust = (wave1 + wave2) * 0.5;
          vWave = gust;

          float bend = vHeight * vHeight;
          local.x += (0.20 + gust * 0.28) * bend * aScale;
          local.z += (0.10 + gust * 0.18) * bend * aScale;

          // Real-Time Player Parting/Trample Bend
          vec2 toBlade = aOffset.xz - uPlayerPos.xz;
          float pDist = length(toBlade);
          float push = smoothstep(2.0, 0.2, pDist) * bend;
          if (pDist > 0.001) {
            vec2 dir = toBlade / pDist;
            local.x += dir.x * push * 0.85;
            local.z += dir.y * push * 0.85;
            local.y *= (1.0 - push * 0.45);
          }

          vec3 wp = aOffset + local;
          vWorldPos = wp;
          vec4 mv = viewMatrix * vec4(wp, 1.0);
          vDist = -mv.z;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uSunDir;
        uniform vec3 uFogColor;
        uniform float uFogDensity;
        uniform vec3 uSssColor;
        varying float vHeight;
        varying float vWave;
        varying float vTint;
        varying float vDist;
        varying vec3 vWorldPos;

        void main() {
          // Deep root Ambient Occlusion -> velvety emerald -> sunlit golden-green blade tip
          vec3 rootCol = vec3(0.010, 0.036, 0.012);
          vec3 midCol  = mix(vec3(0.028, 0.135, 0.032), vec3(0.056, 0.185, 0.030), vTint);
          vec3 tipCol  = mix(vec3(0.115, 0.295, 0.048), vec3(0.220, 0.375, 0.072), vTint);

          vec3 col = mix(rootCol, midCol, smoothstep(0.0, 0.50, vHeight));
          col = mix(col, tipCol, smoothstep(0.45, 1.0, vHeight));
          col *= 0.68 + 0.52 * (vWave * 0.5 + 0.5) * vHeight;

          // Sun-backlit Subsurface Scattering
          vec3 V = normalize(cameraPosition - vWorldPos);
          float backLight = pow(max(dot(-V, normalize(uSunDir)), 0.0), 3.0);
          col += uSssColor * backLight * vHeight * 0.42;

          float fogFactor = 1.0 - exp(-pow(vDist * uFogDensity, 2.0));
          col = mix(col, uFogColor, clamp(fogFactor * 0.82, 0.0, 0.82));
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    const grassMesh = new THREE.Mesh(instGeo, grassMat);
    grassMesh.frustumCulled = false;
    this.scene.add(grassMesh);

    // 10,000 Wildflowers (Alpine White Daisies, Golden Buttercups, Soft Sky-Blue Blossoms!)
    const fCount = 10000;
    const fPos = new Float32Array(fCount * 3);
    const fCol = new Float32Array(fCount * 3);
    const palette = [
      [0.95, 0.92, 0.78], // White daisy
      [0.98, 0.78, 0.16], // Golden buttercup
      [0.52, 0.76, 0.96]  // Sky-blue wildflower
    ];
    let fp = 0;
    for (let i = 0; i < fCount * 2 && fp < fCount; i++) {
      const z = 29 + Math.random() * 82;
      const x = (Math.random() - 0.5) * 124;
      if (Math.abs(x - getRoadCenterX(z)) < 3.4) continue;
      if (Math.hypot(x, z - 122) < 17) continue;
      const y = getTerrainHeight(x, z) + 0.36 + Math.random() * 0.25;
      fPos[fp * 3] = x; fPos[fp * 3 + 1] = y; fPos[fp * 3 + 2] = z;
      const c = palette[fp % palette.length];
      fCol[fp * 3] = c[0]; fCol[fp * 3 + 1] = c[1]; fCol[fp * 3 + 2] = c[2];
      fp++;
    }
    const fGeo = new THREE.BufferGeometry();
    fGeo.setAttribute('position', new THREE.BufferAttribute(fPos.subarray(0, fp * 3), 3));
    fGeo.setAttribute('color', new THREE.BufferAttribute(fCol.subarray(0, fp * 3), 3));
    const fMat = new THREE.PointsMaterial({
      map: makePetalFlowerTexture(),
      size: 0.34,
      vertexColors: true,
      transparent: true,
      alphaTest: 0.42,
      opacity: 0.96
    });
    this.scene.add(new THREE.Points(fGeo, fMat));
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
      [-14.5, -20], [14.5, -20]
    ];
    treeSpots.forEach(([tx, tz], idx) => {
      const ty = tz < 26 ? 0.04 : getTerrainHeight(tx, tz);
      const tree = buildOrganicOakTree(this.mats, idx + 7);
      tree.position.set(tx, ty, tz);
      tree.scale.setScalar(0.88 + (idx % 4) * 0.16);
      tree.rotation.y = idx * 1.37;
      this.scene.add(tree);
      this.colliders.push({ x: tx, z: tz, r: 0.85 });
    });

    // Sculpted Mossy Granite Field Boulders & Outcrops scattered naturally across the Emerald Plains
    [
      [-11, 34], [12, 41], [-22, 46], [19, 58], [-12, 62], [27, 66],
      [-29, 72], [15, 78], [-18, 86], [21, 88], [-35, 58], [34, 52],
      [-9, 74], [9, 92]
    ].forEach(([rx, rz], idx) => {
      const rock = buildMossyBoulder(this.mats, idx + 3);
      rock.position.set(rx, getTerrainHeight(rx, rz) + 0.35, rz);
      rock.rotation.set(idx * 0.4, idx * 1.1, idx * 0.2);
      this.scene.add(rock);
    });

    // Monumental Weathered Gothic Stone Labyrinth Citadel (z = 122)
    const citadel = buildLabyrinthCitadel(this.mats);
    citadel.position.set(0, 0, 122);
    this.scene.add(citadel);
    this.colliders.push({ x: 0, z: 122, r: 13.5 });

    this.interactables.push({
      id: 'labyrinth_gate',
      x: 0, y: 3.4, z: 105.0,
      radius: 6.5,
      prompt: 'E · 推開迷宮青銅巨門 → 挑戰第 1 層守層 Boss 伊爾方',
      type: 'boss_gate'
    });
  }

  /* =========================================================
   * 8. SILKY FRESNEL GOD-RAYS + 3,000 GPU DANDELION MOTES
   * ========================================================= */
  _buildVolumetricRaysAndParticles() {
    const rayMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { uColor: this.skyUniforms.uSunColor },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vNV;
        varying vec3 vVP;
        void main() {
          vUv = uv;
          vNV = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vVP = -mv.xyz;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        varying vec2 vUv;
        varying vec3 vNV;
        varying vec3 vVP;
        void main() {
          float fres = pow(abs(dot(normalize(vNV), normalize(vVP))), 3.4);
          float vert = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.22, vUv.y);
          gl_FragColor = vec4(uColor, fres * vert * 0.026);
        }
      `
    });
    [[-14, 24, -18, 0.36], [14, 22, 22, 0.34], [-8, 22, 56, 0.32]].forEach(([rx, ry, rz, tilt]) => {
      const cone = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 14.5, 48, 20, 1, true), rayMat);
      cone.position.set(rx, ry, rz);
      cone.rotation.z = -tilt;
      cone.rotation.x = 0.22;
      this.scene.add(cone);
    });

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
    this.scene.add(new THREE.Points(pGeo, pMat));
  }

  _buildTeleportBeam() {
    this.beamUniforms = { uTime: this.windTimeUniform, uAlpha: { value: 0.72 } };
    const beamMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: this.beamUniforms,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uAlpha;
        varying vec2 vUv;
        void main() {
          float h1 = sin(vUv.x * 18.849 + vUv.y * 16.0 - uTime * 5.2);
          float h2 = cos(vUv.x * 12.566 - vUv.y * 12.0 - uTime * 3.8);
          float ribbons = smoothstep(0.35, 0.96, h1 * 0.6 + h2 * 0.4);
          float vertFade = smoothstep(0.0, 0.14, vUv.y) * smoothstep(1.0, 0.12, vUv.y);
          vec3 col = mix(vec3(0.28, 0.82, 1.0), vec3(0.92, 0.99, 1.0), ribbons);
          gl_FragColor = vec4(col * 1.3, (0.14 + ribbons * 0.58) * vertFade * uAlpha);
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
    this.playerRig.root.position.set(0, 0.16, 0);
    this.playerRig.root.rotation.y = Math.PI;
    // Soft contact shadow directly under Kirito's boots so he feels grounded on marble & stone
    if (this.mats.contactShadowMat) {
      const pShadow = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), this.mats.contactShadowMat);
      pShadow.rotation.x = -Math.PI / 2;
      pShadow.position.y = 0.03;
      this.playerRig.root.add(pShadow);
    }
    this.scene.add(this.playerRig.root);

    const cursorGeo = new THREE.OctahedronGeometry(0.18, 0);
    const greenCursor = new THREE.MeshBasicMaterial({ color: 0x34e0a1 });
    const goldCursor = new THREE.MeshBasicMaterial({ color: 0xf6c85f });

    const npcSpecs = [
      {
        id: 'asuna',
        name: '細劍攻略夥伴・亞絲娜（Asuna）',
        role: 'FRONTLINE PARTNER & ARMORY',
        x: 10.6, z: 5.2, yaw: -1.45,
        coat: 0x7d232e, trim: 0xe6decb, weapon: 'rapier', hair: 0xc26e79,
        cursorMat: greenCursor,
        prompt: 'E · 與亞絲娜對話並於鍛造攤切換武器',
        dialog: '「準備好攻略第 1 層迷宮了嗎？情報販子阿爾戈剛傳來警告：守層 Boss『狗頭人領主・伊爾方』在最後一條血條（25%）會拋棄骨斧圓盾、拔出封測版從未見過的雙手野太刀！你可以在這裡挑選順手的冷兵器，戰鬥中按 Q 鍵呼叫我 Switch! 換手承接仇恨。」',
        isBlacksmith: true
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
      this.scene.add(rig.root);
      this.npcRigs[n.id] = rig;

      const cursor = new THREE.Mesh(cursorGeo, n.cursorMat);
      cursor.position.set(n.x, 2.18, n.z);
      this.scene.add(cursor);
      this.npcCursors.push({ mesh: cursor, baseY: 2.18, phase: Math.random() * 6.28 });

      this.interactables.push({
        id: n.id, name: n.name, role: n.role, dialog: n.dialog, isBlacksmith: !!n.isBlacksmith,
        x: n.x, y: 1.8, z: n.z, radius: 3.6, prompt: n.prompt, type: 'npc'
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
    // 1. Player (Kirito — 360° PBR GPU auto-skinned SkinnedMesh + canon right-shoulder back scabbard!)
    const pRes = await loadSmartGlb('player_swordsman.glb', { targetHeight: 1.74, role: 'player' });
    if (pRes && this.playerRig) {
      this.playerRig.body.visible = false;
      this.playerRig.root.add(pRes.group);
      this.playerGlbRig = pRes;
      this._animSpeed = 0;

      const wepFile = this.weaponKey === 'rapier' ? 'weapon_rapier.glb' : 'weapon_straight_sword.glb';
      const wepRole = this.weaponKey === 'rapier' ? 'weapon_rapier' : 'weapon_sword';
      const wRes = await loadSmartGlb(wepFile, { targetHeight: 1.18, role: wepRole });
      if (wRes) {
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
        (pRes.backSocket || pRes.group).add(scabbardGroup);
      }
    }

    // 2. Mount unique Asuna 360° PBR model at East Armory Stall (NEVER duplicate Kirito or Asuna as multiple NPCs!)
    if (!this._townNpcsUpgraded) {
      this._townNpcsUpgraded = true;
      const aRes = await loadSmartGlb('ally_rapier_fencer.glb', { targetHeight: 1.64, role: 'ally' });
      if (aRes && this.npcRigs && this.npcRigs.asuna) {
        this.npcRigs.asuna.body.visible = false;
        this.npcRigs.asuna.root.add(aRes.group);
        this.allyNpcGlbRig = aRes;
      }
      // Display real sculpted Straight Sword & Rapier gleaming on the Blacksmith Stall counter!
      const swDisplay = await loadSmartGlb('weapon_straight_sword.glb', { targetHeight: 1.25, role: 'weapon_sword' });
      if (swDisplay) {
        swDisplay.group.position.set(12.6, 1.15, 4.3);
        swDisplay.group.rotation.set(Math.PI * 0.48, 0.4, 0.2);
        this.scene.add(swDisplay.group);
      }
      const rpDisplay = await loadSmartGlb('weapon_rapier.glb', { targetHeight: 1.28, role: 'weapon_rapier' });
      if (rpDisplay) {
        rpDisplay.group.position.set(13.1, 1.15, 5.2);
        rpDisplay.group.rotation.set(Math.PI * 0.48, 0.6, -0.15);
        this.scene.add(rpDisplay.group);
      }
    }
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
      this.arrivalCamTimer = 3.2;
      this.teleportBeamAlpha = 1.9;
      if (this._arrivalBeams) {
        this._arrivalBeams.forEach(b => { b.life = -b.delay; });
      }
      // Canon Episode 1 Opening "Scale Shock" Shot: start low behind Kirito looking UP at Black Iron Palace & Floor 002 sky!
      this.camera.position.set(this.player.x + 1.5, this.player.y + 1.0, this.player.z + 4.4);
      this.camera.lookAt(this.player.x, this.player.y + 13.5, this.player.z - 28);
      this.audio.playTeleportArrive();
      this.audio.playCathedralBell?.(false);
      this.audio.startAmbience();
      this.hud.onEnterWorld();
      this.hud.showZoneBanner('SAFE AREA · 起點之鎮 轉移門廣場', '2022.11.06 13:00 JST // 10,000 PLAYERS ARRIVING');
    }, this.audio);
  }

  teleportTo(spot) {
    const map = {
      plaza: { x: 0, z: 2.0, yaw: Math.PI, camYaw: 0.0, camPitch: 0.05, title: 'SAFE AREA · 起點之鎮 轉移門廣場', sub: 'FLOOR 001 // TOWN OF BEGINNINGS' },
      palace: { x: 0, z: -53.5, yaw: Math.PI, camYaw: 0.0, camPitch: -0.05, title: 'SANCTUARY · 黑鐵宮大殿與生命之碑', sub: 'BLACK IRON PALACE // MONUMENT OF LIFE (10,000 REGISTRY)' },
      plains: { x: -3.5, z: 50, yaw: 0, camYaw: Math.PI - 0.14, camPitch: 0.04, title: 'FIELD · 第 1 層 翡翠草原', sub: 'EMERALD PLAINS // 80,000 BLADES & WILDFLOWERS' },
      gate: { x: 0, z: 98, yaw: 0, camYaw: Math.PI, camPitch: 0.05, title: 'DUNGEON · 第 1 層 迷宮之塔入口', sub: 'LABYRINTH CITADEL // ILLFANG BOSS CHAMBER AHEAD' }
    };
    const t = map[spot];
    if (!t) return;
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
    this.audio.playNpcPing();
    this.hud.showZoneBanner(t.title, t.sub);
  }

  setWeapon(key) {
    if (!WEAPONS[key]) return;
    this.weaponKey = key;
    try { localStorage.setItem('sao_f001_weapon', key); } catch {}
    const pos = this.playerRig.root.position.clone();
    const rot = this.playerRig.root.rotation.y;
    this.scene.remove(this.playerRig.root);
    this.playerRig = buildSwordsmanRig(0x171a22, 0xd8b878, key, 0x151822);
    this.playerRig.root.position.copy(pos);
    this.playerRig.root.rotation.y = rot;
    this.scene.add(this.playerRig.root);
    this._tryLoadPlayerGlb();
    this.audio.playNpcPing();
  }

  setTimeOfDay(key) {
    const p = TIME_PRESETS[key];
    if (!p) return;
    this.timeKey = key;
    this.skyUniforms.uSunDir.value.copy(p.sunDir);
    this.skyUniforms.uZenith.value.copy(p.zenith);
    this.skyUniforms.uHorizon.value.copy(p.horizon);
    this.skyUniforms.uSunColor.value.copy(p.sunColor);
    this.skyUniforms.uWarning.value = p.warning;

    this.scene.fog.color.copy(p.fogColor);
    this.scene.fog.density = p.fogDensity;
    this.floor2HullMat.uniforms.uFogColor.value.copy(p.fogColor);
    this.grassUniforms.uFogColor.value.copy(p.fogColor);
    this.grassUniforms.uFogDensity.value = p.fogDensity;
    this.grassUniforms.uSssColor.value.copy(p.sssColor);

    this.hemiLight.color.setHex(p.hemiSky);
    this.hemiLight.groundColor.setHex(p.hemiGnd);
    this.sunLight.color.setHex(p.dirColor);
    this.sunLight.intensity = p.dirIntensity;
    this.sunLight.position.copy(p.sunDir).multiplyScalar(110);

    // Sync Aincrad Cinema Contact AO + Bloom mood & reactive warm medieval town windows/lanterns!
    if (this.cinemaPipeline) this.cinemaPipeline.setMood(key);
    if (this.mats && this.mats.windowGlassMat) {
      this.mats.windowGlassMat.emissiveIntensity =
        key === 'dusk' ? 1.38 : (key === 'warning' ? 0.96 : (key === 'dawn' ? 0.62 : 0.22));
    }
    if (this.mats && this.mats.warmLanternMat) {
      this.mats.warmLanternMat.emissiveIntensity =
        key === 'dusk' ? 2.45 : (key === 'warning' ? 1.95 : (key === 'dawn' ? 1.55 : 0.95));
    }

    if (this.kayabaGroup) {
      this.kayabaGroup.visible = (key === 'warning');
    }

    if (key === 'warning') {
      try {
        this.audio.init();
        this.audio.playCathedralBell?.(true);
      } catch {}
      if (this.mode === 'explore') {
        this.hud.showZoneBanner('SYSTEM ANNOUNCEMENT · 紅蓮警告', '「這雖然是遊戲，但可不是鬧著玩的。」— 茅場晶彥');
      }
    }
  }

  setMuted(flag) {
    this.audio.setMuted(flag);
  }

  triggerInteract() {
    if (!this.activeInteract) return;
    this.audio.playNpcPing();
    if (this.activeInteract.type === 'boss_gate') {
      window.location.href = './boss.html';
    } else if (this.activeInteract.type === 'monument') {
      const handles = this._liveBuilders.length
        ? this._liveBuilders.map(b => `@${b.handle} (${(b.floors || []).join('/') || 'Builder'})`).join('、')
        : '@waterdolphinkiller、@7766846、@tsengpo、@BearTechnician、@roblox01011、@jeffery0103、@SYZBZ、@kttcat、@Lun8211';
      this.hud.openNpcDialog({
        name: '黑鐵宮・生命之碑（Monument of Life）',
        role: 'ALIVE 9,853 / 10,000  //  LIVE REGISTRY',
        dialog: `高達十公尺、橫跨黑鐵宮主殿北牆的巨大黑曜石名錄牆，實時銘刻著一萬名艾恩葛朗特玩家的生死——陣亡者姓名皆被銳利橫線劃除並標註日期與死因（如 Diavel · 2022.12.04 F001 Boss）。下方黃金榮譽欄同步刻錄本開源計畫 9 位真實建造者：${handles}。`,
        isBlacksmith: false
      });
    } else {
      this.hud.openNpcDialog(this.activeInteract);
    }
  }

  _bindInputs() {
    window.addEventListener('keydown', (e) => {
      this.keys[e.code] = true;
      if (this.mode !== 'explore') return;
      if (e.code === 'Space' && this.player.grounded) {
        e.preventDefault();
        this.player.vy = 6.8;
        this.player.grounded = false;
      }
      if (e.code === 'KeyE') this.triggerInteract();
    });
    window.addEventListener('keyup', (e) => { this.keys[e.code] = false; });

    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.mode !== 'explore') return;
      this.isDragging = true;
      this.lastPtr = { x: e.clientX, y: e.clientY };
    });
    window.addEventListener('pointerup', () => { this.isDragging = false; });
    window.addEventListener('pointermove', (e) => {
      if (!this.isDragging || this.mode !== 'explore') return;
      const dx = e.clientX - this.lastPtr.x;
      const dy = e.clientY - this.lastPtr.y;
      this.lastPtr = { x: e.clientX, y: e.clientY };
      this.camYaw -= dx * 0.0055;
      this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.004, -0.46, 0.65);
    });
    this.canvas.addEventListener('wheel', (e) => {
      if (this.mode !== 'explore') return;
      this.camDist = THREE.MathUtils.clamp(this.camDist + e.deltaY * 0.005, 4.2, 16.5);
    }, { passive: true });
  }

  _updateExplore(dt) {
    const p = this.player;
    let mx = 0, mz = 0;
    if (this.keys.KeyW || this.keys.ArrowUp) mz += 1;
    if (this.keys.KeyS || this.keys.ArrowDown) mz -= 1;
    if (this.keys.KeyA || this.keys.ArrowLeft) mx -= 1;
    if (this.keys.KeyD || this.keys.ArrowRight) mx += 1;
    if (this.keys.KeyQ) this.camYaw += dt * 1.8;

    const mag = Math.hypot(mx, mz);
    const sprint = this.keys.ShiftLeft || this.keys.ShiftRight;
    // Authentic RPG speeds (zero 28km/h ice-skating!): brisk athletic walk 4.6 m/s, heroic sprint 8.4 m/s
    const targetSpeed = mag > 0.01 ? (sprint ? 8.4 : 4.6) : 0;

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
    const blend = Math.min(1, dt * accelRate);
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
      p.yaw += diff * Math.min(1, dt * 15.0);
      const targetBank = THREE.MathUtils.clamp(diff * 1.4, -1, 1);
      p.turnBank += (targetBank - p.turnBank) * Math.min(1, dt * 8.0);
    } else {
      p.turnBank *= Math.max(0, 1 - dt * 10.0);
    }

    p.x = THREE.MathUtils.clamp(p.x, -66, 66);
    p.z = THREE.MathUtils.clamp(p.z, -63.5, 108);
    // Keep player inside the walkable Moat Bridge when crossing z = -23.5..-33, and inside the Hall walls when z < -33
    if (p.z < -23.8 && p.z > -33.2) {
      p.x = THREE.MathUtils.clamp(p.x, -4.4, 4.4);
    } else if (p.z <= -33.2) {
      p.x = THREE.MathUtils.clamp(p.x, -16.5, 16.5);
    }
    for (const c of this.colliders) {
      const dx = p.x - c.x, dz = p.z - c.z;
      const d = Math.hypot(dx, dz);
      const minD = c.r + 0.55;
      if (d < minD && d > 0.001) {
        p.x = c.x + (dx / d) * minD;
        p.z = c.z + (dz / d) * minD;
      }
    }

    const groundY = (p.z < -33.0 ? 0.40 : (p.z < -23.0 ? 0.40 : (p.z < 26.5 ? 0.04 : getTerrainHeight(p.x, p.z)))) + (Math.hypot(p.x, p.z) < 6.0 ? 0.16 : 0);
    if (!p.grounded) {
      p.vy -= 18.5 * dt;
      p.y += p.vy * dt;
      if (p.y <= groundY) { p.y = groundY; p.vy = 0; p.grounded = true; }
    } else {
      p.y = groundY;
    }

    // Exact foot-locked gait phase derived from real ground displacement (ZERO ice-skating foot slide!)
    const actualMoved = Math.hypot(p.x - prevX, p.z - prevZ);
    const cycleMeters = THREE.MathUtils.lerp(2.05, 3.10, THREE.MathUtils.clamp((horizSpeed - 4.2) / 4.2, 0, 1));
    if (actualMoved > 0.0005) {
      p.walkPhase += (actualMoved / cycleMeters) * Math.PI * 2;
    }

    this.playerRig.root.position.set(p.x, p.y, p.z);
    this.playerRig.root.rotation.y = p.yaw;
    const stride = horizSpeed > 0.25 ? Math.sin(p.walkPhase) * 0.48 : 0;
    this.playerRig.leftLeg.rotation.x = stride;
    this.playerRig.rightLeg.rotation.x = -stride;
    this.playerRig.cape.rotation.x = 0.16 + (horizSpeed > 0.25 ? (sprint ? 0.45 : 0.25) : 0.04) + Math.sin(performance.now() * 0.004) * 0.06;

    // Drive Kirito's GPU 11-bone biomechanical skeletal animation (knee bend, gravity bounce, foot-locked stride!)
    const targetAnimSpeed = THREE.MathUtils.clamp(horizSpeed / 8.2, 0, 1);
    this._animSpeed = (this._animSpeed || 0) + (targetAnimSpeed - (this._animSpeed || 0)) * Math.min(1, dt * 12);
    if (this.playerGlbRig && this.playerGlbRig.updatePose) {
      this.playerGlbRig.updatePose({
        speed: this._animSpeed,
        walkPhase: p.walkPhase,
        time: this.clock.elapsedTime,
        combatReady: false,
        turnBank: p.turnBank
      });
    }

    this.grassUniforms.uPlayerPos.value.set(p.x, p.y, p.z);

    const newZone = p.z < -33.0 ? 'palace' : (p.z > 27.5 ? 'plains' : 'town');
    if (newZone !== this.zone) {
      this.zone = newZone;
      this.audio.setZone(newZone === 'plains' ? 'plains' : 'town');
      this.hud.setZone(newZone);
      if (newZone === 'palace') {
        this.hud.showZoneBanner('SANCTUARY · 黑鐵宮主殿（生命之碑）', '空氣轉為冷冽肅穆 — 銘刻一萬名玩家生死名錄');
      } else if (newZone === 'plains') {
        this.hud.showZoneBanner('FIELD · 翡翠草原（EMERALD PLAINS）', '安全區解除 — 遠方可見第 1 層迷宮之塔');
      } else {
        this.hud.showZoneBanner('SAFE AREA · 起點之鎮 轉移門廣場', '進入安全圈 — 無法進行戰鬥');
      }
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
      this.hud.setInteractPrompt(nearest ? nearest.prompt : null);
    }

    if (this.arrivalCamTimer > 0 && mag < 0.01 && !this.isDragging) {
      this.arrivalCamTimer = Math.max(0, this.arrivalCamTimer - dt);
      const ease = 1.0 - Math.pow(this.arrivalCamTimer / 3.2, 2.2);
      const sweepX = p.x + Math.sin(this.camYaw) * (4.4 + ease * (this.camDist - 4.4)) + (1 - ease) * 1.4;
      const sweepY = p.y + 1.02 + ease * (0.98 + Math.sin(this.camPitch) * this.camDist);
      const sweepZ = p.z + Math.cos(this.camYaw) * (4.4 + ease * (this.camDist - 4.4));
      this.camera.position.lerp(new THREE.Vector3(sweepX, sweepY, sweepZ), Math.min(1, dt * 3.8));
      // Smoothly sweeps gaze DOWN from Overhead Floor 002 & Black Iron Palace Spire to Kirito's shoulder!
      this.camera.lookAt(p.x, p.y + 1.85 + (1 - ease) * 12.2, p.z - (1 - ease) * 26);
    } else {
      this.arrivalCamTimer = 0;
      const camX = p.x + Math.sin(this.camYaw) * Math.cos(this.camPitch) * this.camDist;
      const camY = p.y + 1.9 + Math.sin(this.camPitch) * this.camDist;
      const camZ = p.z + Math.cos(this.camYaw) * Math.cos(this.camPitch) * this.camDist;
      const minCamY = (camZ < 26.5 ? 0.65 : getTerrainHeight(camX, camZ) + 0.7);
      this.camera.position.lerp(new THREE.Vector3(camX, Math.max(minCamY, camY), camZ), Math.min(1, dt * 8.5));
      this.camera.lookAt(p.x, p.y + 1.85, p.z);
    }

    this.hud.updateCoords(p.x, p.z, this.zone);
  }

  _loop() {
    requestAnimationFrame(() => this._loop());
    // Pause heavy 3D Town rendering while the full-screen LINK START sequence runs (prevents dual-WebGL GPU contention!)
    if (this._contextLost || this.mode === 'linking') return;
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const t = this.clock.getElapsedTime();

    this.windTimeUniform.value = t;
    this.skyUniforms.uTime.value = t;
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
    if (this.scoutGlbRig && this.scoutGlbRig.updatePose) {
      this.scoutGlbRig.updatePose({ speed: 0, time: t + 2.7, combatReady: false });
    }

    // Animate Episode 1 Launch-Day Fellow Player Blue Teleport Pillars
    if (this._arrivalBeams) {
      for (const b of this._arrivalBeams) {
        b.life += dt;
        const cycle = b.life % 13.5;
        if (b.life > 0 && cycle < 2.2) {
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
      const sway = Math.sin(t * 0.18) * 9.8;
      const dolly = Math.cos(t * 0.14) * 1.8;
      this.camera.position.set(sway, 3.8 + Math.sin(t * 0.15) * 0.55, 20.2 + dolly);
      this.camera.lookAt(0, 14.8, -28);
    } else if (this.mode === 'explore') {
      this._updateExplore(dt);
    }

    if (this.cinemaPipeline) {
      try {
        this.cinemaPipeline.render(this.scene);
      } catch {
        this.cinemaPipeline = null;
        this.renderer.render(this.scene, this.camera);
      }
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }
}
