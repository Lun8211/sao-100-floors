/**
 * SAO 100 Floors — Floor 015 Playable 3D Boss Vertical Slice Engine
 * Encounter: Crassus the Tide-Breaker (斷潮重螯・克萊斯)
 * Arena: Sunken Sluice Chamber (沉潮海蝕石閘廳 · Ø 64m × H 30m)
 *
 * Canon Mechanics (100% Magic-Free Physical Combat):
 * - Zero binary duplication: reuses ../floor-001/models/*.glb & ../floor-001/textures/pbr/*
 * - 5 HP Bars (5,000 HP) + Breakable Crystal Salt Chest Armor (Blunt/Skill shred)
 * - 3 Dynamic Water-Level Phases:
 *     Phase 1 (100%-60%, Water 0.2m): Low-tide salt crust -> wet salt mud craters; lure charge into salt pillar for 2.5s stun
 *     Phase 2 (60%-25%, Water 0.9m, 6s flood): Knee-deep seawater drag (-6% Brine-Mist Coat vs -25% Heavy Plate); Wave Wall & Chain Spin
 *     Phase 3 (25%-0%, Water 4.2m, 8s climb): Retreat to +5.5m suspended cable platforms & bridges;
 *       Beta-vs-Release Twist "Pillar-Smash (斷柱撞擊)" collapses intact salt pillars & traps Crassus's claw for 3.2s (x1.95 Break!)
 * - Victory: Polygon Shatter, water drains 4.2m -> 0.0m, Floor 16 Azure Teleport Gate rises,
 *   saves progress matching systems/save-schema.json, awards LA Bonus "碎潮曲刃 (Tide-Cleaver Falchion)".
 */

import { WaterMotion } from './water-motion.js';
import { detail } from './interaction-sounds.js';
import { patchProgress } from './progress.js';
import { createCombatFeel, createWarnings, createAilments } from './combat-kit.js';
import { createBossMotion } from './boss-motion.js';
import { BOSS_MOVES, BOSS_SIZE, GROWN, HALL, crouch, pickString, strikeTime } from './boss-moves.js';
import { HERO_MOVES, hitsBetween, clipAt, chargeMult, dodgeWay } from './hero-moves.js';
import { createDynres, enabled as dynresOn } from '../../shared/dynres/dynres.js';
import { enhanceMult } from './world-crafts.js';
import { createFpsMeter } from '../../shared/fps-meter/fps-meter.js';
import { settleBossClear } from './boss-settlement.js';
import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { createAincradCinemaPipeline } from '../floor-001/aincrad-lighting.js';
import { Floor015AudioEngine } from './audio-engine.js';
import { loadSharedGlb } from './shared-rig-loader.js';
import { loadFloor15Kirito } from './hero-kirito-loader.js';
import { createFollowCamera } from '../../shared/camera/follow-camera.js';
import { createBossCameraState } from './boss-camera.js';
import { createBossAttackFx } from './attack-fx.js';
import { createBossWaves, hallWater, waveRise } from './boss-wave.js';
import { finish } from './surface-finish.js';
import { saltMantle } from './salt-mantle.js';
import { arcade, fitGate, saltPier, stamp } from './sluice-craft.js';
import { sight } from './sight.js';
import { createFloor15Stats } from './floor-systems.js';
import { loadFloor15Model, getFloor15ModelLoader } from './world-assets.js';
import { closeFiles } from './disc/files.js';
import './phone-lite.js'; // 手機上縮小模型貼圖

const SLIDE_SPEED = 22.5;  // m/s across the wet floor
const JUMP = { up: 7.4, fall: 22 }; // m/s off the ground, m/s² back down: 1.2 m high, two thirds of a second
const LOCK_DISTANCE = 8.6; // metres the lock-on camera stays behind the hero

const PBR_BASE = new URL('../floor-001/textures/pbr/', import.meta.url).href;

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
function buildNormalFromHeight(heightData, size, strength = 2.6) {
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const getH = (x, y) => heightData[((y + size) % size) * size + ((x + size) % size)];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = getH(x - 1, y - 1), t = getH(x, y - 1), tr = getH(x + 1, y - 1);
      const l = getH(x - 1, y), r = getH(x + 1, y);
      const bl = getH(x - 1, y + 1), b = getH(x, y + 1), br = getH(x + 1, y + 1);
      const dx = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dy = (bl + 2 * b + br) - (tl + 2 * t + tr);
      let nx = -dx * strength, ny = -dy * strength, nz = 1.0;
      const len = Math.hypot(nx, ny, nz);
      nx /= len; ny /= len; nz /= len;
      const idx = (y * size + x) * 4;
      d[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeSaltCrustFloorPBR() {
  const size = 512;
  const diffC = document.createElement('canvas');
  diffC.width = size; diffC.height = size;
  const dCtx = diffC.getContext('2d');

  const roughC = document.createElement('canvas');
  roughC.width = size; roughC.height = size;
  const rCtx = roughC.getContext('2d');

  // Wet basalt & dark brine-mud foundation (#202630)
  dCtx.fillStyle = '#242b34';
  dCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#5a5a5a';
  rCtx.fillRect(0, 0, size, size);

  // Basalt stone slabs beneath salt crust
  const step = 64;
  for (let r = 0; r < size / step; r++) {
    const off = (r % 2) * (step / 2);
    for (let c = -1; c <= size / step; c++) {
      const bx = c * step + off;
      const by = r * step;
      const v = 38 + ((r * 31 + c * 59) % 18);
      dCtx.fillStyle = `rgb(${v}, ${v + 5}, ${v + 12})`;
      dCtx.fillRect(bx + 2, by + 2, step - 4, step - 4);
    }
  }

  // Crystalline salt-crust patches (#DDD8CE) over the basalt floor
  for (let i = 0; i < 48; i++) {
    const cx = ((i * 97) % size);
    const cy = ((i * 151 + 43) % size);
    const rad = 10 + (i % 5) * 7;
    const g = dCtx.createRadialGradient(cx, cy, 4, cx, cy, rad);
    g.addColorStop(0, 'rgba(221, 216, 206, 0.25)');
    g.addColorStop(0.55, 'rgba(206, 204, 196, 0.18)');
    g.addColorStop(1, 'rgba(180, 185, 190, 0)');
    dCtx.fillStyle = g;
    dCtx.beginPath();
    dCtx.arc(cx, cy, rad, 0, Math.PI * 2);
    dCtx.fill();

    const rg = rCtx.createRadialGradient(cx, cy, 4, cx, cy, rad);
    rg.addColorStop(0, 'rgba(215, 215, 215, 0.85)');
    rg.addColorStop(1, 'rgba(70, 70, 70, 0)');
    rCtx.fillStyle = rg;
    rCtx.beginPath();
    rCtx.arc(cx, cy, rad, 0, Math.PI * 2);
    rCtx.fill();
  }

  // Sparkling salt grain speckles
  for (let k = 0; k < 650; k++) {
    const px = (k * 73) % size;
    const py = (k * 139 + 19) % size;
    dCtx.fillStyle = k % 3 === 0 ? 'rgba(244, 240, 232, 0.48)' : 'rgba(14, 19, 26, 0.25)';
    dCtx.fillRect(px, py, 2, 2);
  }

  const grain = dCtx.getImageData(0, 0, size, size);
  const dImg = grain.data;
  for (let i = 0; i < size * size; i++) {
    const v = Math.sin(i * 71.31) * 12684.79;
    const lift = (v - Math.floor(v) - 0.36) * 23;
    for (let k = 0; k < 3; k++) dImg[4*i+k] += lift;
  }
  dCtx.putImageData(grain, 0, 0);
  const height = new Float32Array(size * size);
  for (let i = 0; i < size * size; i++) height[i] = dImg[i * 4] / 255;

  const map = new THREE.CanvasTexture(diffC);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(8, 8);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const roughnessMap = new THREE.CanvasTexture(roughC);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(8, 8);

  const normalMap = buildNormalFromHeight(height, size, 3.2);
  normalMap.repeat.set(8, 8);

  return { map, normalMap, roughnessMap };
}

function makeSaltCrystalPBR() {
  const size = 256;
  const diffC = document.createElement('canvas');
  diffC.width = size; diffC.height = size;
  const ctx = diffC.getContext('2d');
  // Stratified sea-salt mineral layers (#bfb9ac base with dark brine strata)
  ctx.fillStyle = '#b9b4a8';
  ctx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += 8) {
    const band = (Math.sin(y * 0.14) * 18) | 0;
    ctx.fillStyle = `rgb(${178 + band}, ${174 + band}, ${164 + band})`;
    ctx.fillRect(0, y, size, 8);
  }
  // High-tide dark wet brine band near bottom half (visual 4.2m waterline clue!)
  const tideGrad = ctx.createLinearGradient(0, size * 0.45, 0, size);
  tideGrad.addColorStop(0, 'rgba(28, 44, 58, 0.0)');
  tideGrad.addColorStop(0.55, 'rgba(26, 42, 54, 0.45)');
  tideGrad.addColorStop(1, 'rgba(18, 28, 38, 0.72)');
  ctx.fillStyle = tideGrad;
  ctx.fillRect(0, size * 0.45, size, size * 0.55);

  // Sharp crystalline fracture lines & mineral flecks
  ctx.strokeStyle = 'rgba(42, 52, 62, 0.34)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 24; i++) {
    const x0 = (i * 43) % size;
    const y0 = (i * 67) % size;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x0 + ((i % 2 === 0 ? 1 : -1) * 28), y0 + 36);
    ctx.stroke();
  }
  for (let k = 0; k < 420; k++) {
    ctx.fillStyle = k % 3 === 0 ? 'rgba(235,232,224,0.38)' : 'rgba(34,42,52,0.22)';
    ctx.fillRect((k * 59) % size, (k * 97) % size, 1, 1);
  }

  // Cleaved facets break across the sediment lines instead of stretching the
  // same horizontal striations all the way around every column.
  const pixels = ctx.getImageData(0, 0, size, size);
  const dImg = pixels.data;
  const original = dImg.slice();
  for (let y=0; y<size; y++) for (let x=0; x<size; x++) {
    const bend = Math.sin(x*Math.PI/32)*3 + 7*Math.cos(x*Math.PI/64+y*0.041);
    const offset = Math.min(size-1,Math.max(0,Math.round(y+bend)));
    const edge = Math.sin(x*0.19 + y*0.014 + Math.sin(y*0.032));
    const shine = edge > 0.82 ? 15 : edge*8;
    for (let k=0;k<3;k++) dImg[4*(x+y*size)+k] = original[4*(x+offset*size)+k]+shine;
  }
  ctx.putImageData(pixels,0,0);
  const h = new Float32Array(size * size);
  for (let i = 0; i < size * size; i++) h[i] = dImg[i * 4] / 255;

  const map = new THREE.CanvasTexture(diffC);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const normalMap = buildNormalFromHeight(h, size, 1.5);
  return { map, normalMap };
}

function makeTidalCompassTexture() {
  const size = 1024;
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d');
  const cx = size / 2, cy = size / 2;
  ctx.clearRect(0, 0, size, size);

  // Bronze & salt-white tidal depth rings (16m tide line highlighted!)
  ctx.strokeStyle = 'rgba(212, 180, 124, 0.72)';
  [468, 452, 340, 326, 200, 96].forEach((r, idx) => {
    ctx.lineWidth = idx === 2 ? 5 : (idx % 2 === 0 ? 3 : 1.5);
    ctx.strokeStyle = idx === 2 ? 'rgba(232, 242, 248, 0.78)' : 'rgba(184, 154, 102, 0.62)';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  });

  // Tidal gauge spokes
  ctx.strokeStyle = 'rgba(184, 154, 102, 0.48)';
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    ctx.lineWidth = i % 4 === 0 ? 3 : 1.4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 195, cy + Math.sin(a) * 195);
    ctx.lineTo(cx + Math.cos(a) * 452, cy + Math.sin(a) * 452);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeGlowSpriteTex(inner, mid) {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, inner);
  g.addColorStop(0.38, mid);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/** Falling water: long uneven streaks that wrap around the jet and run down it. */
function makeTorrentTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#1c1c1c';
  g.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 150; i++) {
    const x = (i * 47) % 128, y = (i * 89) % 256, len = 50 + (i * 31) % 120, v = 60 + (i * 53) % 150;
    for (const top of [y, y - 256]) {
      const fade = g.createLinearGradient(0, top, 0, top + len);
      fade.addColorStop(0, `rgba(${v},${v},${v},0)`); fade.addColorStop(0.5, `rgba(${v},${v},${v},0.6)`); fade.addColorStop(1, `rgba(${v},${v},${v},0)`);
      g.fillStyle = fade;
      g.fillRect(x, top, 1 + (i % 3) * 1.5, len);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  return tex;
}

function createFjordChamberEnvMap(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envScene = new THREE.Scene();

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(26, 24, 16),
    new THREE.MeshBasicMaterial({ color: 0x16293d, side: THREE.BackSide })
  );
  envScene.add(dome);

  // Crisp 5500K coastal fjord daylight oculus overhead
  const skyOculus = new THREE.Mesh(
    new THREE.CircleGeometry(9.5, 24),
    new THREE.MeshBasicMaterial({ color: 0xbce6ff, side: THREE.DoubleSide })
  );
  skyOculus.position.set(0, 15, 0);
  skyOculus.rotation.x = Math.PI / 2;
  envScene.add(skyOculus);

  // Warm amber bronze-lantern reflection panels around perimeter walls
  const lanternMat = new THREE.MeshBasicMaterial({ color: 0xffa857 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const panel = new THREE.Mesh(new THREE.BoxGeometry(2.2, 3.0, 0.2), lanternMat);
    panel.position.set(Math.cos(a) * 15, 3.8, Math.sin(a) * 15);
    panel.lookAt(0, 3.8, 0);
    envScene.add(panel);
  }

  // Deep teal seawater bounce below
  const seaBounce = new THREE.Mesh(
    new THREE.CircleGeometry(14, 24),
    new THREE.MeshBasicMaterial({ color: 0x0f4c6e, side: THREE.DoubleSide })
  );
  seaBounce.position.set(0, -10, 0);
  seaBounce.rotation.x = -Math.PI / 2;
  envScene.add(seaBounce);

  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return rt.texture;
}

function loadSharedPbrSet(loader, prefix, repeatX = 1, repeatY = 1) {
  const wrap = (tex, isColor = false) => {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = 8;
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };
  return {
    map: wrap(loader.load(`${PBR_BASE}${prefix}_diff.webp`), true),
    normalMap: wrap(loader.load(`${PBR_BASE}${prefix}_nor.webp`), false),
    roughnessMap: wrap(loader.load(`${PBR_BASE}${prefix}_rough.webp`), false)
  };
}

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
function buildCrassusBossRig(ironPbr, saltPbr) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const carapaceMat = new THREE.MeshStandardMaterial({
    color: 0x26303c,
    map: ironPbr.map,
    normalMap: ironPbr.normalMap,
    normalScale: new THREE.Vector2(1.5, 1.5),
    roughnessMap: ironPbr.roughnessMap,
    roughness: 0.56,
    metalness: 0.48
  });
  const bronzeTrimMat = new THREE.MeshStandardMaterial({
    color: 0x705838,
    map: ironPbr.map,
    normalMap: ironPbr.normalMap,
    roughnessMap: ironPbr.roughnessMap,
    roughness: 0.40,
    metalness: 0.80
  });
  const darkJointMat = new THREE.MeshStandardMaterial({
    color: 0x161b22,
    roughness: 0.64,
    metalness: 0.36
  });
  const bellyWeakMat = new THREE.MeshStandardMaterial({
    color: 0x6e1a26,
    roughness: 0.48,
    metalness: 0.14,
    emissive: 0x6b121e,
    emissiveIntensity: 0.18
  });
  const saltMat = new THREE.MeshStandardMaterial({
    color: 0xc8c3b8,
    map: saltPbr.map,
    normalMap: saltPbr.normalMap,
    normalScale: new THREE.Vector2(1.6, 1.6),
    roughness: 0.68,
    metalness: 0.06
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0xffa63d,
    emissive: 0xff5a1f,
    emissiveIntensity: 2.2,
    roughness: 0.18
  });
  const sawToothMat = new THREE.MeshStandardMaterial({
    color: 0xb8c6d6,
    roughness: 0.24,
    metalness: 0.90
  });

  // Main domed sea-rock crustacean carapace (width ~4.8m, length ~6.4m)
  finish(carapaceMat, 'shell');
  const mainShell = new THREE.Mesh(new THREE.DodecahedronGeometry(2.55, 2), carapaceMat);
  mainShell.scale.set(1.08, 0.64, 1.28);
  mainShell.position.set(0, 2.35, -0.3);
  mainShell.castShadow = true;
  mainShell.receiveShadow = true;
  body.add(mainShell);

  // Layered dorsal ridge armor plates with oxidized bronze borders
  for (let i = 0; i < 4; i++) {
    const ridge = new THREE.Mesh(new THREE.CylinderGeometry(1.75 - i * 0.24, 2.05 - i * 0.26, 0.38, 7), carapaceMat);
    ridge.scale.set(1.15, 1, 0.72);
    ridge.position.set(0, 3.35 - i * 0.24, -0.95 - i * 0.72);
    ridge.rotation.x = -0.22 - i * 0.06;
    ridge.castShadow = true;
    body.add(ridge);

    const trim = new THREE.Mesh(new THREE.TorusGeometry(1.72 - i * 0.23, 0.055, 6, 12, Math.PI), bronzeTrimMat);
    trim.position.set(0, 3.42 - i * 0.24, -0.82 - i * 0.72);
    trim.rotation.x = Math.PI * 0.55;
    body.add(trim);
  }

  // Vulnerable crimson abdominal / dorsal seam core (tucked beneath chest plates until salt armor shatters!)
  const weakBelly = new THREE.Mesh(new THREE.SphereGeometry(1.25, 16, 12), bellyWeakMat);
  weakBelly.scale.set(1.02, 0.54, 0.96);
  weakBelly.position.set(0, 1.78, 1.15);
  body.add(weakBelly);

  const dorsalSeam = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.24, 2.0), bellyWeakMat);
  dorsalSeam.position.set(0, 3.48, -0.15);
  body.add(dorsalSeam);

  // Sculpted armored brow, mandibles & twin glowing eyestalks
  const brow = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.55, 0.72, 6), carapaceMat);
  brow.scale.set(1.25, 1, 0.78);
  brow.position.set(0, 2.52, 2.05);
  brow.rotation.x = 0.24;
  brow.castShadow = true;
  body.add(brow);

  const eyeStalks = [];
  [-0.78, 0.78].forEach((x) => {
    const stalk = new THREE.Group();
    stalk.position.set(x, 2.84, 2.38);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.62, 8), darkJointMat);
    stem.position.y = 0.28;
    stem.rotation.z = x > 0 ? -0.25 : 0.25;
    stalk.add(stem);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), eyeMat);
    orb.position.set(x > 0 ? 0.08 : -0.08, 0.60, 0.06);
    stalk.add(orb);
    body.add(stalk);
    eyeStalks.push(stalk);
  });

  // Mandibles
  [-0.45, 0.45].forEach((x) => {
    const mand = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.92, 6), bronzeTrimMat);
    mand.position.set(x, 1.88, 2.48);
    mand.rotation.set(Math.PI * 0.68, 0, x > 0 ? 0.32 : -0.32);
    body.add(mand);
  });

  // Breakable Rough Crystal Salt Chest & Shoulder Armor Plates (9 faceted clusters)
  const saltPlates = [];
  const plateSpecs = [
    { pos: [0, 1.98, 2.28], scale: [1.32, 0.88, 0.56], rot: [0.22, 0, 0] },
    { pos: [-1.12, 2.12, 1.96], scale: [0.85, 0.74, 0.52], rot: [0.15, -0.45, 0.2] },
    { pos: [1.12, 2.12, 1.96], scale: [0.85, 0.74, 0.52], rot: [0.15, 0.45, -0.2] },
    { pos: [0, 3.55, 0.82], scale: [1.15, 0.58, 0.88], rot: [-0.15, 0, 0] },
    { pos: [-1.52, 3.08, 0.55], scale: [0.92, 0.68, 0.82], rot: [0.1, -0.35, 0.4] },
    { pos: [1.52, 3.08, 0.55], scale: [0.92, 0.68, 0.82], rot: [0.1, 0.35, -0.4] },
    { pos: [-0.72, 1.56, 2.18], scale: [0.68, 0.52, 0.45], rot: [0.35, -0.25, 0] },
    { pos: [0.72, 1.56, 2.18], scale: [0.68, 0.52, 0.45], rot: [0.35, 0.25, 0] },
    { pos: [0, 3.76, -0.35], scale: [1.28, 0.54, 0.96], rot: [-0.25, 0, 0] }
  ];
  for (const sp of plateSpecs) {
    const cluster = new THREE.Mesh(new THREE.DodecahedronGeometry(0.72, 0), saltMat);
    cluster.position.set(...sp.pos);
    cluster.scale.set(...sp.scale);
    cluster.rotation.set(...sp.rot);
    cluster.castShadow = true;
    body.add(cluster);
    saltPlates.push(cluster);
  }

  // ASYMMETRIC RIGHT CLAW: Sculpted Organic Crusher Hammer Claw (破閘重錘螯, on -X)
  const rightClaw = new THREE.Group();
  rightClaw.position.set(-2.25, 2.25, 1.35);
  body.add(rightClaw);

  const rUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.56, 1.85, 9), carapaceMat);
  rUpper.position.set(-0.62, 0.12, 0.85);
  rUpper.rotation.set(Math.PI * 0.36, 0, 0.46);
  rUpper.castShadow = true;
  rightClaw.add(rUpper);

  const rHammerGroup = new THREE.Group();
  rHammerGroup.position.set(-1.12, 0.08, 1.98);
  rightClaw.add(rHammerGroup);

  // Heavy curved carapace hammer-pincer dome
  const rPincerMain = new THREE.Mesh(new THREE.DodecahedronGeometry(1.18, 1), carapaceMat);
  rPincerMain.scale.set(0.92, 0.98, 1.68);
  rPincerMain.position.set(0, 0.15, 1.05);
  rPincerMain.castShadow = true;
  rHammerGroup.add(rPincerMain);

  // Sculpted oxidized-bronze & steel-ore blunt impact crown (organic bevel, not a box!)
  const rImpactCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.96, 0.95, 7), bronzeTrimMat);
  rImpactCrown.rotation.x = Math.PI * 0.5;
  rImpactCrown.position.set(0, 0.06, 2.38);
  rImpactCrown.castShadow = true;
  rHammerGroup.add(rImpactCrown);

  stamp(rHammerGroup, new THREE.DodecahedronGeometry(0.28, 0), sawToothMat,
    Array.from({length:5}, (_,k) => {
      const a = -0.9 + k*0.45;
      return new THREE.Matrix4().makeTranslation(Math.sin(a)*0.72,Math.cos(a)*0.62,2.75);
    }));

  const rSaltCap = new THREE.Mesh(new THREE.DodecahedronGeometry(0.84, 0), saltMat);
  rSaltCap.scale.set(1.05, 0.56, 1.28);
  rSaltCap.position.set(-0.22, 0.92, 1.15);
  rHammerGroup.add(rSaltCap);

  const rLowerJaw = new THREE.Mesh(new THREE.ConeGeometry(0.46, 1.85, 6), darkJointMat);
  rLowerJaw.rotation.x = Math.PI * 0.54;
  rLowerJaw.position.set(0.32, -0.58, 1.72);
  rHammerGroup.add(rLowerJaw);

  // ASYMMETRIC LEFT CLAW: Elongated Saw-Tooth Cable-Cutter Claw (斷索鋸齒螯, on +X)
  const leftClaw = new THREE.Group();
  leftClaw.position.set(2.15, 2.28, 1.25);
  body.add(leftClaw);

  const lUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.44, 2.05, 9), carapaceMat);
  lUpper.position.set(0.68, 0.12, 0.92);
  lUpper.rotation.set(Math.PI * 0.38, 0, -0.42);
  lUpper.castShadow = true;
  leftClaw.add(lUpper);

  const lSawGroup = new THREE.Group();
  lSawGroup.position.set(1.18, 0.08, 2.08);
  leftClaw.add(lSawGroup);

  const lOuterBlade = new THREE.Mesh(new THREE.ConeGeometry(0.54, 3.35, 6), carapaceMat);
  lOuterBlade.scale.set(0.55, 1.0, 1.0);
  lOuterBlade.rotation.x = Math.PI * 0.50;
  lOuterBlade.rotation.z = 0.12;
  lOuterBlade.position.set(0.18, 0.16, 1.55);
  lOuterBlade.castShadow = true;
  lSawGroup.add(lOuterBlade);

  const lInnerBlade = new THREE.Mesh(new THREE.ConeGeometry(0.34, 2.55, 6), darkJointMat);
  lInnerBlade.rotation.x = Math.PI * 0.54;
  lInnerBlade.rotation.z = -0.18;
  lInnerBlade.position.set(-0.34, -0.12, 1.28);
  lSawGroup.add(lInnerBlade);

  stamp(lSawGroup, new THREE.ConeGeometry(0.11,0.38,4), sawToothMat,
    Array.from({length:6}, (_,k) => new THREE.Matrix4().makeRotationZ(Math.PI/2)
      .setPosition(-0.08,0.06,0.45+k*0.42)));

  // DRAGGING BROKEN BRONZE SLUICE CHAIN anchored to right dorsal carapace
  const chainGroup = new THREE.Group();
  chainGroup.position.set(-1.35, 2.85, -1.55);
  body.add(chainGroup);
  // Keep articulated transforms independent, but submit all eight legs
  // in three batches and the eleven links in one.
  const links = Array.from({length:11}, (_,i) => new THREE.Matrix4()
    .makeRotationFromEuler(new THREE.Euler(i%2 ? Math.PI/2 : .35,.2,.15))
    .setPosition(-i*.15,-i*.24,-i*.44));
  const chain = stamp(chainGroup,new THREE.TorusGeometry(.30,.085,7,12),bronzeTrimMat,links,true);
  const hips = [];
  for (const side of [-1,1]) for (let idx=0;idx<4;idx++) {
    hips.push({side,idx,
      base:new THREE.Vector3(side*2,1.75,.95-idx*1.05),
      femur:new THREE.Matrix4().makeRotationZ(-side*1.02).setPosition(side*.85,.42,0),
      knee:new THREE.Matrix4().makeTranslation(side*1.72,.84,0),
      tibia:new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(Math.PI,0,side*.22))
        .setPosition(side*2.02,-.45,0)});
  }
  const limbs = {
    femur:stamp(body,new THREE.CylinderGeometry(.22,.28,2.05,7),carapaceMat,hips.map(h=>h.femur),true),
    knee:stamp(body,new THREE.SphereGeometry(.28,8,7),bronzeTrimMat,hips.map(h=>h.knee)),
    tibia:stamp(body,new THREE.ConeGeometry(.25,2.65,7),darkJointMat,hips.map(h=>h.tibia),true)
  };
  const joint = new THREE.Matrix4(), part = new THREE.Matrix4(), rotation = new THREE.Euler();
  const pieces = Object.entries(limbs);
  for (const batch of [chain,...Object.values(limbs)]) {
    batch.frustumCulled = false;
    batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }
  function scuttle(time, stalking, fast) {
    const freq = stalking ? (fast ? 7.5 : 5.6) : 1.8;
    hips.forEach(({side,idx,base},i) => {
      const wave = Math.sin(time*freq+idx*1.4+(side>0?0:Math.PI));
      rotation.set(0,wave*(stalking ? .24 : .05),Math.max(0,wave)*(stalking ? .16 : .03)*side);
      joint.makeRotationFromEuler(rotation).setPosition(base);
      for (const [name,batch] of pieces) batch.setMatrixAt(i,part.multiplyMatrices(joint,hips[i][name]));
    });
    for (const [,batch] of pieces) batch.instanceMatrix.needsUpdate = true;
    links.forEach((m,i) => {
      rotation.set(i%2 ? Math.PI/2 : .35,Math.sin(time*3.4-i*.4)*.22,.15);
      chain.setMatrixAt(i,m.makeRotationFromEuler(rotation).setPosition(-i*.15,-i*.24,-i*.44));
    });
    chain.instanceMatrix.needsUpdate = true;
  }
  scuttle(0,false,false);

  return {
    root,
    body,
    rightClaw,
    leftClaw,
    chainGroup,
    scuttle,
    eyeStalks,
    eyeMat,
    bellyWeakMat,
    saltPlates,
    rSaltCap
  };
}

/* =========================================================
 * MAIN FLOOR 015 3D BOSS ENGINE
 * ========================================================= */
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
    this.platformElevation = 5.5;
    this.clock = new THREE.Clock();
    this.elapsedFight = 0;
    this.hitstopTimer = 0;
    this.feel = createCombatFeel({ limits: { move: 0.3, roll: 0.024, decay: 1.5 } });

    // Water & flood state
    this.waterLevel = 0.2;
    this.targetWaterLevel = 0.2;
    this.floodTimer = 0;
    this.climbCountdown = 0;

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
    this.bossCam = createBossCameraState({ arenaRadius: this.arenaRadius, maxCamY: HALL.height - 4.5, lockDist: LOCK_DISTANCE, liftDist: 12.5 });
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
    this._lastHudMood = null;
    this._tmpProj = new THREE.Vector3();
    this._tmpCamFwd = new THREE.Vector3();
    this._tmpCamRight = new THREE.Vector3();
    this._tmpDesiredPos = new THREE.Vector3();
    this._tmpDesiredLook = new THREE.Vector3();
    this._sparkGeo = new THREE.OctahedronGeometry(0.085, 0);
    this._sparkMats = new Map();
    this._shockGeo = new THREE.RingGeometry(0.6, 1.25, 36);
    this._mudGeo = new THREE.CircleGeometry(3.4, 24);
    this._mudMat = new THREE.MeshStandardMaterial({ color: 0x131920, roughness: 0.22, metalness: 0.3, transparent: true, opacity: 0.86 });
    this._shardGeo = new THREE.TetrahedronGeometry(0.24, 0);
    this._saltChunkGeo = new THREE.OctahedronGeometry(0.65, 0);
    this._saltChunkMat = new THREE.MeshStandardMaterial({ color: 0xe6e1d7, roughness: 0.35 });

    this.pillars = [];
    this.bridges = [];
    this.mudPatches = [];
    this.sparks = [];
    this.shockwaves = [];
    this.waveWalls = [];
    this.thrownProps = [];
    this.shatterShards = [];
    this.saltShots = [];
    this._lookAt = new THREE.Vector3();
    this.waterJets = [];
    this.climbBeacons = [];
    this.lanternLights = [];

    this._initRenderer();
    this._initScene();
    this._initArena();
    this._initEntities();
    this._initVfx();
    this._bindInput();
    this.setQuality(this.qualityMode, true);
    this._resetState();
    this._loadSharedCharacterGlbs();

    window.__f015Game = this;
    this._loop();
  }

  _initRenderer() {
    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        antialias: true,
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
    const dpr = window.devicePixelRatio || 1;
    if (mode === 'cinema') {
      this.pixelRatio = Math.min(dpr, 1.5);
      this.renderer.shadowMap.enabled = true;
      this.useCinemaPipeline = !!this.cinemaPipeline;
    } else if (mode === 'balanced') {
      this.pixelRatio = Math.min(dpr, 1.25);
      this.renderer.shadowMap.enabled = true;
      this.useCinemaPipeline = false;
    } else {
      this.pixelRatio = Math.min(dpr, 1.0);
      this.renderer.shadowMap.enabled = false;
      this.useCinemaPipeline = false;
    }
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
    else if (kind === 'climb') this._tryQuickClimb(true);
    else if (kind === 'switch') this._triggerSwitch();
    else if (kind === 'crystal') this._useCrystal();
  }

  _initScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b1520);
    this.scene.fog = new THREE.FogExp2(0x122230, 0.0155);

    // Instant procedural fjord skylight PMREM + async Poly Haven HDR upgrade
    this.scene.environment = createFjordChamberEnvMap(this.renderer);
    try {
      const rgbe = new RGBELoader();
      rgbe.load(`${PBR_BASE}aincrad_sky_1k.hdr`, (hdrTex) => {
        const pmrem = new THREE.PMREMGenerator(this.renderer);
        const envRT = pmrem.fromEquirectangular(hdrTex);
        this.scene.environment = envRT.texture;
        hdrTex.dispose();
        pmrem.dispose();
      });
    } catch {}

    this.camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.1, 170);
    this.camera.position.set(0, 4.2, 21.5);
    this.camLook = new THREE.Vector3(0, 2.8, -5.0);

    // Official 4x MSAA Depth-Aware Contact AO + Linear Bloom Cinema Pipeline (MIT)
    this.cinemaPipeline = createAincradCinemaPipeline(this.renderer, this.camera);
    this.cinemaPipeline?.setMood('afternoon');

    // Cool coastal fjord skylight + deep sea bounce hemisphere
    const hemi = new THREE.HemisphereLight(0xc4def1, 0x766258, 1.22);
    this.scene.add(hemi);

    // 5500K crisp daylight pouring from the skylight oculus
    const sunKey = new THREE.DirectionalLight(0xffebce, 2.76);
    sunKey.position.set(12, 34, 14.5);
    sunKey.castShadow = true;
    sunKey.shadow.mapSize.set(2048, 2048);
    sunKey.shadow.camera.near = 2;
    sunKey.shadow.camera.far = 85;
    sunKey.shadow.camera.left = -34;
    sunKey.shadow.camera.right = 34;
    sunKey.shadow.camera.top = 34;
    sunKey.shadow.camera.bottom = -34;
    sunKey.shadow.bias = -0.0005;
    this.scene.add(sunKey);

    // Dramatic rim highlight from northern sluice skylight gap
    const rim = new THREE.DirectionalLight(0x86cfed, 1.72);
    rim.position.set(-13, 18, -29);
    this.scene.add(rim);

    window.addEventListener('resize', () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this._applySize();
    });
  }

  _initArena() {
    const texLoader = new THREE.TextureLoader();
    const stonePbr = loadSharedPbrSet(texLoader, 'castle_stone', 16, 5);
    const ironPbr = loadSharedPbrSet(texLoader, 'dark_iron', 4, 4);
    const woodPbr = loadSharedPbrSet(texLoader, 'oak_wood', 3, 1.5);
    const cobblePbr = loadSharedPbrSet(texLoader, 'cobble', 8, 8);
    const saltPbr = makeSaltCrystalPBR();
    this._ironPbr = ironPbr;
    this._saltPbr = saltPbr;

    // 1. Salt-Crusted Basalt Chamber Floor
    const saltFloorPbr = makeSaltCrustFloorPBR();
    const floorMat = new THREE.MeshStandardMaterial({
      map: saltFloorPbr.map,
      normalMap: saltFloorPbr.normalMap,
      normalScale: new THREE.Vector2(1.1, 1.1),
      roughnessMap: saltFloorPbr.roughnessMap,
      roughness: 0.97,
      metalness: 0.04
    });
    const floor = new THREE.Mesh(new THREE.CircleGeometry(HALL.radius + 0.6, 72), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Engraved bronze tidal depth rings & 16m tide-line marker
    const tideMedallion = new THREE.Mesh(
      new THREE.PlaneGeometry(48, 48),
      new THREE.MeshStandardMaterial({
        map: makeTidalCompassTexture(),
        transparent: true,
        opacity: 0.52,
        roughness: 0.35,
        metalness: 0.72,
        depthWrite: false
      })
    );
    tideMedallion.rotation.x = -Math.PI / 2;
    tideMedallion.position.y = 0.015;
    this.scene.add(tideMedallion);

    // 2. Circular Sea-Eroded Basalt Walls
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x3b4450,
      map: stonePbr.map,
      normalMap: stonePbr.normalMap,
      roughnessMap: stonePbr.roughnessMap,
      roughness: 0.86,
      metalness: 0.12,
      side: THREE.BackSide
    });
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(HALL.radius + 0.2, HALL.radius + 0.4, HALL.height, 60, 1, true), wallMat);
    wall.position.y = HALL.height / 2;
    wall.receiveShadow = true;
    this.scene.add(wall);

    // Overhead Oculus Dome Ring + Visible Floor 16 Steel Girder Underside (20% Steel Visibility)
    const ironMat = new THREE.MeshStandardMaterial({
      color: 0x8a929b,
      map: ironPbr.map,
      normalMap: ironPbr.normalMap,
      roughnessMap: ironPbr.roughnessMap,
      roughness: 0.45,
      metalness: 0.82
    });
    const bronzeMat = new THREE.MeshStandardMaterial({
      color: 0xc29258,
      map: ironPbr.map,
      normalMap: ironPbr.normalMap,
      normalScale: new THREE.Vector2(1.4, 1.4),
      roughnessMap: ironPbr.roughnessMap,
      roughness: 0.44,
      metalness: 0.80
    });
    const oculusRim = new THREE.Mesh(new THREE.TorusGeometry(24.6, 7.7, 12, 60), wallMat);
    oculusRim.rotation.x = Math.PI / 2;
    oculusRim.position.y = HALL.height + 0.6;
    this.scene.add(oculusRim);

    const steelRing = new THREE.Mesh(new THREE.TorusGeometry(17.3, 0.7, 8, 48), ironMat);
    steelRing.rotation.x = Math.PI / 2;
    steelRing.position.y = HALL.height - 0.3;
    this.scene.add(steelRing);

    arcade(this.scene, wallMat, ironMat, bronzeMat);

    // Grazing amber key across the floodgate, warm against the open skylight.
    const gateLight = new THREE.PointLight(0xffaf62,275,24,1.55);
    gateLight.position.set(0,16,-21);
    this.scene.add(gateLight);

    // 12 Vertical Riveted Steel Structural Trusses & Warm Anti-Rust Harbor Lanterns
    const glowTex = makeGlowSpriteTex('rgba(255, 224, 150, 0.95)', 'rgba(240, 145, 50, 0.42)');
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      // Warm amber bronze oil lantern hanging above the +5.5m walkway
      if (i % 2 === 1) {
        const lx = Math.sin(a) * (HALL.radius - 2.2);
        const lz = Math.cos(a) * (HALL.radius - 2.2);
        const cage = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.62, 6), bronzeMat);
        cage.position.set(lx, 8.6, lz);
        this.scene.add(cage);

        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
          map: glowTex,
          color: 0xffb35c,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        }));
        sprite.position.set(lx, 8.5, lz);
        sprite.scale.set(2.2, 2.2, 1);
        this.scene.add(sprite);

        if (i === 1 || i === 5 || i === 7 || i === 11) {
          const pl = new THREE.PointLight(0xffa64d, 54, 30, 1.4);
          pl.position.set(lx * 0.92, 8.3, lz * 0.92);
          this.scene.add(pl);
          this.lanternLights.push({ light: pl, phase: i * 1.1 });
        }
      }
    }

    // Volumetric Fjord Sunlight Shaft pouring from the ceiling oculus
    const shaftMat = new THREE.MeshBasicMaterial({
      color: 0x8ed6f8,
      transparent: true,
      opacity: 0.065,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(12.6, 22, HALL.height, 28, 1, true), shaftMat);
    shaft.position.set(1.6, HALL.height / 2, -2);
    shaft.rotation.z = -0.07;
    this.scene.add(shaft);

    // 3. NORTH WALL MONUMENTAL BRONZE-STEEL SLUICE GATE
    this.sluiceGroup = new THREE.Group();
    this.sluiceGroup.position.set(0, 0, 1.9 - HALL.radius);
    this.sluiceGroup.scale.setScalar(1.25);
    this.scene.add(this.sluiceGroup);

    const frameMat = ironMat;
    [-6.5, 6.5].forEach((x) => {
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(1.9, 17.2, 2.4), frameMat);
      pylon.position.set(x, 8.6, 0);
      pylon.castShadow = true;
      this.sluiceGroup.add(pylon);
    });
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(15.2, 2.2, 2.6), frameMat);
    lintel.position.set(0, 16.5, 0);
    this.sluiceGroup.add(lintel);

    // Twin bronze-steel sluice gate doors with horizontal riveted reinforcement ribs
    this.sluiceLeftDoor = new THREE.Group();
    this.sluiceLeftDoor.position.set(-2.9, 7.6, -0.2);
    const leftLeaf = new THREE.Mesh(new THREE.BoxGeometry(5.6, 15.2, 0.9), bronzeMat);
    this.sluiceLeftDoor.add(leftLeaf);
    this.sluiceGroup.add(this.sluiceLeftDoor);

    this.sluiceRightDoor = new THREE.Group();
    this.sluiceRightDoor.position.set(2.9, 7.6, -0.2);
    const rightLeaf = new THREE.Mesh(new THREE.BoxGeometry(5.6, 15.2, 0.9), bronzeMat);
    this.sluiceRightDoor.add(rightLeaf);
    this.sluiceGroup.add(this.sluiceRightDoor);

    // Giant sluice counterweight gear wheels
    this.sluiceGears = [];
    [-4.8, 4.8].forEach((x) => {
      const gear = new THREE.Mesh(new THREE.TorusGeometry(1.65, 0.24, 8, 16), ironMat);
      gear.position.set(x, 14.5, 1.05);
      this.sluiceGroup.add(gear);
      this.sluiceGears.push(gear);
    });

    fitGate(this, ironMat, bronzeMat);

    // Twin red-copper tidal warning lamps on the sluice frame
    this.sluiceAlarmMat = new THREE.MeshStandardMaterial({
      color: 0xd49a4c,
      emissive: 0xd4822a,
      emissiveIntensity: 1.2
    });
    [-6.5, 6.5].forEach((x) => {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), this.sluiceAlarmMat);
      lamp.position.set(x, 11.2, 1.35);
      this.sluiceGroup.add(lamp);
    });

    // Animated physical water-jet torrents pouring through breached sluice gate (P2 & P3)
    const jetMat = new THREE.MeshBasicMaterial({
      color: 0x9fd0e2,
      alphaMap: this._jetTex = makeTorrentTexture(),
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    [-3.4, 0, 3.4].forEach((x, idx) => {
      const jet = new THREE.Mesh(new THREE.CylinderGeometry(idx === 1 ? 1.8 : 1.05, idx === 1 ? 3.2 : 2.1, 12, 12, 1, true), jetMat.clone());
      jet.position.set(x, 4.8, 1.6);
      jet.rotation.x = 0.34;
      this.sluiceGroup.add(jet);
      this.waterJets.push(jet);
    });

    // 4. 4 BREAKABLE CRYSTAL SALT PILLARS (NW / NE / SW / SE)
    const saltPillarMat = new THREE.MeshStandardMaterial({
      color: 0xc2bdb2,
      map: saltPbr.map,
      normalMap: saltPbr.normalMap,
      normalScale: new THREE.Vector2(1.8, 1.8),
      roughness: 0.66,
      metalness: 0.08
    });
    // S21: whatever stands between the camera and the hero opens up. The walls and the big trusses share the iron
    // and the deck timber, so the thin parts get their own copies.
    sight.patch(saltPillarMat);
    const thinIron = sight.patch(ironMat.clone());
    const thinBronze = sight.patch(bronzeMat.clone());
    const rubbleMat = new THREE.MeshStandardMaterial({
      color: 0xbcb8ae,
      roughness: 0.65,
      metalness: 0.08
    });
    const pillarAngles = [
      { id: 'NW', angle: -Math.PI * 0.78 },
      { id: 'NE', angle: Math.PI * 0.78 },
      { id: 'SW', angle: -Math.PI * 0.28 },
      { id: 'SE', angle: Math.PI * 0.28 }
    ];
    for (const ps of pillarAngles) {
      const px = Math.sin(ps.angle) * HALL.pillars;
      const pz = Math.cos(ps.angle) * HALL.pillars;
      const group = new THREE.Group();
      group.position.set(px, 0, pz);
      group.scale.setScalar(HALL.pillarSize);
      this.scene.add(group);

      const intactMesh = new THREE.Group();
      // Main faceted crystal salt column (Ø 3.2m, H 6.2m)
      const core = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.68, 6.2, 7), sight.patch(saltPillarMat.clone()));
      core.position.y = 3.1;
      core.castShadow = true;
      core.receiveShadow = true;
      intactMesh.add(core);

      saltPier(intactMesh, saltPillarMat, this.pillars.length);

      // Timber/iron bridgehead cap at +5.8m linking toward the outer ring
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.6, 0.45, 8), thinIron);
      cap.position.y = 5.95;
      intactMesh.add(cap);
      group.add(intactMesh);

      // Glowing Phase-3 basal fracture warning ring (fair Beta-vs-Release foreshadowing!)
      const crackRing = new THREE.Mesh(
        new THREE.RingGeometry(1.72, 2.15, 24),
        new THREE.MeshBasicMaterial({ color: 0xf5ab35, transparent: true, opacity: 0.0, side: THREE.DoubleSide })
      );
      crackRing.rotation.x = -Math.PI / 2;
      crackRing.position.y = 4.35;
      group.add(crackRing);

      // Collapsed rubble mound (hidden until Crassus shatters the pillar!)
      const rubbleMesh = new THREE.Group();
      rubbleMesh.visible = false;
      for (let r = 0; r < 6; r++) {
        const chunk = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95 + (r % 3) * 0.25, 0), rubbleMat);
        chunk.position.set((Math.cos(r * 1.1)) * 1.2, 0.55 + (r % 2) * 0.4, Math.sin(r * 1.1) * 1.2);
        chunk.rotation.set(r, r * 0.7, 0.4);
        rubbleMesh.add(chunk);
      }
      group.add(rubbleMesh);

      this.pillars.push({
        id: ps.id,
        angle: ps.angle,
        x: px,
        z: pz,
        r: 1.72 * HALL.pillarSize,
        intact: true,
        cracked: false,
        shakeTimer: 0,
        group,
        intactMesh,
        rubbleMesh,
        crackRing
      });
    }

    // 5. SUSPENDED +5.5m PERIMETER CABLE PLATFORMS, BRIDGES & SOUTH ESCAPE STONE RAMP
    const deckMat = new THREE.MeshStandardMaterial({
      color: 0x7c6750,
      map: woodPbr.map,
      normalMap: woodPbr.normalMap,
      roughnessMap: woodPbr.roughnessMap,
      roughness: 0.74,
      metalness: 0.12
    });
    const stoneStepMat = new THREE.MeshStandardMaterial({
      color: 0x454e59,
      map: cobblePbr.map,
      normalMap: cobblePbr.normalMap,
      roughness: 0.80,
      metalness: 0.14
    });

    // Build continuous elevated perimeter walkway & cable-suspended platform deck at y = +5.5m
    // (spanning North, West, East, and linking cleanly into the South Escape Stone Ramp!)
    const segCount = 32;
    const innerR = HALL.deckIn;
    const outerR = HALL.deckOut;
    const cableMat = sight.patch(new THREE.MeshStandardMaterial({ color: 0x627080, roughness: 0.35, metalness: 0.88 }));
    const rungMat = sight.patch(deckMat.clone());

    const posts = [], cables = [], decks = [], ramps = [];
    for (let i = 0; i < segCount; i++) {
      // Angle 0 = South (+Z), +/-PI = North (-Z)
      const a0 = -Math.PI + (i / segCount) * Math.PI * 2;
      const a1 = -Math.PI + ((i + 1) / segCount) * Math.PI * 2;
      const aMid = (a0 + a1) * 0.5;
      const absFromSouth = Math.abs(aMid); // 0 at South (+Z), PI at North (-Z)

      // Leave the very center of the South entry clear for the twin rising stone ramps (absFromSouth < 0.42 rad)
      if (absFromSouth < 0.38) continue;

      // Determine elevation: smooth rising stone ramps on South-West & South-East (0.38..0.82 rad), flat +5.5m elsewhere!
      let elev = this.platformElevation;
      let isRamp = false;
      if (absFromSouth < 0.84) {
        isRamp = true;
        const t = (absFromSouth - 0.38) / (0.84 - 0.38);
        elev = t * this.platformElevation;
      }

      const arcW = (outerR - innerR);
      const midR = (innerR + outerR) * 0.5;
      const segLen = midR * (a1 - a0) + 0.55;
      const cuttable = !isRamp && (Math.abs(absFromSouth-Math.PI*.5)<.18 || absFromSouth>Math.PI-.22);
      const transform = new THREE.Matrix4().makeRotationY(aMid)
        .setPosition(Math.sin(aMid)*midR,isRamp ? elev*.5 : elev-.22,Math.cos(aMid)*midR);
      const height = isRamp ? elev+.4 : .45;
      if (cuttable) {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(segLen,height,arcW),deckMat);
        mesh.applyMatrix4(transform);
        mesh.castShadow = mesh.receiveShadow = true;
        this.scene.add(mesh);
        this.bridges.push({angle:aMid,mesh,intact:true});
      } else {
        (isRamp ? ramps : decks).push(transform.scale(new THREE.Vector3(segLen,height,arcW)));
      }

      // Outer iron handrail posts & suspension cables anchoring to the chamber wall
      if (!isRamp && i % 2 === 0) {
        posts.push(new THREE.Matrix4().makeTranslation(
          Math.sin(aMid)*(innerR+0.18), elev+0.55, Math.cos(aMid)*(innerR+0.18)));
        // Diagonal suspension steel cable from inner edge up to chamber wall
        const pStart = new THREE.Vector3(Math.sin(aMid) * (innerR + 0.25), elev + 0.9, Math.cos(aMid) * (innerR + 0.25));
        const pEnd = new THREE.Vector3(Math.sin(aMid) * (HALL.radius - 0.5), 19.5, Math.cos(aMid) * (HALL.radius - 0.5));
        const dir = new THREE.Vector3().subVectors(pEnd, pStart);
        const len = dir.length();
        cables.push(new THREE.Matrix4().compose(pStart.clone().lerp(pEnd,0.5),
          new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),dir.normalize()),
          new THREE.Vector3(1,len,1)));
      }

    }
    stamp(this.scene,new THREE.BoxGeometry(),deckMat,decks,true);
    stamp(this.scene,new THREE.BoxGeometry(),stoneStepMat,ramps,true);
    stamp(this.scene, new THREE.CylinderGeometry(0.08,0.115,1.15,8), thinIron, posts);
    stamp(this.scene, new THREE.CylinderGeometry(0.052,0.052,1,6), cableMat, cables);

    // 4 Hanging Rope Ladders dropping from +5.5m platforms with glowing Phase-3 climb beacons!
    const ladderAngles = [-Math.PI * 0.68, Math.PI * 0.68, -Math.PI * 0.34, Math.PI * 0.34];
    for (const la of ladderAngles) {
      const lx = Math.sin(la) * (HALL.deckIn - 0.15);
      const lz = Math.cos(la) * (HALL.deckIn - 0.15);
      const ladGroup = new THREE.Group();
      ladGroup.position.set(lx, 0, lz);
      ladGroup.rotation.y = la;
      stamp(ladGroup, new THREE.CylinderGeometry(0.044, 0.044, 5.8, 7), thinBronze,
        [-0.42,0.42].map(x => new THREE.Matrix4().makeTranslation(x,2.9,0)));
      stamp(ladGroup, new THREE.BoxGeometry(0.94,0.085,0.12), rungMat,
        Array.from({ length: 9 }, (_,i) => new THREE.Matrix4().makeTranslation(0,0.5+i*0.55,0)));
      const beacon = new THREE.Mesh(
        new THREE.CylinderGeometry(0.55, 0.55, 6.2, 12, 1, true),
        new THREE.MeshBasicMaterial({ color: 0xf5ab35, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false })
      );
      beacon.position.y = 3.1;
      ladGroup.add(beacon);
      this.climbBeacons.push(beacon);
      this.scene.add(ladGroup);
    }

    // 6. GPU-SHADED ANIMATED TRANSLUCENT FJORD SEA WATER SURFACE (Zero CPU vertex loop!)
    const waterPlaneGeo = new THREE.PlaneGeometry(HALL.radius * 2 + 0.4, HALL.radius * 2 + 0.4, 96, 96);
    waterPlaneGeo.rotateX(-Math.PI / 2);
    const posAttr = waterPlaneGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vz = posAttr.getZ(i);
      const rr = Math.hypot(vx, vz);
      if (rr > HALL.radius) {
        posAttr.setX(i, (vx / rr) * HALL.radius);
        posAttr.setZ(i, (vz / rr) * HALL.radius);
      }
    }

    this.waterMat = hallWater(THREE);
    this.waterUniforms = this.waterMat.uniforms;
    this.waterMesh = new THREE.Mesh(waterPlaneGeo, this.waterMat);
    this.waterMesh.position.y = this.waterLevel;
    this.scene.add(this.waterMesh);

    // Foam shoreline collar around outer chamber wall
    this.foamRing = new THREE.Mesh(
      new THREE.RingGeometry(HALL.radius - 1.6, HALL.radius, 60),
      new THREE.MeshBasicMaterial({ color: 0xdff5ff, transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false })
    );
    this.foamRing.rotation.x = -Math.PI / 2;
    this.foamRing.position.y = this.waterLevel + 0.04;
    this.scene.add(this.foamRing);

    // 7. VICTORY FLOOR 16 AZURE TELEPORT GATE & SPIRAL STAIRWAY (hidden until victory)
    this.portalGroup = new THREE.Group();
    this.portalGroup.position.set(0, 0, 7.6 - HALL.radius);
    this.portalGroup.visible = false;

    const stairBase = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 4.1, 0.9, 16), stoneStepMat);
    stairBase.position.y = 0.45;
    this.portalGroup.add(stairBase);

    const archOuter = new THREE.Mesh(new THREE.TorusGeometry(2.55, 0.24, 12, 32, Math.PI), bronzeMat);
    archOuter.position.y = 2.6;
    this.portalGroup.add(archOuter);

    const portalCore = new THREE.Mesh(
      new THREE.CircleGeometry(2.45, 32),
      new THREE.MeshBasicMaterial({ color: 0x5fe2ff, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
    );
    portalCore.position.y = 3.2;
    this.portalGroup.add(portalCore);

    const portalLight = new THREE.PointLight(0x5fe2ff, 65, 20);
    portalLight.position.set(0, 3.4, 1.4);
    this.portalGroup.add(portalLight);
    this.scene.add(this.portalGroup);
  }

  _initEntities() {
    this.playerRig = buildFallbackHeroRig(0x161b26, 0x9fb8cc, WEAPONS[this.weaponKey], false);
    this.scene.add(this.playerRig.root);

    this.allyRig = buildFallbackHeroRig(0xf0ebe2, 0xc92a42, WEAPONS.rapier, true);
    this.scene.add(this.allyRig.root);

    this.bossRig = buildCrassusBossRig(this._ironPbr, this._saltPbr);
    for (const part of this.bossRig.root.children) { part.position.multiplyScalar(BOSS_SIZE); part.scale.multiplyScalar(BOSS_SIZE); }
    this.scene.add(this.bossRig.root);

    // S21 Register Boss & Salt Pillars as camera collision capsules
    this._bossCamBody = this.followCam.addBody({
      capsules: [{ a: [0, 1.0, -8], b: [0, 5.2 * BOSS_SIZE, -8], radius: 3.1 * BOSS_SIZE }]
    });
    for (const pil of this.pillars) {
      this.followCam.addBlocker({
        a: [pil.x, 0, pil.z],
        b: [pil.x, 12.0, pil.z],
        radius: 1.65 * HALL.pillarSize
      });
    }

    // Boss under-glow & ground pressure ring
    this.bossAuraLight = new THREE.PointLight(0x52c8e8, 50, 20, 1.5);
    this.bossAuraLight.position.set(0, 4, 0);
    this.bossRig.root.add(this.bossAuraLight);

    this.bossPressureRing = new THREE.Mesh(
      new THREE.RingGeometry(3.5 * BOSS_SIZE, 4.15 * BOSS_SIZE, 40),
      new THREE.MeshBasicMaterial({ color: 0x7de8ff, transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false })
    );
    this.bossPressureRing.rotation.x = -Math.PI / 2;
    this.bossPressureRing.position.y = 0.08;
    this.bossRig.root.add(this.bossPressureRing);

    this.warnings = createWarnings({ scene: this.scene, count: 6 });

    // Heal crystal aura cylinder
    this.healAura = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 0.95, 2.4, 16, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x34e0a1, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false })
    );
    this.scene.add(this.healAura);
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
      if (Math.hypot(sx, sz) > this.arenaRadius - 0.8) return d;
      if (sy < 0.75) return d;
    }
    return Infinity;
  }

  async _loadCrassusBossGlb() {
    const loader = getFloor15ModelLoader();
    const url = new URL('./models/boss_crassus.glb', import.meta.url).href;
    return new Promise((resolve) => {
      loader.load(
        url,
        (gltf) => {
          const model = gltf.scene;
          model.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(model);
          const size = new THREE.Vector3();
          const center = new THREE.Vector3();
          box.getSize(size);
          box.getCenter(center);

          const horiz = Math.max(size.x, size.z, 0.001);
          const scale = 8.6 * BOSS_SIZE / horiz;
          model.scale.setScalar(scale);
          model.position.set(
            -center.x * scale,
            -box.min.y * scale - 0.06,
            -center.z * scale
          );

          const glbMats = [];
          model.traverse((n) => {
            if (!n.isMesh) return;
            n.castShadow = true;
            n.receiveShadow = true;
            n.frustumCulled = false;
            const mats = Array.isArray(n.material) ? n.material : [n.material];
            for (const m of mats) {
              if (!m) continue;
              const maps = [m.map, m.normalMap, m.roughnessMap, m.metalnessMap, m.aoMap];
              for (const tex of maps) {
                if (tex) {
                  tex.anisotropy = 8;
                  tex.needsUpdate = true;
                }
              }
              if (m.map) m.map.colorSpace = THREE.SRGBColorSpace;
              if (typeof m.envMapIntensity === 'number') m.envMapIntensity = 1.28;
              if (typeof m.roughness === 'number') m.roughness = Math.min(0.92, Math.max(0.24, m.roughness));
              m.needsUpdate = true;
              finish(m, 'shell');
              glbMats.push(m);
            }
          });

          const wrapper = new THREE.Group();
          wrapper.name = 'crassus_boss_glb';
          wrapper.add(model);

          // Add subtle crimson-amber weak-spot glow light under chest when salt armor shatters
          const weakLight = new THREE.PointLight(0xff425c, 0, 15, 1.5);
          weakLight.position.set(0, 2.2 * BOSS_SIZE, 2.6 * BOSS_SIZE);
          wrapper.add(weakLight);

          this.bossGlbGroup = wrapper;
          this.bossGlbMats = glbMats;
          this.bossGlbWeakLight = weakLight;
          this.bossRig.root.add(wrapper);
          this.bossRig.body.visible = false;

          // The file's own clips hold still poses: boss-motion.js moves the bones, the clips stay as the fallback
          this.bossMotion = createBossMotion(model, {
            scene: this.scene,
            still: matchMedia('(prefers-reduced-motion: reduce)').matches,
            onStep: (x, z, speed) => { if (this.state === 'playing' && !this.boss.under) this.audio.boss.step(Math.hypot(x - this.player.x, z - this.player.z), speed); if (this.qualityMode !== 'fast') this._spawnSparks(x, this.waterLevel + 0.05, z, this.boss.phase === 1 ? 0xd9d2c2 : 0xbfe6f2, 2, 2.4); }
          });
          this.mantle = saltMantle(model);
          if (this.mantle) this.mantle.visible = !this.boss?.saltBroken;
          if (!this.bossMotion && gltf.animations && gltf.animations.length > 0) {
            this.bossMixer = new THREE.AnimationMixer(model);
            this.bossActions = new Map();
            for (const clip of gltf.animations) {
              const act = this.bossMixer.clipAction(clip);
              this.bossActions.set(clip.name, act);
            }
            this._activeBossAnim = null;
            this._playBossAnim('idle', { loop: true, fade: 0.01 });
          }

          resolve(wrapper);
        },
        undefined,
        (err) => {
          console.warn('[Floor015 Boss] Using procedural Crassus fallback; failed to load ./models/boss_crassus.glb:', err);
          resolve(null);
        }
      );
    });
  }

  _playBossAnim(name, { loop = true, timeScale = 1.0, fade = 0.18, forceRestart = false } = {}) {
    if (!this.bossActions || !this.bossActions.has(name)) return;
    if (!forceRestart && this._activeBossAnim === name) {
      const cur = this.bossActions.get(name);
      if (cur) cur.timeScale = timeScale;
      return;
    }
    const next = this.bossActions.get(name);
    const prev = this._activeBossAnim ? this.bossActions.get(this._activeBossAnim) : null;
    next.enabled = true;
    next.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
    next.clampWhenFinished = !loop;
    next.timeScale = timeScale;
    next.reset();
    if (prev && prev !== next) {
      prev.crossFadeTo(next, fade, false);
    } else {
      next.fadeIn(fade);
    }
    next.play();
    this._activeBossAnim = name;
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
  /** Next to a rope ladder at high tide the jump becomes a climb. */
  triggerJump() {
    if (this.state !== 'playing') return;
    if (!this._tryQuickClimb(false)) this._queueAction('jump');
  }

  async _loadSharedCharacterGlbs() {
    const [avatar, allyGlb, swordGlb, rapierGlb, falchionGlb] = await Promise.all([
      loadFloor15Kirito({ form: 'combat', targetHeight: 1.74, weaponPreset: 'elucidator', character: this.hero }).catch(() => null),
      loadSharedGlb('ally_rapier_fencer.glb', { targetHeight: 1.64, role: 'ally' }),
      loadSharedGlb('weapon_straight_sword.glb', { targetHeight: 1.20, role: 'weapon_sword' }),
      loadSharedGlb('weapon_rapier.glb', { targetHeight: 1.25, role: 'weapon_rapier' }),
      loadFloor15Model('tide_cleaver.glb', { targetHeight: 1.25, sinkY: 0, envMapIntensity: 1.38 }).catch(() => null),
      this._loadCrassusBossGlb()
    ]);

    this._weaponGlbs = {
      sword: swordGlb,
      rapier: rapierGlb,
      falchion: falchionGlb?.group ? falchionGlb : null
    };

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
    this.attackFx = createBossAttackFx({
      THREE,
      scene: this.scene,
      camera: this.camera,
      quality: this.qualityMode
    });
    this.attackFx.warmup(this.renderer, this.camera);
    this.bossWaves = createBossWaves(THREE, this.scene, { quality: this.qualityMode });
    this.bossWaves.warmup(this.renderer, this.camera);

    // Drifting coastal sea-mist & salt-spray motes
    const mistCount = 480;
    const mPos = new Float32Array(mistCount * 3);
    for (let i = 0; i < mistCount; i++) {
      const r = Math.random() * (HALL.radius - 1.5);
      const a = Math.random() * Math.PI * 2;
      mPos[i * 3] = Math.cos(a) * r;
      mPos[i * 3 + 1] = 0.4 + Math.random() * 24;
      mPos[i * 3 + 2] = Math.sin(a) * r;
    }
    const mGeo = new THREE.BufferGeometry();
    mGeo.setAttribute('position', new THREE.BufferAttribute(mPos, 3));
    this.seaMist = new THREE.Points(mGeo, new THREE.PointsMaterial({
      color: 0xd4eefc,
      map: makeGlowSpriteTex('rgba(255,255,255,0.84)', 'rgba(215,233,248,0.19)'),
      size: 0.135,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    }));
    this.scene.add(this.seaMist);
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
      if (e.code === 'KeyC') {
        this._tryQuickClimb(true);
      } else if (e.code === 'KeyE') {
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
    this.warnings.clear();
    this.ailments?.clear();
    this.parryCount = 0;
    this.switchCount = 0;
    this.pillarStuckCount = 0;

    this.waterLevel = 0.2;
    this.targetWaterLevel = 0.2;
    this.floodTimer = 0;
    this.climbCountdown = 0;
    this.waterMesh.position.y = 0.2;
    this.foamRing.position.y = 0.24;

    this.waterMotion = new WaterMotion();
    this.player = {
      x: 0,
      y: 0,
      z: 19.5,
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
      onPlatform: false,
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
      z: -8.5,
      size: BOSS_SIZE,
      yaw: 0,
      hp: 5000,
      hpMax: 5000,
      saltArmor: 900,
      saltArmorMax: 900,
      saltBroken: false,
      phase: 1,
      state: 'stalk', // stalk | windup | strike | recover | stagger | claw_stuck | flood_cast | dead
      attackType: 'slam',
      timer: 1.5,
      hitApplied: false,
      target: 'player',
      targetPillar: null,
      dyingSlamUsed: false,
      queue: [], count: 0, lastString: '', stateDur: 1, under: false, deadT: 0
    };
    for (const shot of this.saltShots || []) this.scene.remove(shot.mesh);
    this.saltShots = [];
    this.followCam.reset(); // a new fight starts with the view already behind the hero
    this.bossCam.reset();
    this.bossMotion?.reset();
    this.bossMotion?.show(true);
    this.playerAvatar?.stopMove?.();

    // Reset pillars, bridges, sluice doors, salt armor plates, mud craters
    for (const p of this.pillars) {
      p.intact = true;
      p.cracked = false;
      p.shakeTimer = 0;
      p.intactMesh.visible = true;
      p.rubbleMesh.visible = false;
      p.crackRing.material.opacity = 0;
      p.group.position.set(p.x, 0, p.z);
    }
    for (const b of this.bridges) {
      b.intact = true;
      b.mesh.visible = true;
    }
    for (const mp of this.mudPatches) this.scene.remove(mp.mesh);
    this.mudPatches = [];
    for (const ww of this.waveWalls) ww.look.release();
    this.waveWalls = [];

    for (const sp of this.bossRig.saltPlates) sp.visible = true;
    this.bossRig.rSaltCap.visible = true;
    if (this.mantle) this.mantle.visible = true;
    this.bossRig.root.visible = true;
    this.bossRig.body.rotation.set(0, 0, 0);
    this.bossRig.bellyWeakMat.emissiveIntensity = 0.18;
    if (this.bossGlbGroup) {
      this.bossRig.body.visible = false;
      this.bossGlbGroup.visible = true;
      this.bossGlbGroup.rotation.set(0, 0, 0);
      if (this.bossGlbWeakLight) this.bossGlbWeakLight.intensity = 0;
      if (this.bossGlbMats) {
        for (const m of this.bossGlbMats) {
          if (m.emissive) m.emissive.setHex(0x000000);
          m.emissiveIntensity = 0;
        }
      }
      this._playBossAnim('idle', { loop: true, fade: 0.12, forceRestart: true });
    }

    this.sluiceLeftDoor.rotation.set(0, 0, 0);
    this.sluiceRightDoor.rotation.set(0, 0, 0);
    this.sluiceAlarmMat.emissive.setHex(0xd4822a);
    this.sluiceAlarmMat.emissiveIntensity = 1.2;
    for (const jet of this.waterJets) jet.material.opacity = 0;
    for (const cb of this.climbBeacons) cb.material.opacity = 0;
    this.portalGroup.visible = false;
    this.attackFx?.clear();

    this.playerRig.root.position.set(this.player.x, 0, this.player.z);
    this.playerRig.root.rotation.y = this.player.yaw;
    this.allyRig.root.position.set(this.ally.x, 0, this.ally.z);
    this.bossRig.root.position.set(this.boss.x, 0, this.boss.z);
    this.bossRig.root.rotation.y = this.boss.yaw;
  }

  startFight() {
    this._resetState();
    this.state = 'playing';
    this.audio.ensure();
    this.audio.playBronzeBell(82.41);
    this.audio.startBgm(1);
    this.hud.onStart();
    this.hud.showBanner(
      this._say('FLOOR 015 · 沉潮海蝕石閘廳', 'FLOOR 015 · SUNKEN SLUICE CHAMBER'),
      this._say('斷潮重螯・克萊斯 甦醒 — 低潮鹽灘（水位 0.2m）', 'Crassus the Tide-Breaker awakens — Low-Tide Salt Crust (0.2m)')
    );
  }

  _queueAction(type) {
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
      if (this.waterLevel > p.y + .05) detail(this.audio,'lift');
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

  _tryQuickClimb(forceAnyDistance = false) {
    const p = this.player;
    if (this.boss.phase < 3 || p.y >= this.platformElevation - 0.5) return false;
    const r = Math.hypot(p.x, p.z);
    if (forceAnyDistance || r >= 16.5) {
      // Vault cleanly up nearest rope ladder onto the +5.5m perimeter platform!
      const ang = r > 0.5 ? Math.atan2(p.x, p.z) : Math.PI * 0.68;
      const safeAng = Math.abs(ang) < 0.52 ? (ang >= 0 ? 0.96 : -0.96) : ang;
      p.x = Math.sin(safeAng) * (HALL.deckIn + 2.8);
      p.z = Math.cos(safeAng) * (HALL.deckIn + 2.8);
      p.y = this.platformElevation;
      p.onPlatform = true;
      p.invuln = 0.65;
      this.audio.ladder();
      this.hud.showCallout(this._say('CLIMBED ROPE LADDER → +5.5m 鐵索懸台！', 'CLIMBED ROPE LADDER → +5.5m Cable Platform!'), '#fde68a');
      return true;
    }
    return false;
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

  _spawnShockwave(x, y, z, colorHex = 0x7de8ff, maxR = 10.5, dmg = 165) {
    const m = new THREE.Mesh(
      this._shockGeo,
      new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false })
    );
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y + 0.14, z);
    this.scene.add(m);
    this.shockwaves.push({ mesh: m, r: 0.8, maxR, dmg, y, hitPlayer: !dmg }); // no damage: only a ring to look at
  }

  _spawnWaveWall(x, z, yaw) {
    // High-pressure physical ocean wave wall (Phase 2 Double-Claw Wave Wall)
    this.waveWalls.push({
      look: this.bossWaves.spawn(x, this.waterLevel, z, yaw, 2.3),
      x,
      z,
      vx: Math.sin(yaw) * 16.5,
      vz: Math.cos(yaw) * 16.5,
      life: 2.3,
      hitPlayer: false
    });
  }

  _spawnMudPatch(x, z) {
    if (this.mudPatches.length > 7) {
      const old = this.mudPatches.shift();
      this.scene.remove(old.mesh);
    }
    const mesh = new THREE.Mesh(this._mudGeo, this._mudMat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.03, z);
    this.scene.add(mesh);
    this.mudPatches.push({ x, z, r: 3.4, mesh });
  }

  _spawnPolygonShatter(x, y, z) {
    const palette = [0x7de8ff, 0xe8f6ff, 0x38bdf8, 0xd4b47c];
    const shardCount = this.qualityMode === 'fast' ? 40 : 68;
    for (let i = 0; i < shardCount; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: palette[i % palette.length],
        transparent: true,
        opacity: 0.94,
        side: THREE.DoubleSide
      });
      const m = new THREE.Mesh(this._shardGeo, mat);
      m.scale.setScalar(0.75 + Math.random() * 1.15);
      m.position.set(x + (Math.random() - 0.5) * 4.2, y + 0.8 + Math.random() * 4.2, z + (Math.random() - 0.5) * 4.2);
      this.scene.add(m);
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
  _shatterSaltArmor(silent = false) {
    if (this.boss.saltBroken) return;
    this.boss.saltBroken = true;
    if (this.mantle) this.mantle.visible = false;
    this.boss.saltArmor = 0;
    this.bossRig.bellyWeakMat.emissiveIntensity = 1.65;
    if (this.bossGlbWeakLight) this.bossGlbWeakLight.intensity = 52;
    if (this.bossGlbMats) {
      for (const m of this.bossGlbMats) {
        if (m.emissive) m.emissive.setHex(0x5a101a);
        m.emissiveIntensity = 0.32;
      }
    }

    for (const sp of this.bossRig.saltPlates) {
      if (!sp.visible) continue;
      sp.visible = false;
      sp.getWorldPosition(this._tmpProj);
      this.attackFx?.spawnSaltShatter(this._tmpProj);
    }
    this.bossRig.rSaltCap.visible = false;

    if (!silent) {
      this.audio.playSaltCrack(true);
      this._spawnSparks(this.boss.x, this.boss.y + 2.4 * BOSS_SIZE, this.boss.z, 0xf2f0ea, 75, 10.5);
      this.feel.emit('heavy');
      this.boss.state = 'stagger';
      this.boss.timer = 2.0;
      this.hud.showCallout(this._say('SALT ARMOR SHATTERED! — 腹縫弱點暴露 ×1.35', 'SALT ARMOR SHATTERED! — Underbelly exposed ×1.35'), '#fde68a');
    }
  }

  _triggerPhase2() {
    this.boss.phase = 2;
    this.boss.state = 'flood_cast';
    this.boss.queue = [];
    this.boss.timer = this.boss.stateDur = 2.2;
    this.targetWaterLevel = 0.9;
    this.floodTimer = 6.0;
    if (!this.boss.saltBroken) this._shatterSaltArmor(true);

    this.sluiceLeftDoor.rotation.y = 0.14;
    this.sluiceRightDoor.rotation.y = -0.14;
    this.sluiceAlarmMat.emissive.setHex(0xe85a2a);
    this.sluiceAlarmMat.emissiveIntensity = 2.6;

    this.audio.playSluiceFlood(false);
    this.audio.setPhase(2);
    this.feel.emit('slam');
    this._spawnSparks(0, 5.5, 3.5 - HALL.radius, 0x7de8ff, 70, 11.0);
    this.hud.showBanner(
      this._say('PHASE II · 海閘震裂・湧潮齊膝', 'PHASE II · SLUICE CRACKED · KNEE-DEEP SURGE'),
      this._say('水位 6 秒內漲至 0.9m — 注意水面漣漪與拍水浪牆！', 'Water rises to 0.9m in 6s — watch for ripples and Wave Walls!')
    );
  }

  _triggerPhase3() {
    this.boss.phase = 3;
    this.boss.state = 'flood_cast';
    this.boss.queue = [];
    this.boss.timer = this.boss.stateDur = 3.2;
    this.targetWaterLevel = 4.2;
    this.floodTimer = 8.0;
    this.climbCountdown = 8.0;

    this.sluiceLeftDoor.rotation.y = 0.36;
    this.sluiceLeftDoor.rotation.x = 0.18;
    this.sluiceRightDoor.rotation.y = -0.34;
    this.sluiceRightDoor.rotation.x = 0.16;
    this.sluiceAlarmMat.emissive.setHex(0xe11d48);
    this.sluiceAlarmMat.emissiveIntensity = 4.2;

    // Fair foreshadowing: cracks glow on intact salt pillars
    for (const pil of this.pillars) {
      if (pil.intact) {
        pil.cracked = true;
        pil.crackRing.material.opacity = 0.72;
      }
    }

    this.audio.playSluiceFlood(true);
    this.audio.setPhase(3);
    this.feel.emit('quake');
    this.hud.showBanner(
      this._say('PHASE III · 滿潮孤柱與斷橋決戰', 'PHASE III · HIGH-TIDE PILLARS & BROKEN BRIDGES'),
      this._say('水位飆升 4.2m！沿南側石階或按 SPACE 爬繩梯撤上 +5.5m 懸台！', 'Water surges to 4.2m! Take the south stairs or press SPACE on a ladder to reach the +5.5m platforms!')
    );
  }

  /** S20: a weapon enhanced at Klaus's smithy hits as hard here as it does outside. */
  _enhanced() { return enhanceMult(this.enhance?.(this.weaponKey) || 0); }

  _damageBoss(amount, isSkill = false, finisher = isSkill) {
    if (this.boss.state === 'dead') return;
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

    // Interrupt Phase 3 Cable Cut if player strikes Crassus during its 1.4s windup!
    if (this.boss.state === 'windup' && this.boss.attackType === 'cable_cut') {
      this.boss.state = 'stagger';
      this.boss.timer = 2.0;
      this.audio.boss.hush();
      this.audio.playParryClang();
      this.hud.showCallout(this._say('CABLE CUT INTERRUPTED! — 鐵索保全・硬直 ×1.75', 'CABLE CUT INTERRUPTED! — Cable saved · Stagger ×1.75'), '#fde68a');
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
    this.bossMotion?.hit(this.player.x, this.player.z, finisher ? 2.6 : 1);

    const pt = this._projectToScreen(this.boss.x + (Math.random() - 0.5) * 1.4, this.boss.y + 4.2 * BOSS_SIZE, this.boss.z);
    if (pt.visible && this.hud.spawnDamage) {
      this.hud.spawnDamage(pt.x, pt.y, dmg, armoredDeflect ? 'armor' : style);
    }

    if (this.boss.phase === 1 && this.boss.hp > 0 && this.boss.hp <= this.boss.hpMax * 0.60) {
      this._triggerPhase2();
      return;
    }
    if (this.boss.phase === 2 && this.boss.hp > 0 && this.boss.hp <= this.boss.hpMax * 0.25) {
      this._triggerPhase3();
      return;
    }

    if (this.boss.hp <= 0) {
      this._handleVictory();
    }
  }

  _handleVictory() {
    this.boss.state = 'dead';
    this.audio.boss.hush();
    this.audio.boss.event('died');
    this.state = 'victory';
    this.boss.deadT = 0;
    this.boss.queue = [];
    this.warnings.clear();
    if (this.player.action === 'held') this._letGo();
    this.player.action = 'idle';
    this.playerAvatar?.stopMove?.();
    if (!this.bossMotion) this._shatterBoss();
    this.targetWaterLevel = 0.0; // Drain 4.2m floodwater smoothly!
    this.floodTimer = 8.0;
    for (const jet of this.waterJets) jet.material.opacity = 0;
    for (const cb of this.climbBeacons) cb.material.opacity = 0;

    this.audio.stopBgm();

    // One transaction on the shared save; a save that cannot be read is left untouched.
    const health = { hp: this.player.hp, hpMax: this.player.hpMax };
    patchProgress((w) => settleBossClear(w, health)).then((r) => { if (!r.ok) this.hud.onSaveFailed?.(); });

    const rank = (this.elapsedFight < 120 && (this.parryCount >= 2 || this.pillarStuckCount >= 1))
      ? 'S'
      : (this.elapsedFight < 190 ? 'A' : 'B');

    setTimeout(() => {
      this.hud.onVictory({
        timeSec: this.elapsedFight,
        parries: this.parryCount,
        switches: this.switchCount,
        pillarStucks: this.pillarStuckCount,
        rank
      });
    }, this.bossMotion ? 2700 : 1600);
  }

  _shatterBoss() {
    this.bossRig.root.visible = false;
    this.bossMotion?.show(false);
    this.audio.playPolygonShatter();
    this.audio.finishFight();
    this._spawnPolygonShatter(this.boss.x, this.boss.y, this.boss.z);
    this.portalGroup.visible = true;
    this.playerAvatar?.smile?.(3);
    this.playerAvatar?.playAction?.('Victory', { fadeIn: 0.16, loop: false });
  }

  /** After the last blow: Crassus rears, collapses and breaks apart, and the hero breathes out. */
  _updateAftermath(dt) {
    const b = this.boss, was = b.deadT;
    b.deadT += dt;
    if (b.y > 0) { // nothing left to float on: it drops to the floor as it collapses
      b.fall = (b.fall || 0) + 26 * dt;
      b.y = Math.max(0, b.y - b.fall * dt);
      this.bossRig.root.position.y = b.y;
    }
    if (this.bossMotion && this.bossRig.root.visible) {
      this.bossMotion.update(dt, { state: 'dead', k: Math.min(1, b.deadT / 1.15), x: b.x, y: b.y, z: b.z, yaw: b.yaw, floating: b.y > 1 });
      if (was < 0.72 && b.deadT >= 0.72) { this.feel.emit('slam'); this._spawnSparks(b.x, this.waterLevel + 0.3, b.z, 0xd9d2c2, 40, 7); }
      if (b.deadT >= 1.25) this._shatterBoss();
    }
    this.playerAvatar?.update?.(dt, { speed: 0, walkPhase: this.player.walkPhase, time: this.elapsedFight + b.deadT, wade: 0, grounded: true });
  }

  _damagePlayer(amount, parryable = true) {
    if (this.player.invuln > 0 || this.state !== 'playing') return false;

    if (parryable && this.player.parryWindow > 0) {
      this.parryCount++;
      this.player.parryWindow = 0;
      this.player.invuln = 0.55;
      this.player.action = 'idle';
      this.player.riposteLeft = HERO_MOVES.riposte.within;
      this.boss.queue = [];
      this.playerAvatar?.playAction?.('ParryDeflect', { fadeIn: 0.03, duration: 0.42, loop: false });
      this.bossMotion?.hit(this.player.x, this.player.z, 3);
      this.hitstopTimer = this.feel.land({ crit: true });
      this.feel.emit('parry');
      this.boss.state = 'stagger';
      this.boss.timer = 2.2;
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
   * ARENA GEOMETRY & +5.5m PLATFORM ELEVATION SOLVER
   * ========================================================= */
  _samplePlatformElevation(x, z, currentlyHigh) {
    const r = Math.hypot(x, z);
    if (r < HALL.deckIn - 0.4) return 0;
    const ang = Math.atan2(x, z); // 0 = South (+Z), +/-PI = North (-Z)
    const absA = Math.abs(ang);
    if (absA < 0.36) return 0;
    if (absA < 0.86) {
      return Math.min(this.platformElevation, ((absA - 0.36) / (0.84 - 0.36)) * this.platformElevation);
    }
    if (!currentlyHigh) return 0;
    // Check if standing over a severed bridge gap
    for (const b of this.bridges) {
      if (!b.intact && Math.abs(ang - b.angle) < 0.14) {
        return 0;
      }
    }
    return this.platformElevation;
  }

  /** Nobody stands inside the crab: whoever is under the shell or among its legs is eased out to its edge. */
  _keepOffBoss(ent, dt) {
    const b = this.boss;
    if (b.state === 'dead' || b.under || ent.action === 'held' || ent.action === 'dodge' || (ent.action === 'move' && ent.move?.through) || ent.y > b.y + 4.5 * BOSS_SIZE) return;
    const dx = ent.x - b.x, dz = ent.z - b.z, s = Math.sin(b.yaw), c = Math.cos(b.yaw);
    const side = dx * c - dz * s, ahead = dx * s + dz * c + 0.6 * BOSS_SIZE; // the shell's middle lies a little behind its feet
    const r = Math.hypot(side / (3.7 * BOSS_SIZE), ahead / (3.0 * BOSS_SIZE));
    if (r >= 1) return;
    const k = r > 0.05 ? (1 / r - 1) * (1 - Math.exp(-dt * 12)) : 0, x = side * k, z = r > 0.05 ? ahead * k : 3 * dt;
    ent.x += x * c + z * s;
    ent.z += -x * s + z * c;
  }

  _constrainEntity(ent, radius = 0.55, isBoss = false) {
    const dist = Math.hypot(ent.x, ent.z);
    const maxR = isBoss ? (this.boss.phase === 3 ? HALL.bossHigh : HALL.bossLow) : (this.arenaRadius - radius);
    if (dist > maxR) {
      ent.x = (ent.x / dist) * maxR;
      ent.z = (ent.z / dist) * maxR;
    }

    // Keep player/ally smoothly on +5.5m perimeter ring once elevated in Phase 3
    if (!isBoss && ent.y > 4.6 && this.boss.phase === 3) {
      const rNow = Math.hypot(ent.x, ent.z);
      if (rNow < HALL.deckIn + 0.2 && rNow > HALL.deckIn - 1.5) {
        // Gentle guardrail preventing accidental slip into deep water unless bridge is broken
        ent.x = (ent.x / rNow) * (HALL.deckIn + 0.25);
        ent.z = (ent.z / rNow) * (HALL.deckIn + 0.25);
      }
    }

    // Collide with intact salt pillars at floor level
    if (ent.y < 5.0) {
      for (const p of this.pillars) {
        if (!p.intact) continue;
        const dx = ent.x - p.x;
        const dz = ent.z - p.z;
        const d = Math.hypot(dx, dz);
        const minD = p.r + radius;
        if (d < minD && d > 0.001) {
          ent.x = p.x + (dx / d) * minD;
          ent.z = p.z + (dz / d) * minD;
        }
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

    const { x: wx, z: wz, mag } = this._moveIntent();

    // Physical water drag & wet salt-mud friction!
    const inMud = this.boss.phase === 1 && this.mudPatches.some((m) => Math.hypot(p.x - m.x, p.z - m.z) < m.r);
    const inKneeWater = this.waterLevel >= 0.7 && p.y < 1.2;
    const inDeepWater = this.waterLevel >= 2.6 && p.y < 3.6;

    let speedMult = 1.0;
    if (inDeepWater) speedMult = 0.52;
    else if (inKneeWater) speedMult = armor.p2SpeedMult;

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
        p.x = b.x + Math.sin(b.yaw) * 4.6 * BOSS_SIZE;
        p.z = b.z + Math.cos(b.yaw) * 4.6 * BOSS_SIZE;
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

    // Update player vertical elevation on South Escape Ramp & +5.5m Cable Platforms
    const surfY = this._samplePlatformElevation(p.x, p.z, p.y > 4.2);
    if (surfY > p.y) {
      p.y = Math.min(surfY, p.y + 18 * dt);
    } else if (surfY < p.y) {
      p.y = Math.max(surfY, p.y - 16 * dt);
    }
    p.onPlatform = p.y >= 4.8;
    const jumping = p.air > 0;
    if (p.air > 0) {
      p.airV -= JUMP.fall * dt;
      p.air = Math.max(0, p.air + p.airV * dt);
    }
    // Gentle buoyancy float if player falls into 4.2m deep water
    const renderY = (p.y < this.waterLevel - 0.9 && this.waterLevel > 2.0)
      ? this.waterLevel - 1.05 + Math.sin(this.elapsedFight * 3.8) * 0.12
      : p.y;

    this._constrainEntity(p, 0.55, false);
    this._keepOffBoss(p, dt);
    const stride = mag * 6 * speedMult;
    this.waterMotion.update(this.audio,p,renderY+p.air,this.waterLevel,jumping ? p.airV : 0,stride,dt);
    if (jumping && !p.air && !this.waterMotion.wet) this.audio.jump(true,false);
    this.playerRig.root.position.set(p.x, renderY + p.air, p.z);
    this.playerRig.root.rotation.y = p.yaw;
    this.playerRig.cape.rotation.x = 0.18 + (mag > 0 ? 0.35 : 0.05) + Math.sin(this.elapsedFight * 5.2) * 0.06;

    // Drive shared 11-bone Kirito GLB skeleton!
    if (mag > 0.01 && p.action === 'idle' && !p.air) {
      const foot = Math.floor(p.walkPhase / Math.PI);
      p.walkPhase += dt * (11.5 * speedMult);
      if (Math.floor(p.walkPhase / Math.PI) !== foot && !this.waterMotion.step(this.audio,stride)) this.audio.playStep(false);
    }
    const targetSpd = (mag > 0.01 && p.action === 'idle') ? 0.85 * speedMult : (p.action === 'dodge' ? 1.0 : 0);
    this._pAnimSpeed = (this._pAnimSpeed || 0) + (targetSpd - (this._pAnimSpeed || 0)) * Math.min(1, dt * 12);
    if (this.playerAvatar?.update) {
      this.playerAvatar.update(dt, {
        speed: this._pAnimSpeed,
        walkPhase: p.walkPhase,
        time: this.elapsedFight,
        wade: inKneeWater ? 0.8 : 0,
        grounded: p.air <= 0 && p.y - surfY < 0.6, // the south stairs are ground too
        target: this.lockOn && this.boss.state !== 'dead' && !this.boss.under ? this._lookAt.set(this.boss.x, this.boss.y + 3.2 * BOSS_SIZE, this.boss.z) : null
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
    if (p.y < 4.5 && (m.through || flat > 3.0)) {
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
      const reach = spec.range + GROWN + (this.boss.phase === 3 ? (strong ? 5.6 : 4.4) : (strong ? 3.2 : 2.6));
      if (Math.hypot(b.x - p.x, b.z - p.z) > reach || b.under) continue;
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

    if (this.boss.phase === 3) {
      // Asuna patrols the +5.5m elevated perimeter platforms opposite the player!
      const bossAng = Math.atan2(this.boss.x, this.boss.z);
      const targetAng = bossAng + (a.aggroTimer > 0 ? 0.16 : 0.48);
      const tx = Math.sin(targetAng) * (HALL.deckIn + 1.9);
      const tz = Math.cos(targetAng) * (HALL.deckIn + 1.9);
      a.x += (tx - a.x) * Math.min(1, dt * 3.8);
      a.z += (tz - a.z) * Math.min(1, dt * 3.8);
      a.y += (this.platformElevation - a.y) * Math.min(1, dt * 5.0);
    } else {
      const dx = this.boss.x - a.x;
      const dz = this.boss.z - a.z;
      const dist = Math.hypot(dx, dz) || 1;
      const desired = (a.aggroTimer > 0 ? 4.2 : 7.4) + GROWN;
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
      a.y = Math.max(0, a.y - 8 * dt);
    }

    const dx = this.boss.x - a.x;
    const dz = this.boss.z - a.z;
    const dist = Math.hypot(dx, dz);
    a.yaw = Math.atan2(dx, dz);
    this._constrainEntity(a, 0.5, false);
    this._keepOffBoss(a, dt);
    this.allyRig.root.position.set(a.x, a.y, a.z);
    this.allyRig.root.rotation.y = a.yaw;

    const strikeReach = (this.boss.phase === 3 ? 9.5 : 5.8) + GROWN;
    if (dist < strikeReach && a.attackCd <= 0) {
      a.attackCd = (a.aggroTimer > 0 || this.boss.state === 'claw_stuck') ? 1.05 : 2.1;
      a.swing = ((a.swing || 0) + 1) % 3;
      a.slashDur = a.slashTimer = a.swing === 2 ? 0.5 : 0.32;
      this.bossMotion?.hit(a.x, a.z, 0.6);
      if (this.player.action === 'held') this.player.struggle += 2;
      this.allyRig.armPivot.rotation.set(-0.9, 0.2, 0);
      this.attackFx?.triggerAllyThrust(a, this.boss, this.allyRig);
      this.attackFx?.onAllyHit(a, this.boss);
      const allyDmg = this.boss.state === 'claw_stuck' ? 92 : (a.aggroTimer > 0 ? 64 : 36);
      this.boss.hp = Math.max(1, this.boss.hp - allyDmg);
      const pt = this._projectToScreen(this.boss.x - 0.5, this.boss.y + 3.0 * BOSS_SIZE, this.boss.z);
      if (pt.visible && this.hud.spawnDamage) this.hud.spawnDamage(pt.x, pt.y, allyDmg, 'ally');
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
        wading: (this.waterLevel >= 0.7 && a.y < 1.0) ? 0.75 : 0
      });
    }
  }

  _updateBoss(dt) {
    const b = this.boss;
    if (b.state === 'dead') return;

    // Smooth vertical buoyancy in Phase 3 deep water so Crassus looms eye-level with +5.5m platforms!
    const targetBossY = b.phase === 3 ? 1.95 + Math.sin(this.elapsedFight * 2.1) * 0.16 : 0;
    b.y += (targetBossY - b.y) * Math.min(1, dt * 2.4);

    const tgt = b.target === 'ally' ? this.ally : this.player;
    const dx = tgt.x - b.x;
    const dz = tgt.z - b.z;
    const dist = Math.hypot(dx, dz) || 1;
    b.timer -= dt;

    if (this.bossRig.body.visible) this.bossRig.scuttle(this.elapsedFight, b.state === 'stalk', b.phase === 3);

    if (b.state === 'flood_cast') {
      // Retreating roar while sluice gate breaches!
      this._turnBoss(Math.atan2(-b.x, 1.5 - HALL.radius - b.z), 3.4, dt);
      this.bossRig.rightClaw.rotation.set(-1.05, 0, -0.35);
      this.bossRig.leftClaw.rotation.set(-0.95, 0, 0.35);
      this._playBossAnim('roar', { loop: false, timeScale: 0.92, fade: 0.16 });
      if (b.timer <= 0) {
        b.state = 'stalk';
        b.timer = 1.2;
      }
    } else if (b.state === 'claw_stuck') {
      // 3.2s Beta-vs-Release Pillar-Smash Claw-Stuck Punish Window!
      this.bossRig.body.rotation.x = 0.26;
      this.bossRig.body.rotation.z = -0.22;
      this.bossRig.rightClaw.rotation.set(0.65, 0.45, -0.3);
      this.bossRig.leftClaw.rotation.set(-0.35, -0.4, 0.6);
      this._playBossAnim('stagger', { loop: true, timeScale: 1.05, fade: 0.14 });
      if (b.timer <= 0) {
        this.bossRig.body.rotation.set(0, 0, 0);
        b.state = 'stalk';
        b.timer = 0.9;
      }
    } else if (b.state === 'stagger') {
      this.bossRig.body.rotation.x = 0.24;
      this.bossRig.rightClaw.rotation.set(0.45, 0.6, 0.4);
      this.bossRig.leftClaw.rotation.set(0.45, -0.6, -0.4);
      this._playBossAnim('stagger', { loop: true, timeScale: 1.25, fade: 0.12 });
      if (b.timer <= 0) {
        this.bossRig.body.rotation.set(0, 0, 0);
        b.state = 'stalk';
        b.timer = 0.8;
      }
    } else if (b.state === 'stalk') {
      this._turnBoss(Math.atan2(dx, dz), 3.6, dt);
      const speed = (b.phase === 3 ? 6.6 : (b.phase === 2 ? 5.6 : 4.6)) * 1.15; // longer legs, longer strides
      const engageDist = (b.phase === 3 ? 8.2 : 6.4) + GROWN;

      if (dist > engageDist) {
        b.x += (dx / dist) * speed * dt;
        b.z += (dz / dist) * speed * dt;
        this._playBossAnim('walk', { loop: true, timeScale: b.phase === 3 ? 1.35 : (b.phase === 2 ? 1.18 : 1.0), fade: 0.20 });
      } else {
        this._playBossAnim('idle', { loop: true, timeScale: 1.0, fade: 0.22 });
      }
      this.bossRig.rightClaw.rotation.set(Math.sin(this.elapsedFight * 3.5) * 0.14, 0, 0);
      this.bossRig.leftClaw.rotation.set(-Math.sin(this.elapsedFight * 3.5) * 0.14, 0, 0);
      this.bossRig.chainGroup.rotation.y *= 0.88;

      if (dist < engageDist + 1.6 || b.timer <= 0) {
        this._chooseBossAttack();
      }
    } else if (b.state === 'windup') {
      const k = 1 - Math.max(0, b.timer) / b.windup;
      b.committed = (b.attackType === 'saw_sweep' || b.attackType === 'claw_grab' || b.attackType === 'dive_burst') && k > 0.5;
      if (b.attackType !== 'pillar_smash' && !b.committed) this._turnBoss(Math.atan2(dx, dz), 4.2, dt);
      if (b.attackType === 'dive_burst') { // under the water it follows its target, then the place is set
        b.under = k > 0.45;
        if (k > 0.2 && !b.committed) { const pull = 1 - Math.exp(-dt * 5.5); b.x += dx * pull; b.z += dz * pull; }
        if (Math.random() < dt * 24) this._spawnSparks(b.x + (Math.random() - 0.5) * 5, this.waterLevel, b.z + (Math.random() - 0.5) * 5, 0xbfe6f2, 3, 3.2);
      } else if (b.attackType === 'salt_fling' && k > 0.3 && !this.saltShots.length) this._aimSalt(tgt);
      for (const shot of this.saltShots) if (!shot.flying) this.warnings.progress(shot.who, k * 0.7);

      if (b.attackType === 'pillar_smash' && b.targetPillar) {
        // Shake the targeted salt pillar & rain white salt powder!
        b.targetPillar.shakeTimer = 0.2;
        b.targetPillar.group.position.x = b.targetPillar.x + (Math.random() - 0.5) * 0.25;
        b.targetPillar.group.position.z = b.targetPillar.z + (Math.random() - 0.5) * 0.25;
        if (Math.random() < 0.45) {
          this._spawnSparks(b.targetPillar.x, 5.4, b.targetPillar.z, 0xe8e4dc, 3, 2.6);
        }
        this.bossRig.rightClaw.rotation.set(-1.35, 0.25, -0.35);
        this.bossRig.leftClaw.rotation.set(-1.25, -0.25, 0.35);
      } else if (b.attackType === 'wave_wall') {
        this.bossRig.rightClaw.rotation.set(0.35, -0.85, -0.45);
        this.bossRig.leftClaw.rotation.set(0.35, 0.85, 0.45);
      } else if (b.attackType === 'chain_spin') {
        this.bossRig.body.rotation.y = Math.sin(this.elapsedFight * 16) * 0.25;
      } else {
        this.bossRig.rightClaw.rotation.set(-1.15, -0.3, -0.25);
        this.bossRig.leftClaw.rotation.set(-0.9, 0.3, 0.25);
      }

      // The claw follows the player for the first half of a sweep, then commits: that is the moment to step around it
      const area = this._strikeArea(b);
      if (area && (!b.committed || !this._warned)) { this.warnings.show('boss', area); this._warned = true; }
      this.warnings.progress('boss', k);

      if (b.timer <= 0) {
        b.state = 'strike';
        b.timer = strikeTime(b.attackType);
        b.hitApplied = false;
        b.under = false;
        this.bossRig.body.rotation.y = 0;
        if (!this.audio.boss.swing(b.attackType)) {
          if (b.attackType === 'wave_wall' || b.attackType === 'dying_tidal') this.audio.playWaterWave(false);
          else this.audio.playSlash(true);
        }
      }
    } else if (b.state === 'strike') {
      const dur = strikeTime(b.attackType);
      const prog = 1 - Math.max(0, b.timer / dur);

      if (b.attackType === 'slide_charge') {
        // Low-friction sliding charge across wet salt mud! Lure into salt pillar -> 2.5s Stun!
        b.x += Math.sin(b.yaw) * SLIDE_SPEED * dt;
        b.z += Math.cos(b.yaw) * SLIDE_SPEED * dt;
        for (const pil of this.pillars) {
          if (!pil.intact) continue;
          if (Math.hypot(b.x - pil.x, b.z - pil.z) < pil.r + 2.4 * BOSS_SIZE) {
            b.state = 'stagger';
            b.timer = 2.5;
            this.audio.playSaltCrack(true, 'pillar_hit');
            this.feel.emit('slam');
            this._spawnSparks(pil.x, 2.8, pil.z, 0xf2eee4, 65, 9.5);
            this.hud.showCallout(this._say('PILLAR COLLISION! — 撞柱暈眩 2.5s (×1.75)', 'PILLAR COLLISION! — Stunned 2.5s (×1.75)'), '#fde68a');
            return;
          }
        }
      } else if (b.attackType === 'chain_spin') {
        this.bossRig.chainGroup.rotation.y = prog * Math.PI * 2;
      } else {
        this.bossRig.rightClaw.rotation.set(-1.15 + prog * 2.25, -0.3 + prog * 0.9, -0.2);
        this.bossRig.leftClaw.rotation.set(-0.9 + prog * 1.95, 0.3 - prog * 0.9, 0.2);
      }

      if (!b.hitApplied && prog > 0.38) {
        b.hitApplied = true;
        this._resolveBossStrike();
        if (b.state !== 'strike') return; // e.g., entered claw_stuck
      }

      if (b.timer <= 0) {
        const follow = b.queue.shift();
        if (follow) this._beginMove(follow);
        else {
          b.state = 'recover';
          b.timer = b.stateDur = BOSS_MOVES[b.attackType].recover;
        }
      }
    } else if (b.state === 'grab') {
      // Caught: every press of attack and every blow from the partner loosens the claw
      const p = this.player;
      b.gripT -= dt;
      if (b.gripT <= 0) { b.gripT = 0.5; p.invuln = 0; this._damagePlayer(38, false); p.invuln = 0; }
      if (this.state !== 'playing') return;
      const free = p.struggle >= 6;
      if (free || b.timer <= 0) {
        this._letGo();
        b.state = free ? 'stagger' : 'recover';
        b.timer = b.stateDur = free ? 1.8 : 1.3;
        if (free) this.hud.showCallout(this._say('掙脫！螯鉗鬆開，趁機反擊 ×1.75', 'BROKE FREE — strike back ×1.75'), '#fde68a');
      }
    } else if (b.state === 'recover') {
      this.bossRig.rightClaw.rotation.x *= 0.88;
      this.bossRig.leftClaw.rotation.x *= 0.88;
      this.bossRig.chainGroup.rotation.y *= 0.85;
      if (b.timer <= 0) {
        b.state = 'stalk';
        b.timer = b.phase === 3 ? 0.85 : 1.15;
      }
    }

    this._constrainEntity(b, 2.2, true);
    this.bossRig.root.position.set(b.x, b.y, b.z);
    this.bossRig.root.rotation.y = b.yaw;
    if (this.bossMotion) {
      const whole = b.state === 'windup' ? b.windup : b.state === 'strike' ? strikeTime(b.attackType) : b.stateDur;
      this.bossMotion.update(dt, { state: b.state, move: b.attackType, count: b.count, k: 1 - Math.max(0, b.timer) / Math.max(0.01, whole), x: b.x, y: b.y, z: b.z, yaw: b.yaw, duck: b.phase < 3 ? crouch(Math.hypot(b.x, b.z)) : 0, floating: b.phase === 3 && b.y > 0.8 });
    } else this.bossRig.root.scale.set(1.0, 1.0 + Math.sin(this.elapsedFight * 2.6) * 0.015, 1.0);
  }

  /** Eight tonnes do not turn on the spot. */
  _turnBoss(yaw, rate, dt) {
    const b = this.boss, d = Math.atan2(Math.sin(yaw - b.yaw), Math.cos(yaw - b.yaw));
    b.yaw += THREE.MathUtils.clamp(d, -rate * dt, rate * dt);
  }

  /** Where the lumps of salt will come down: on the target and around it. */
  _aimSalt(tgt) {
    const turn = Math.random() * Math.PI * 2;
    for (let i = 0; i < 4; i++) {
      const a = turn + i * Math.PI * 2 / 3, d = i ? 4.1 + Math.random() * 0.8 : 0;
      const shot = { who: 'salt' + i, x: tgt.x + Math.sin(a) * d, z: tgt.z + Math.cos(a) * d, r: 2.3, t: 0, flying: false, mesh: new THREE.Mesh(this._saltChunkGeo, this._saltChunkMat), from: new THREE.Vector3() };
      shot.mesh.scale.setScalar(1.7);
      shot.mesh.visible = false;
      shot.mesh.castShadow = true;
      this.scene.add(shot.mesh);
      this.saltShots.push(shot);
      this.warnings.show(shot.who, { x: shot.x, y: Math.max(this.waterLevel, this.player.y) + 0.1, z: shot.z, radius: shot.r });
    }
  }

  _updateSaltShots(dt) {
    const b = this.boss;
    for (let i = this.saltShots.length - 1; i >= 0; i--) {
      const shot = this.saltShots[i];
      const gone = !shot.flying && (b.attackType !== 'salt_fling' || (b.state !== 'windup' && b.state !== 'strike'));
      if (shot.flying) {
        shot.t = Math.min(1, shot.t + dt / 0.6);
        const k = shot.t;
        shot.mesh.position.set(shot.from.x + (shot.x - shot.from.x) * k, shot.from.y * (1 - k) + Math.sin(k * Math.PI) * 4.2 + 0.3, shot.from.z + (shot.z - shot.from.z) * k);
        shot.mesh.rotation.x += dt * 7; shot.mesh.rotation.z += dt * 5;
        this.warnings.progress(shot.who, 0.7 + k * 0.3);
        if (k >= 1) {
          this.warnings.land(shot.who);
          this._spawnSparks(shot.x, this.waterLevel + 0.2, shot.z, 0xf2eee4, 14, 5.5);
          this.audio.playSaltCrack(false);
          if (Math.hypot(this.player.x - shot.x, this.player.z - shot.z) <= shot.r) this._damagePlayer(125, false);
        }
      }
      if (gone || shot.t >= 1) {
        if (gone) this.warnings.cancel(shot.who);
        this.scene.remove(shot.mesh);
        this.saltShots.splice(i, 1);
      }
    }
  }

  /** Where the coming strike lands, for the ground warning and for the hit itself. Null: a wave that travels. */
  _strikeArea(b) {
    const y = Math.max(b.phase === 3 ? this.player.y : 0, this.waterLevel) + 0.1;
    const at = (radius, more) => ({ x: b.x, y, z: b.z, radius: radius + GROWN, ...more });
    switch (b.attackType) {
      case 'slam': case 'slam_left': return at(7.4);
      case 'leg_stomp': return at(5);
      case 'claw_grab': return at(7.2, { facing: b.yaw, halfAngle: 0.7 });
      case 'dive_burst': return at(6.5);
      case 'saw_sweep': return at(7.8, { facing: b.yaw, halfAngle: (80 * Math.PI) / 180 }); // boss.md: a 160° fan
      case 'slide_charge': { // hits 0.38 of the way through a 0.65 s, 22.5 m/s slide
        const d = SLIDE_SPEED * 0.65 * 0.38;
        return at(6.2, { x: b.x + Math.sin(b.yaw) * d, z: b.z + Math.cos(b.yaw) * d });
      }
      case 'submerged_sweep': return at(7.8);
      case 'chain_spin': case 'chain_back': return at(9.2);
      case 'platform_sweep': case 'platform_back': return at(9.5);
      case 'dying_tidal': return at(10.2);
      // No damage to the player: amber marks the pillar about to fall, blue the claw to strike
      case 'pillar_smash': return b.targetPillar ? at(b.targetPillar.r + 1.4, { x: b.targetPillar.x, z: b.targetPillar.z, color: '#f5ab35' }) : null;
      case 'cable_cut': return at(5.2, { color: '#7de8ff' });
      default: return null;
    }
  }

  _chooseBossAttack() {
    const b = this.boss;
    const tgt = b.target === 'ally' ? this.ally : this.player;
    let string;
    if (b.phase === 3 && !b.dyingSlamUsed && b.hp <= b.hpMax * 0.12) {
      b.dyingSlamUsed = true;
      string = ['dying_tidal'];
    } else {
      string = pickString({
        phase: b.phase, hp: b.hp / b.hpMax, dist: Math.hypot(tgt.x - b.x, tgt.z - b.z) - GROWN, last: b.lastString,
        pillars: this.pillars.filter((pil) => pil.intact).length, bridges: this.bridges.filter((br) => br.intact).length
      });
      b.lastString = string.join();
    }
    b.queue = string.slice(1);
    this._beginMove(string[0]);
  }

  _beginMove(id) {
    const b = this.boss, m = BOSS_MOVES[id];
    Object.assign(b, { state: 'windup', attackType: id, timer: m.windup, windup: m.windup, stateDur: m.windup, hitApplied: false, committed: false, targetPillar: null, under: false });
    b.count++;
    this._warned = false;
    if (id === 'pillar_smash') {
      b.targetPillar = this.pillars.filter((pil) => pil.intact).sort((a, c) => Math.hypot(a.x - b.x, a.z - b.z) - Math.hypot(c.x - b.x, c.z - b.z))[0];
      b.yaw = Math.atan2(b.targetPillar.x - b.x, b.targetPillar.z - b.z);
      this.audio.duckForTelegraph(m.windup);
    }
    this.audio.warn(id, m.windup); if (!this.audio.boss.tell(id) && (id === 'wave_wall' || id === 'dying_tidal' || id === 'dive_burst')) this.audio.playWaterWave(true);
    if (!this.bossMotion) this._playBossAnim({ slam: 'attack_slam', slam_left: 'attack_slam', pillar_smash: 'attack_slam', slide_charge: 'attack_slide_charge', wave_wall: 'attack_wave_wall', dying_tidal: 'attack_wave_wall', chain_spin: 'attack_chain_spin', chain_back: 'attack_chain_spin', cable_cut: 'attack_cable_cut' }[id] || 'attack_saw_sweep', { loop: false, fade: 0.14, forceRestart: true });
    this.hud.showCallout(this._say(m.zh, m.en), m.tint);
  }

  _resolveBossStrike() {
    const b = this.boss;
    const type = { slam_left: 'slam', chain_back: 'chain_spin', platform_back: 'platform_sweep' }[b.attackType] || b.attackType;
    const pDist = Math.hypot(this.player.x - b.x, this.player.z - b.z) - GROWN; // the radii below are those of _strikeArea
    const inFan = this.warnings.covers('boss', this.player.x, this.player.z);
    this.warnings.land('boss');
    const heard = b.attackType === 'pillar_smash' || this.audio.boss.land(b.attackType); // the smash has its own sound below

    if (type === 'leg_stomp') {
      this._spawnShockwave(b.x, this.waterLevel, b.z, 0xe8e1d5, 7.2, 0);
      this._spawnSparks(b.x, 0.3, b.z + 1.5, 0xd9d2c2, 34, 7);
      if (!heard) this.audio.playSaltCrack(false);
      this.feel.emit('slam');
      if (pDist <= 5) this._damagePlayer(150, false);
    } else if (type === 'salt_fling') {
      for (const shot of this.saltShots) {
        shot.flying = true;
        shot.mesh.visible = true;
        shot.from.set(b.x + Math.sin(b.yaw) * 4.3, b.y + 5.2, b.z + Math.cos(b.yaw) * 4.3);
      }
    } else if (type === 'claw_grab') {
      this.feel.emit('heavy');
      if (inFan && this.player.invuln <= 0 && this._damagePlayer(60, false) && this.state === 'playing') {
        b.state = 'grab';
        b.timer = b.stateDur = 2.5;
        b.gripT = 0.5;
        b.queue = [];
        Object.assign(this.player, { action: 'held', struggle: 0, move: null });
        this.playerAvatar?.playAction?.('StatusParalysis', { fadeIn: 0.08, duration: 3, loop: true });
        this.hud.showCallout(this._say('被夾住了！連按攻擊掙脫', 'CAUGHT! Tap attack to break free'), '#fb7185');
      }
    } else if (type === 'dive_burst') {
      this._spawnShockwave(b.x, this.waterLevel, b.z, 0x7de8ff, 10, 0);
      this._spawnSparks(b.x, this.waterLevel + 0.4, b.z, 0xd6f3fb, 80, 12);
      if (!heard) this.audio.playWaterWave(false);
      this.feel.emit('quake');
      if (pDist <= 6.5) this._damagePlayer(205, false);
    } else if (type === 'slam') {
      this._spawnMudPatch(b.x + Math.sin(b.yaw) * 4, b.z + Math.cos(b.yaw) * 4);
      this._spawnShockwave(b.x, 0, b.z, 0xe8e1d5, 10.2, 185);
      this.feel.emit('slam');
      if (pDist <= 7.4) this._damagePlayer(205, true);
    } else if (type === 'saw_sweep') {
      if (inFan && this._damagePlayer(180, true)) {
        const hurt = this.ailments?.afflict('saw_sweep');
        if (hurt?.length) this.hud.showCallout(this._say('出血 — 每秒失去少量 HP', 'BLEEDING — losing HP over time'), '#fb7185');
      }
    } else if (type === 'slide_charge') {
      if (pDist <= 6.2) this._damagePlayer(210, false);
    } else if (type === 'wave_wall') {
      this._spawnWaveWall(b.x + Math.sin(b.yaw) * 3.4, b.z + Math.cos(b.yaw) * 3.4, b.yaw);
      this.feel.emit('heavy');
    } else if (type === 'submerged_sweep') {
      this._spawnShockwave(b.x, this.waterLevel, b.z, 0x7de8ff, 10.6, 175);
      if (pDist <= 7.8) this._damagePlayer(185, true);
    } else if (type === 'chain_spin') {
      this._spawnShockwave(b.x, this.waterLevel, b.z, 0xd4b47c, 11.2, 195);
      this.feel.emit('heavy');
      if (pDist <= 9.2) this._damagePlayer(215, true);
    } else if (type === 'pillar_smash' && b.targetPillar) {
      const pil = b.targetPillar;
      pil.intact = false;
      pil.intactMesh.visible = false;
      pil.rubbleMesh.visible = true;
      pil.crackRing.material.opacity = 0;
      pil.group.position.set(pil.x, 0, pil.z);

      // Move Crassus beside the shattered pillar and trap his Right Crusher Claw for 3.2s!
      b.x = pil.x * 0.92;
      b.z = pil.z * 0.92;
      b.state = 'claw_stuck';
      b.timer = 3.2;
      this.pillarStuckCount++;
      this.audio.playClawStuck();
      this.feel.emit('quake');
      this._spawnSparks(pil.x, 4.5, pil.z, 0xf2efe8, 95, 11.5);
      this.hud.showCallout(this._say('CLAW STUCK IN RUBBLE! — 3.2s 破防窗口 (×1.95) · SWITCH 總攻！', 'CLAW STUCK IN RUBBLE! — 3.2s Break window (×1.95) · SWITCH & strike!'), '#fde68a');
    } else if (type === 'platform_sweep') {
      this._spawnSparks(b.x + Math.sin(b.yaw) * 5.6, 5.8, b.z + Math.cos(b.yaw) * 5.6, 0xffd57a, 42, 8.0);
      // Players hugging the outer wall cleanly dodge High-Platform Sweep!
      const pR = Math.hypot(this.player.x, this.player.z);
      if (pDist <= 9.5 && pR < this.arenaRadius - 2) {
        this._damagePlayer(215, true);
      }
    } else if (type === 'cable_cut') {
      const intactBr = this.bridges.filter((br) => br.intact);
      if (intactBr.length > 0) {
        intactBr[0].intact = false;
        intactBr[0].mesh.visible = false;
        if (!heard) this.audio.playSaltCrack(true);
        this.feel.emit('heavy');
        this.hud.showCallout(this._say('一座鐵索連接橋已被剪斷！改由相鄰懸台繞行！', 'A cable bridge snapped! Reroute via an adjacent platform!'), '#fb7185');
      }
    } else if (type === 'dying_tidal') {
      this._spawnShockwave(b.x, this.platformElevation, b.z, 0x7de8ff, 16, 225);
      this.feel.emit('quake');
      if (pDist <= 10.2) this._damagePlayer(235, true);
    }
  }

  /* =========================================================
   * WATER LEVEL, SLUICE TORRENTS & VFX UPDATE
   * ========================================================= */
  _updateEnvironmentAndVfx(dt, t) {
    // Smooth water level transitions (0.2m -> 0.9m -> 4.2m -> 0.0m drain on victory!)
    if (Math.abs(this.waterLevel - this.targetWaterLevel) > 0.005) {
      const rate = this.floodTimer > 0 ? Math.abs(this.targetWaterLevel - this.waterLevel) / Math.max(0.5, this.floodTimer) : 0.65;
      this.floodTimer = Math.max(0, this.floodTimer - dt);
      const step = Math.max(0.32, rate) * dt;
      if (this.waterLevel < this.targetWaterLevel) this.waterLevel = Math.min(this.targetWaterLevel, this.waterLevel + step);
      else this.waterLevel = Math.max(this.targetWaterLevel, this.waterLevel - step);
    }
    this.waterMesh.position.y = this.waterLevel;
    this.foamRing.position.y = this.waterLevel + 0.04;
    this.waterMesh.visible = this.waterLevel > 0.02;
    this.foamRing.visible = this.waterLevel > 0.04;

    // GPU-shaded ocean ripple uniforms (zero per-frame CPU vertex updates!)
    if (this.waterMesh.visible && this.waterUniforms) {
      this.waterUniforms.uDepth.value = this.waterLevel;
      this.waterUniforms.uTime.value = t;
      this.waterUniforms.uAmp.value = this.boss.phase === 3 ? 0.24 : (this.boss.phase === 2 ? 0.13 : 0.045);
      this.waterUniforms.uBossXZ.value.set(this.boss.x, this.boss.z);
      this.waterUniforms.uDepth.value = this.waterLevel;
      const surge = this.waveWalls[this.waveWalls.length - 1];
      this.waterUniforms.uSurgeRise.value = surge ? waveRise(2.3 - surge.life, surge.life) : 0;
      if (surge) this.waterUniforms.uSurge.value.set(surge.x, surge.z, surge.vx / 16.5, surge.vz / 16.5);
    }

    // Phase 3 climb warning countdown & glowing rope-ladder beacons
    if (this.climbCountdown > 0) {
      this.climbCountdown = Math.max(0, this.climbCountdown - dt);
    }
    const showBeacons = this.boss.phase === 3 && this.state === 'playing' && this.player.y < 4.6;
    for (const cb of this.climbBeacons) {
      cb.material.opacity = showBeacons ? (0.28 + Math.sin(t * 7.0) * 0.16) : 0;
    }

    // North sluice gate waterfall torrents & rotating gears
    const targetJetOp = this.state === 'victory' ? 0 : (this.boss.phase === 3 ? 0.56 : (this.boss.phase === 2 ? 0.34 : 0.04));
    for (let i = 0; i < this.waterJets.length; i++) {
      const jet = this.waterJets[i];
      jet.material.opacity += (targetJetOp - jet.material.opacity) * Math.min(1, dt * 3.0);
      jet.scale.x = 1.0 + Math.sin(t * 14 + i) * 0.12;
      if (!i) this._jetTex.offset.y = (t * 1.6) % 1;
      jet.scale.z = 1.0 + Math.cos(t * 12 + i) * 0.12;
    }
    for (const g of this.sluiceGears) {
      g.rotation.z += dt * (this.boss.phase >= 2 ? 0.9 : 0.12);
    }

    // Lantern flicker
    for (const ll of this.lanternLights) {
      ll.light.intensity = 49 + Math.sin(t * 8.5 + ll.phase) * 7.0;
    }

    // Sea mist drift
    const mPos = this.seaMist.geometry.attributes.position;
    for (let i = 0; i < mPos.count; i++) {
      let y = mPos.getY(i) + 0.38 * dt;
      let x = mPos.getX(i) + Math.sin(t + i) * 0.15 * dt;
      if (y > 25) y = this.waterLevel + 0.3;
      mPos.setY(i, y);
      mPos.setX(i, x);
    }
    mPos.needsUpdate = true;

    if (this.healAura.material.opacity > 0) {
      this.healAura.position.set(this.player.x, this.player.y + 1.25, this.player.z);
      this.healAura.rotation.y += dt * 4.8;
      this.healAura.material.opacity = Math.max(0, this.healAura.material.opacity - dt * 1.15);
    }

    // Moving physical wave walls (Phase 2)
    for (let i = this.waveWalls.length - 1; i >= 0; i--) {
      const ww = this.waveWalls[i];
      ww.life -= dt; this.audio.mix?.wave(ww, this.player, this.camera);
      ww.x += ww.vx * dt;
      ww.z += ww.vz * dt;
      ww.look.set(ww.x, this.waterLevel, ww.z, 2.3 - ww.life, ww.life);
      if (!ww.hitPlayer && Math.hypot(this.player.x - ww.x, this.player.z - ww.z) < 3.4 && this.player.y < 2.2) {
        ww.hitPlayer = true;
        this._damagePlayer(195, false);
      }
      if (ww.life <= 0) {
        ww.look.release();
        this.waveWalls.splice(i, 1);
      }
    }

    // Sparks
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life -= dt;
      s.vy -= 14 * dt;
      s.mesh.position.x += s.vx * dt;
      s.mesh.position.y += s.vy * dt;
      s.mesh.position.z += s.vz * dt;
      if (s.mesh.position.y < this.waterLevel) {
        s.mesh.position.y = this.waterLevel;
        s.vy *= -0.35;
      }
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        this.sparks.splice(i, 1);
      }
    }

    // Flying shattered salt-armor chunks
    for (let i = this.thrownProps.length - 1; i >= 0; i--) {
      const tp = this.thrownProps[i];
      tp.life -= dt;
      tp.vy -= 13 * dt;
      tp.mesh.position.x += tp.vx * dt;
      tp.mesh.position.y = Math.max(this.waterLevel, tp.mesh.position.y + tp.vy * dt);
      tp.mesh.position.z += tp.vz * dt;
      tp.mesh.rotation.x += dt * 5;
      tp.mesh.rotation.z += dt * 4;
      if (tp.life <= 0) {
        this.scene.remove(tp.mesh);
        this.thrownProps.splice(i, 1);
      }
    }

    // Expanding ground/water shockwaves
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.r += dt * 13.0;
      sw.mesh.scale.setScalar(sw.r);
      sw.mesh.material.opacity = Math.max(0, 1 - sw.r / sw.maxR);
      if (!sw.hitPlayer && this.player.air < 0.5 && Math.abs(this.player.y - sw.y) < 2.2) { // a jump clears the ring
        const pd = Math.hypot(this.player.x - sw.mesh.position.x, this.player.z - sw.mesh.position.z);
        if (Math.abs(pd - sw.r) < 1.2) {
          sw.hitPlayer = true;
          this._damagePlayer(sw.dmg, false);
        }
      }
      if (sw.r >= sw.maxR) {
        this.scene.remove(sw.mesh);
        sw.mesh.material?.dispose();
        this.shockwaves.splice(i, 1);
      }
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
        this.scene.remove(sh.mesh);
        sh.mesh.material?.dispose();
        this.shatterShards.splice(i, 1);
      }
    }
    this.attackFx?.update(dt, this.camera, this.waterLevel);
  }

  _updateCamera(dt, t) {
    if (this.state === 'menu') {
      const a = t * 0.13;
      this.camera.position.set(Math.sin(a) * 20, 4.8, Math.cos(a) * 20 + 4);
      this.camera.lookAt(0, 4, -8.5);
      return;
    }

    const py = this.playerRig.root.position.y;
    const bossAlive = this.boss.state !== 'dead';
    if (this._bossCamBody?.capsules?.[0]) {
      this._bossCamBody.capsules[0].a = [this.boss.x, this.boss.y + 1.0, this.boss.z];
      this._bossCamBody.capsules[0].b = [this.boss.x, this.boss.y + 5.2 * BOSS_SIZE, this.boss.z];
    }

    let followPos = null;
    if (this.lockOn && bossAlive) {
      const yaw = Math.atan2(this.player.x - this.boss.x, this.player.z - this.boss.z);
      this.followCam.setOptions({
        distance: LOCK_DISTANCE,
        height: py + 2.0 - this.player.y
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
    this.feel.apply(this.camera, dt);
    sight.update(this.playerRig.root.position, dt, this.state === 'playing');
  }

  /** Under the shell no camera angle can see the hero, so the covered part is drawn as a flat blue shape. */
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
      if (this.useCinemaPipeline && this.cinemaPipeline) this.cinemaPipeline.render(this.scene);
      else this.renderer.render(this.scene, this.camera);
      return;
    }

    if (this.state === 'playing') {
      this.elapsedFight += rawDt; this.audio.spatial(this.player, this.boss, this.camera, this.pillars, this.hero);
      this._updatePlayer(rawDt);
      this._updateAlly(rawDt);
      this._updateBoss(rawDt);
      this.ailments?.step(rawDt);
      this._updateSaltShots(rawDt);
    } else if (this.state === 'victory') this._updateAftermath(rawDt);
    this.warnings.sweep((who) => this.state === 'playing' && (this.boss.state === 'windup' || (this.boss.state === 'strike' && !this.boss.hitApplied) || this.saltShots.some((shot) => shot.who === who)));
    this.warnings.update(rawDt);
    if (this.bossMixer && !this.bossMotion && this.boss.state !== 'dead') {
      this.bossMixer.update(rawDt);
    }

    this._updateEnvironmentAndVfx(rawDt, t);
    this._updateCamera(rawDt, t);

    if (this.hud.updateReticle) {
      if (this.state === 'playing' && this.lockOn && this.boss.state !== 'dead') {
        const rp = this._projectToScreen(this.boss.x, this.boss.y + 3.1 * BOSS_SIZE, this.boss.z);
        this.hud.updateReticle(rp.x, rp.y, rp.visible, this.boss.state === 'stagger' || this.boss.state === 'claw_stuck');
      } else {
        this.hud.updateReticle(0, 0, false, false);
      }
    }

    this.hud.sync(this.player, this.boss, this.elapsedFight, {
      waterLevel: this.waterLevel,
      climbCountdown: this.climbCountdown,
      intactPillars: this.pillars.filter((p) => p.intact).length,
      fps: this.currentFps,
      ailments: this.ailments?.chips()
    });
    if (this.useCinemaPipeline && this.cinemaPipeline) {
      const desiredMood = this.boss.phase === 3 ? 'warning' : (this.boss.phase === 2 ? 'dusk' : 'afternoon');
      if (desiredMood !== this._lastHudMood) {
        this._lastHudMood = desiredMood;
        this.cinemaPipeline.setMood(desiredMood);
      }
      this.cinemaPipeline.render(this.scene);
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    if (this._rafId) cancelAnimationFrame(this._rafId);
    if (this._onContextLost) this.canvas?.removeEventListener?.('webglcontextlost', this._onContextLost);
    if (this._onContextRestored) this.canvas?.removeEventListener?.('webglcontextrestored', this._onContextRestored);
    this.audio?.dispose?.();
    this.bossMixer?.stopAllAction?.();
    this.fpsMeter?.dispose();
    closeFiles();
    this.warnings?.dispose();
    this.attackFx?.dispose();
    this.bossWaves?.dispose();
    this.bossMotion?.dispose();
    this.mantle?.geometry.dispose();
    this.mantle?.material.dispose();
    for (const g of this._heroGhost || []) g.removeFromParent();
    this._heroGhost = null;
    this._heroGhostMat?.dispose();
    this.playerAvatar?.dispose?.();
    this.cinemaPipeline?.dispose?.();
    this.followCam?.clearBlockers?.();
    this.renderer?.dispose?.();
    try { this.renderer?.forceContextLoss?.(); } catch {}
  }
}
