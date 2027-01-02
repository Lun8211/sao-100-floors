import { createBudget } from './frame-budget.js?v=1';
import { mountBar, lessons, readSlot } from './palette.js?v=2';
import { skillLight } from './skill-light.js?v=2';
import { chime } from './controls.js?v=4';
import {
  AIM_LOCK, BODY, BREATHER, DAIS, HIT_AT, MINIONS, PARRY_TIME, PARRY_WINDOW, POSES, STRIKE,
  attackShape, chargeTouches, createDuelCamera, inShape, parryOpen, phaseData, pushOut, waveHits
} from './boss-fight.js?v=3';
/**
 * SAO 100 Floors — Floor 001 Playable 3D Vertical Slice Engine (Cathedral PBR Edition)
 * Encounter: Illfang the Kobold Lord (Moonlit Gothic Labyrinth Boss Rotunda)
 *
 * Features:
 * - Procedural Cathedral HDR IBL (PMREM) + Selective HDR UnrealBloomPostProcessing
 * - 1024px Procedural PBR Textures (Diffuse + Sobel Normal Map + Wet/Dry Roughness Map)
 * - Sculpted Gothic Rotunda: 12 Fluted Columns, Pointed Rib Arches, Moonlit Oculus & Volumetric Shaft,
 *   Glowing North Lancet Windows, Wrought-Iron Torch Braziers, Boss Dais & Crimson Banners
 * - Automatic Tripo3D / Meshy .glb Hot-Swap via ./models/manifest.json
 * - Authentic SAO Combat: Sword Skill Ribbons, 55ms+ Hitstop, 120ms Input Buffer,
 *   Parry Sparks & Stagger, AI Rapier Ally Switch!, Phase 2 Nodachi Reveal, Polygon Shatter
 */

import * as THREE from 'three';
import { createSeeThrough } from '../../shared/camera/see-through.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SaoAudioEngine } from './audio-engine.js?v=5';
import { PHONE, createBits, loadLight, mergeStill, release, splitShade } from './boss-light.js?v=1';
import { createSwordTrail } from '../../shared/sword-trail/sword-trail.js';

const LENS = 46;   // 平常的視角

const WEAPONS = {
  sword: {
    id: 'sword',
    name: '新手單手直劍',
    en: 'One-Handed Straight Sword',
    lightDmg: 105,
    skillDmg: 310,
    skillName: 'VERTICAL SQUARE · 垂直四方斬',
    trailHex: 0x6ce8ff,
    trailCss: '#7ceeff',
    recovery: 0.48,
    range: 3.4,
    bladeLen: 1.18,
    bladeCol: 0xdbe4ef
  },
  rapier: {
    id: 'rapier',
    name: '精鋼細劍',
    en: 'Tempered Steel Rapier',
    lightDmg: 92,
    skillDmg: 335,
    skillName: 'LINEAR FLURRY · 線性連刺',
    trailHex: 0xffb8cc,
    trailCss: '#ffc2d4',
    recovery: 0.34,
    range: 3.65,
    bladeLen: 1.28,
    bladeCol: 0xedf2f7
  },
  curved: {
    id: 'curved',
    name: '單手曲刀',
    en: 'One-Handed Curved Sabre',
    lightDmg: 124,
    skillDmg: 355,
    skillName: 'REAVER ARC · 奪命弧斬',
    trailHex: 0xf7c976,
    trailCss: '#f8d288',
    recovery: 0.58,
    range: 3.55,
    bladeLen: 1.24,
    bladeCol: 0xe2dfd9
  }
};

/* =========================================================
 * PROCEDURAL PBR TEXTURE SYNTHESIS (DIFFUSE + NORMAL + ROUGH)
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
      let nx = -dx * strength;
      let ny = -dy * strength;
      let nz = 1.0;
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

function makeCathedralFloorPBR() {
  const size = 512;
  const diffC = document.createElement('canvas');
  diffC.width = size; diffC.height = size;
  const dCtx = diffC.getContext('2d');

  const roughC = document.createElement('canvas');
  roughC.width = size; roughC.height = size;
  const rCtx = roughC.getContext('2d');

  const height = new Float32Array(size * size);

  // Dark weathered slate mortar base
  dCtx.fillStyle = '#181a20';
  dCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#dcdcdc';
  rCtx.fillRect(0, 0, size, size);

  const step = 64;
  for (let row = 0; row < size / step; row++) {
    const off = (row % 2) * (step / 2);
    for (let col = -1; col <= size / step; col++) {
      const bx = col * step + off;
      const by = row * step;
      const tone = 44 + ((row * 37 + col * 73) % 24);
      const warm = ((row * 17 + col * 29) % 7) - 3;
      dCtx.fillStyle = `rgb(${tone + warm + 4}, ${tone + warm + 3}, ${tone + 8})`;
      dCtx.fillRect(bx + 3, by + 3, step - 6, step - 6);

      // Stone roughness variation + damp specular tiles
      const isDamp = ((row * 13 + col * 41) % 5) === 0;
      const rVal = isDamp ? 68 : (155 + ((row * 19 + col * 53) % 55));
      rCtx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
      rCtx.fillRect(bx + 3, by + 3, step - 6, step - 6);

      // Fine mineral pitting & hairline chisel marks
      for (let k = 0; k < 28; k++) {
        const px = bx + 5 + Math.random() * (step - 10);
        const py = by + 5 + Math.random() * (step - 10);
        const w = 1 + Math.random() * 3;
        dCtx.fillStyle = Math.random() > 0.45 ? 'rgba(230,224,210,0.065)' : 'rgba(6,8,12,0.18)';
        dCtx.fillRect(px, py, w, w);
      }

      // Subtle bevel edge highlight on slab
      dCtx.strokeStyle = 'rgba(205, 198, 184, 0.08)';
      dCtx.lineWidth = 1;
      dCtx.strokeRect(bx + 3.5, by + 3.5, step - 7, step - 7);
    }
  }

  // Soft wet reflection pools across floor
  for (let p = 0; p < 8; p++) {
    const cx = Math.random() * size;
    const cy = Math.random() * size;
    const rad = 45 + Math.random() * 75;
    const g = rCtx.createRadialGradient(cx, cy, 4, cx, cy, rad);
    g.addColorStop(0, 'rgba(35,35,35,0.85)');
    g.addColorStop(1, 'rgba(35,35,35,0)');
    rCtx.fillStyle = g;
    rCtx.fillRect(0, 0, size, size);
  }

  // Compute heightfield from luminance
  const dImg = dCtx.getImageData(0, 0, size, size).data;
  for (let i = 0; i < size * size; i++) {
    height[i] = dImg[i * 4] / 255;
  }

  const map = new THREE.CanvasTexture(diffC);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(9, 9);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const roughnessMap = new THREE.CanvasTexture(roughC);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(9, 9);

  const normalMap = buildNormalFromHeight(height, size, 3.4);
  normalMap.repeat.set(9, 9);

  return { map, normalMap, roughnessMap };
}

function makeGothicStonePBR(repeatX = 6, repeatY = 3) {
  const size = 512;
  const diffC = document.createElement('canvas');
  diffC.width = size; diffC.height = size;
  const ctx = diffC.getContext('2d');

  ctx.fillStyle = '#1b1d24';
  ctx.fillRect(0, 0, size, size);

  const rowH = 32;
  const colW = 64;
  for (let r = 0; r < size / rowH; r++) {
    const off = (r % 2) * (colW / 2);
    for (let c = -1; c <= size / colW; c++) {
      const x = c * colW + off;
      const y = r * rowH;
      const shade = 52 + ((r * 29 + c * 47) % 26);
      ctx.fillStyle = `rgb(${shade + 2}, ${shade + 3}, ${shade + 9})`;
      ctx.fillRect(x + 2, y + 2, colW - 4, rowH - 4);
      ctx.strokeStyle = 'rgba(215,212,205,0.07)';
      ctx.strokeRect(x + 2.5, y + 2.5, colW - 5, rowH - 5);
    }
  }
  // Vertical soot & gothic weathering gradient
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, 'rgba(10,12,18,0.35)');
  grad.addColorStop(0.5, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(8,9,12,0.42)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const imgData = ctx.getImageData(0, 0, size, size).data;
  const height = new Float32Array(size * size);
  for (let i = 0; i < size * size; i++) height[i] = imgData[i * 4] / 255;

  const map = new THREE.CanvasTexture(diffC);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const normalMap = buildNormalFromHeight(height, size, 3.8);
  normalMap.repeat.set(repeatX, repeatY);

  return { map, normalMap };
}

function makeAincradMedallionTexture() {
  const size = 1024;
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d');
  const cx = size / 2, cy = size / 2;
  ctx.clearRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(212, 178, 114, 0.78)';
  ctx.fillStyle = 'rgba(212, 178, 114, 0.28)';

  // Concentric engraved compass rings
  [470, 448, 355, 342, 210, 198, 92].forEach((r, idx) => {
    ctx.lineWidth = idx % 2 === 0 ? 4 : 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  });

  // 12-point astronomical radial spokes & geometric ticks
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const inner = i % 2 === 0 ? 210 : 355;
    const outer = 448;
    ctx.lineWidth = i % 2 === 0 ? 2.5 : 1.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    ctx.lineTo(cx + Math.cos(a) * outer, cy + Math.sin(a) * outer);
    ctx.stroke();
  }

  // Octagram star inlaid in center
  for (let rot = 0; rot < 2; rot++) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot * Math.PI / 4);
    ctx.lineWidth = 3;
    ctx.strokeRect(-245, -245, 490, 490);
    ctx.restore();
  }

  // Cardinal brass diamond crests
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    ctx.save();
    ctx.translate(cx + Math.cos(a) * 400, cy + Math.sin(a) * 400);
    ctx.rotate(a + Math.PI / 4);
    ctx.fillRect(-16, -16, 32, 32);
    ctx.strokeRect(-22, -22, 44, 44);
    ctx.restore();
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
  g.addColorStop(0.35, mid);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function createCathedralEnvMap(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envScene = new THREE.Scene();

  // Ambient dome with cool moonlight zenith + warm fire horizon
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(25, 24, 16),
    new THREE.MeshBasicMaterial({ color: 0x24314a, side: THREE.BackSide })
  );
  envScene.add(dome);

  // Overhead silver-blue skylight panel
  const skyPanel = new THREE.Mesh(
    new THREE.CircleGeometry(7, 24),
    new THREE.MeshBasicMaterial({ color: 0x9bc4ff, side: THREE.DoubleSide })
  );
  skyPanel.position.set(0, 14, 0);
  skyPanel.rotation.x = Math.PI / 2;
  envScene.add(skyPanel);

  // 8 warm golden-amber torchlight reflection strips around horizon
  const torchMat = new THREE.MeshBasicMaterial({ color: 0xffa452 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const panel = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.6, 0.2), torchMat);
    panel.position.set(Math.cos(a) * 14, 2.5, Math.sin(a) * 14);
    panel.lookAt(0, 2.5, 0);
    envScene.add(panel);
  }

  // Cool sapphire lancet reflection panel on north wall
  const northGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(12, 8),
    new THREE.MeshBasicMaterial({ color: 0x6ea0e6 })
  );
  northGlow.position.set(0, 5, -14);
  envScene.add(northGlow);

  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return rt.texture;
}

/* =========================================================
 * SCULPTED HIGH-DETAIL CHARACTER & BOSS RIGS
 * (Auto-swapped when Tripo3D/Meshy .glb is listed in manifest.json)
 * ========================================================= */
function buildHeroRig(coatHex, trimHex, weaponSpec, isAlly = false) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const coatMat = new THREE.MeshStandardMaterial({ color: coatHex, roughness: 0.48, metalness: 0.28 });
  const leatherMat = new THREE.MeshStandardMaterial({ color: isAlly ? 0xefe9dd : 0x242730, roughness: 0.42, metalness: 0.35 });
  const trimMat = new THREE.MeshStandardMaterial({ color: trimHex, roughness: 0.22, metalness: 0.88 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xeed5c2, roughness: 0.58, metalness: 0.04 });
  const hairMat = new THREE.MeshStandardMaterial({ color: isAlly ? 0xb87446 : 0x151822, roughness: 0.62, metalness: 0.12 });

  // Armored Greaves & Boots
  [-0.12, 0.12].forEach(x => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.062, 0.78, 10), leatherMat);
    leg.position.set(x, 0.41, 0);
    leg.castShadow = true;
    body.add(leg);
    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 8), trimMat);
    knee.position.set(x, 0.52, 0.04);
    body.add(knee);
  });

  // Tailored Cuirass Torso + Cross-Strap Harness
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.19, 0.64, 14), coatMat);
  torso.position.y = 1.12;
  torso.scale.set(1.08, 1, 0.78);
  torso.castShadow = true;
  body.add(torso);

  const chestPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.20, 0.34, 12), leatherMat);
  chestPlate.position.set(0, 1.21, 0.02);
  chestPlate.scale.set(1.08, 1, 0.8);
  body.add(chestPlate);

  // Diagonal chest belt + metallic buckle
  const strap = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.68, 0.38), trimMat);
  strap.position.set(0, 1.15, 0);
  strap.rotation.z = 0.58;
  body.add(strap);

  const waistBelt = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.225, 0.09, 14), trimMat);
  waistBelt.position.y = 0.83;
  waistBelt.scale.set(1.08, 1, 0.82);
  body.add(waistBelt);

  // Split Armored Longcoat Tails
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.46, 0.72, 16, 1, true, -Math.PI * 0.82, Math.PI * 1.64), coatMat);
  skirt.material.side = THREE.DoubleSide;
  skirt.position.y = 0.48;
  skirt.rotation.y = Math.PI;
  skirt.castShadow = true;
  body.add(skirt);

  // High Standing Collar
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.14, 12, 1, true), coatMat);
  collar.material.side = THREE.DoubleSide;
  collar.position.y = 1.47;
  body.add(collar);

  // Layered Pauldrons (sculpted metal shoulders)
  [-0.29, 0.29].forEach((x, idx) => {
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.125, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), trimMat);
    p.scale.set(1.18, 0.78, 1.05);
    p.position.set(x, 1.38, 0);
    p.rotation.z = idx === 0 ? 0.28 : -0.28;
    p.castShadow = true;
    body.add(p);
  });

  // Left Guard Arm
  const leftArm = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.048, 0.54, 10), coatMat);
  leftArm.position.set(-0.31, 1.12, 0.04);
  leftArm.rotation.z = 0.16;
  body.add(leftArm);
  const leftGauntlet = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.2, 8), trimMat);
  leftGauntlet.position.set(-0.34, 0.88, 0.07);
  body.add(leftGauntlet);

  // Head & Sculpted Anime Hair Silhouette
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 14, 14), skinMat);
  head.position.y = 1.59;
  body.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.68), hairMat);
  hair.position.set(0, 1.62, -0.02);
  body.add(hair);
  if (isAlly) {
    // Flowing chestnut back hair
    const backHair = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.52, 8), hairMat);
    backHair.position.set(0, 1.35, -0.15);
    backHair.rotation.x = 0.22;
    body.add(backHair);
  }

  // Flowing Sculpted Cape with Brass Clasp
  const cape = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 1.12, 4, 6), coatMat);
  cape.material.side = THREE.DoubleSide;
  cape.position.set(0, 0.92, -0.24);
  cape.rotation.x = 0.18;
  cape.castShadow = true;
  body.add(cape);

  // Right Weapon Arm Pivot
  const armPivot = new THREE.Group();
  armPivot.position.set(0.30, 1.34, 0.04);
  body.add(armPivot);

  const armMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.48, 10), coatMat);
  armMesh.position.set(0, -0.21, 0.06);
  armMesh.rotation.x = -0.35;
  armPivot.add(armMesh);
  const gauntlet = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.05, 0.18, 8), trimMat);
  gauntlet.position.set(0, -0.35, 0.13);
  gauntlet.rotation.x = -0.35;
  armPivot.add(gauntlet);

  // Weapon Assembly (Tapered Steel Blade + Ornate Crossguard + Pommel)
  const weaponGroup = new THREE.Group();
  weaponGroup.position.set(0, -0.40, 0.19);
  weaponGroup.rotation.x = Math.PI * 0.38;
  armPivot.add(weaponGroup);

  const bladeMat = new THREE.MeshStandardMaterial({
    color: weaponSpec.bladeCol,
    metalness: 0.96,
    roughness: 0.12,
    emissive: 0x000000,
    emissiveIntensity: 0
  });
  const bladeW = weaponSpec.id === 'rapier' ? 0.028 : 0.068;
  const blade = new THREE.Mesh(new THREE.BoxGeometry(bladeW, weaponSpec.bladeLen, 0.018), bladeMat);
  blade.position.y = weaponSpec.bladeLen * 0.5 + 0.08;
  blade.castShadow = true;
  weaponGroup.add(blade);

  const bladePoint = new THREE.Mesh(new THREE.ConeGeometry(bladeW * 0.72, 0.18, 4), bladeMat);
  bladePoint.position.y = weaponSpec.bladeLen + 0.17;
  bladePoint.rotation.y = Math.PI / 4;
  weaponGroup.add(bladePoint);

  const guard = new THREE.Mesh(new THREE.BoxGeometry(weaponSpec.id === 'rapier' ? 0.18 : 0.28, 0.042, 0.055), trimMat);
  guard.position.y = 0.08;
  weaponGroup.add(guard);

  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.24, 8), leatherMat);
  grip.position.y = -0.05;
  weaponGroup.add(grip);

  const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.038, 0), trimMat);
  pommel.position.y = -0.18;
  weaponGroup.add(pommel);

  const bladeTip = new THREE.Object3D();
  bladeTip.position.y = weaponSpec.bladeLen + 0.22;
  weaponGroup.add(bladeTip);
  const bladeBase = new THREE.Object3D();
  bladeBase.position.y = 0.12;
  weaponGroup.add(bladeBase);

  return { root, body, armPivot, cape, bladeMat, bladeTip, bladeBase, weaponGroup };
}

function buildIllfangRig() {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const furMat = new THREE.MeshStandardMaterial({ color: 0x7b2323, roughness: 0.72, metalness: 0.12 });
  const maneMat = new THREE.MeshStandardMaterial({ color: 0x4b1215, roughness: 0.82, metalness: 0.08 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x3a404d, roughness: 0.28, metalness: 0.88 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xc9a96e, roughness: 0.26, metalness: 0.86 });
  const boneMat = new THREE.MeshStandardMaterial({ color: 0xe3d8c4, roughness: 0.48, metalness: 0.12 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0xffd166, emissive: 0xff7b00, emissiveIntensity: 3.4 });

  // Powerful Muscular Chest + Hunched Beast Silhouette (2.75m Tall)
  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.46, 1.18, 16), furMat);
  chest.position.set(0, 1.72, 0.04);
  chest.scale.set(1.12, 1, 0.86);
  chest.castShadow = true;
  body.add(chest);

  // Layered Obsidian-Iron Cuirass & Brass Trim
  const breastplate = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.54, 0.56, 14), ironMat);
  breastplate.position.set(0, 1.88, 0.05);
  breastplate.scale.set(1.12, 1, 0.88);
  breastplate.castShadow = true;
  body.add(breastplate);

  const chestCrest = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), brassMat);
  chestCrest.position.set(0, 1.94, 0.62);
  body.add(chestCrest);

  // Heavy Iron Waist Faulds & Tattered Crimson Tasset
  const armorBelt = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.62, 0.48, 14), ironMat);
  armorBelt.position.y = 1.14;
  armorBelt.castShadow = true;
  body.add(armorBelt);

  const loincloth = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.68, 0.08), maneMat);
  loincloth.position.set(0, 0.78, 0.48);
  loincloth.rotation.x = -0.1;
  body.add(loincloth);

  // Armored Digitigrade Legs & Greaves
  [-0.32, 0.32].forEach(x => {
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.16, 0.62, 10), furMat);
    thigh.position.set(x, 0.74, 0);
    thigh.castShadow = true;
    body.add(thigh);
    const greave = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.56, 10), ironMat);
    greave.position.set(x, 0.28, 0.04);
    greave.castShadow = true;
    body.add(greave);
  });

  // Layered Spiked Iron & Curved Bone-Tusk Pauldrons
  [-0.82, 0.82].forEach(x => {
    const pad = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.65), ironMat);
    pad.scale.set(1.15, 0.85, 1.05);
    pad.position.set(x, 2.18, 0.04);
    pad.rotation.z = x > 0 ? -0.35 : 0.35;
    pad.castShadow = true;
    body.add(pad);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.035, 8, 16), brassMat);
    rim.position.set(x, 2.08, 0.04);
    rim.rotation.x = Math.PI / 2;
    body.add(rim);

    // Twin jagged bone tusks per shoulder
    [0, 1].forEach(idx => {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.48 - idx * 0.1, 7), boneMat);
      spike.position.set(x * (1.12 + idx * 0.12), 2.48 - idx * 0.12, -0.05 + idx * 0.14);
      spike.rotation.z = x > 0 ? -(0.42 + idx * 0.25) : (0.42 + idx * 0.25);
      body.add(spike);
    });
  });

  // Shaggy Crimson Mane Ruff
  const mane = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.68, 0.44, 12), maneMat);
  mane.position.set(0, 2.34, -0.06);
  body.add(mane);

  // Sculpted Kobold Wolf-Lord Head + Snout + Pointed Ears + Glowing Amber Eyes
  const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.31, 1), furMat);
  head.position.set(0, 2.58, 0.14);
  head.castShadow = true;
  body.add(head);

  const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.18, 0.42, 8), furMat);
  snout.rotation.x = Math.PI * 0.52;
  snout.position.set(0, 2.52, 0.42);
  body.add(snout);

  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.09, 0.32), maneMat);
  jaw.position.set(0, 2.40, 0.36);
  body.add(jaw);

  // Pointed Wolf Ears + Crown Horns
  [-0.22, 0.22].forEach(x => {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.34, 6), furMat);
    ear.position.set(x, 2.86, 0.06);
    ear.rotation.z = x > 0 ? -0.32 : 0.32;
    body.add(ear);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 10), eyeMat);
    eye.position.set(x * 0.55, 2.62, 0.39);
    body.add(eye);
  });

  // Right Arm Pivot (Phase 1 Massive Bone Axe -> Phase 2 Gleaming 2.4m Nodachi)
  const rightArm = new THREE.Group();
  rightArm.position.set(0.84, 2.08, 0.06);
  body.add(rightArm);
  const rLimb = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.94, 10), furMat);
  rLimb.position.set(0, -0.44, 0.12);
  rLimb.rotation.x = -0.3;
  rLimb.castShadow = true;
  rightArm.add(rLimb);
  const rBracer = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.13, 0.36, 10), ironMat);
  rBracer.position.set(0, -0.66, 0.22);
  rBracer.rotation.x = -0.3;
  rightArm.add(rBracer);

  // Phase 1: Sculpted Crescent Bone Cleaver Axe
  const axeGroup = new THREE.Group();
  axeGroup.position.set(0, -0.82, 0.32);
  axeGroup.rotation.x = Math.PI * 0.42;
  rightArm.add(axeGroup);
  const axeHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 2.35, 10), boneMat);
  axeHandle.position.y = 0.72;
  axeHandle.castShadow = true;
  axeGroup.add(axeHandle);
  const axeBlade = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.08, 12, 1, false, -Math.PI * 0.4, Math.PI * 0.8), ironMat);
  axeBlade.rotation.z = Math.PI / 2;
  axeBlade.position.set(0.16, 1.56, 0);
  axeBlade.castShadow = true;
  axeGroup.add(axeBlade);
  const axeEdge = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.12, 0.095), brassMat);
  axeEdge.position.set(0.24, 1.56, 0);
  axeGroup.add(axeEdge);

  // Phase 2: Curved 2.4m Crimson-Sheen Nodachi (Hidden in Phase 1 -> Unsheathed at 25% HP!)
  const nodachiGroup = new THREE.Group();
  nodachiGroup.position.set(0, -0.82, 0.34);
  nodachiGroup.rotation.x = Math.PI * 0.4;
  nodachiGroup.visible = false;
  rightArm.add(nodachiGroup);
  const nodachiMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    metalness: 0.98,
    roughness: 0.08,
    emissive: 0xd92644,
    emissiveIntensity: 1.4
  });
  const nodachiBlade = new THREE.Mesh(new THREE.BoxGeometry(0.09, 2.45, 0.026), nodachiMat);
  nodachiBlade.position.y = 1.38;
  nodachiBlade.castShadow = true;
  nodachiGroup.add(nodachiBlade);
  const nodachiTip = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.28, 4), nodachiMat);
  nodachiTip.position.y = 2.74;
  nodachiTip.rotation.y = Math.PI / 4;
  nodachiGroup.add(nodachiTip);
  const nodachiTsuba = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.04, 14), brassMat);
  nodachiTsuba.position.y = 0.15;
  nodachiGroup.add(nodachiTsuba);
  const nodachiHilt = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.044, 0.58, 10), maneMat);
  nodachiHilt.position.y = -0.15;
  nodachiGroup.add(nodachiHilt);

  // Left Arm + Riveted Iron Round Shield
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.84, 2.08, 0.06);
  body.add(leftArm);
  const lLimb = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.92, 10), furMat);
  lLimb.position.set(0, -0.42, 0.1);
  leftArm.add(lLimb);

  const shield = new THREE.Group();
  shield.position.set(-0.22, -0.60, 0.40);
  const shieldDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.74, 0.09, 24), ironMat);
  shieldDisc.rotation.x = Math.PI * 0.5;
  shieldDisc.castShadow = true;
  shield.add(shieldDisc);
  const shieldRim = new THREE.Mesh(new THREE.TorusGeometry(0.73, 0.045, 10, 28), brassMat);
  shield.add(shieldRim);
  const shieldBoss = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.26, 10), brassMat);
  shieldBoss.rotation.x = Math.PI * 0.5;
  shieldBoss.position.z = 0.12;
  shield.add(shieldBoss);
  leftArm.add(shield);

  return { root, body, pose: body, rightArm, leftArm, axeGroup, nodachiGroup, shield, furMat, ironMat, eyeMat };
}

/* =========================================================
 * MAIN GAME ENGINE CLASS
 * ========================================================= */
export class Floor001SliceGame {
  constructor({ canvas, hud }) {
    this.canvas = canvas;
    this.hud = hud;
    this.audio = new SaoAudioEngine();
    this.gltfLoader = new GLTFLoader();

    this.state = 'menu';
    this.weaponKey = 'sword';
    this.ironman = false;
    this.lockOn = true;

    this.keys = {};
    this.inputBuffer = null;
    this.hitstopTimer = 0;
    this.shakeAmp = 0;
    this.elapsedFight = 0;
    this.parryCount = 0;
    this.switchCount = 0;

    this.sparks = [];
    this.shatterShards = [];
    this.shockwaves = [];
    this.thrownProps = [];
    this._victoryTimers = [];
    this._hitstopRendered = false;
    this._projVec = new THREE.Vector3();

    this._initRenderer();
    this.lightTrace=skillLight(this.scene);
    mountBar(id=>{
      if (this.state==='playing') this._queueAction('skill',id);
    });
    this.sight = createSeeThrough({ tubeBase: 0.5, tubeGrow: 0.7 });   // 柱子很粗，洞要大到看得見英雄全身
    this._buildArena();
    this.duelCam = createDuelCamera({ pillars: this.pillars, wall: this.arenaRadius + 1 });
    this._initEntities();
    this._initVfxPools();
    this._bindInputs();
    this._tryLoadCustomGlbs();

    this.clock = new THREE.Clock();
    this._loop = this._loop.bind(this);
    this._loop(performance.now());
  }

  _initRenderer() {
    this._contextLost = false;
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this._contextLost = true;
    }, false);
    this.renderer.domElement.addEventListener('webglcontextrestored', () => {
      this._contextLost = false;
      this._hitstopRendered = false;
      this.renderer.shadowMap.needsUpdate = true;
    }, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.24;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0c1018);
    this.scene.fog = new THREE.FogExp2(0x0d121d, 0.0175);
    this.scene.environment = createCathedralEnvMap(this.renderer);
    this.scene.environmentIntensity = 0.92;

    this.camera = new THREE.PerspectiveCamera(LENS, 1, 0.1, 120);
    this.camera.position.set(0, 5.8, 16.0);
    this.camLook = new THREE.Vector3(0, 2.0, -4);
    this.camBlend = 0;
    this.camForward = new THREE.Vector3();
    this.camRight = new THREE.Vector3();

    // Post-Processing Composer with Selective HDR UnrealBloom
    const initW = this.canvas.clientWidth || window.innerWidth;
    const initH = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(initW, initH, false);
    this.camera.aspect = initW / initH;
    this.camera.updateProjectionMatrix();

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(initW, initH), 0.44, 0.58, 0.72);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    this.budget = createBudget(this.renderer, (w,h,ratio) => {
      this.camera.aspect = w/h;
      this.camera.updateProjectionMatrix();
      this.composer.setPixelRatio(ratio);
      this.composer.setSize(w,h);
      if (this._emberUniforms) this._emberUniforms.uScale.value = h * 0.5 * ratio;
      this._measureHud();
    });
  }

  _buildArena() {
    this.arenaRadius = 21.0;

    // 1. Cinema Warm-vs-Cool Dual Lighting Architecture
    this.scene.add(new THREE.HemisphereLight(0x88aae0, 0x3f2818, 0.85));

    // Overhead Cold Moonlight Key Light (casts crisp soft cathedral shadows)
    const moonKey = new THREE.DirectionalLight(0xd4e6ff, 1.65);
    moonKey.position.set(5, 24, 6);
    moonKey.castShadow = true;
    moonKey.shadow.mapSize.setScalar(matchMedia("(pointer:coarse)").matches ? 1024 : 2048);
    moonKey.shadow.bias = -0.0004;
    moonKey.shadow.camera.near = 2;
    moonKey.shadow.camera.far = 60;
    moonKey.shadow.camera.left = -24;
    moonKey.shadow.camera.right = 24;
    moonKey.shadow.camera.top = 24;
    moonKey.shadow.camera.bottom = -24;
    this.scene.add(moonKey);

    // Subtle Warm Firelight Rim Back-Fill
    const warmRim = new THREE.DirectionalLight(0xffa95c, 0.72);
    warmRim.position.set(-12, 9, -14);
    this.scene.add(warmRim);

    // 2. Wet/Dry Basalt Cathedral Floor + Inlaid Brass Aincrad Medallion
    const floorPBR = makeCathedralFloorPBR();
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorPBR.map,
      normalMap: floorPBR.normalMap,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: floorPBR.roughnessMap,
      roughness: 0.92,
      metalness: 0.22
    });
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(this.arenaRadius + 1.8, this.arenaRadius + 1.8, 0.6, 64), floorMat);
    floor.position.y = -0.3;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const medallionTex = makeAincradMedallionTexture();
    const medallion = new THREE.Mesh(
      new THREE.PlaneGeometry(24.5, 24.5),
      new THREE.MeshStandardMaterial({
        map: medallionTex,
        transparent: true,
        opacity: 0.65,
        roughness: 0.25,
        metalness: 0.85,
        depthWrite: false
      })
    );
    medallion.rotation.x = -Math.PI / 2;
    medallion.position.y = 0.015;
    medallion.receiveShadow = true;
    this.scene.add(medallion);

    // 3. Textured Gothic Ashlar Rotunda Wall + Stone Cornices
    const wallPBR = makeGothicStonePBR(14, 4);
    const wallMat = new THREE.MeshStandardMaterial({
      map: wallPBR.map,
      normalMap: wallPBR.normalMap,
      normalScale: new THREE.Vector2(1.2, 1.2),
      roughness: 0.82,
      metalness: 0.14,
      side: THREE.BackSide
    });
    // 圓環的截面與段數。手機上這些環只有幾個像素粗
    const round = (r, tube, across, along, arc) => new THREE.TorusGeometry(r, tube, ...(PHONE ? [Math.ceil(across / 2), Math.ceil(along * .65)] : [across, along]), arc);
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(this.arenaRadius + 1.2, this.arenaRadius + 1.2, 22, 48, 1, true), wallMat);
    wall.position.y = 11;
    this.scene.add(wall);

    const stoneTrimMat = new THREE.MeshStandardMaterial({
      map: wallPBR.map,
      normalMap: wallPBR.normalMap,
      color: 0xbec5d4,
      roughness: 0.72,
      metalness: 0.18
    });
    const bronzeTrimMat = new THREE.MeshStandardMaterial({ color: 0xc9a96e, roughness: 0.28, metalness: 0.88 });
    const wroughtIronMat = new THREE.MeshStandardMaterial({ color: 0x252830, roughness: 0.38, metalness: 0.84 });

    // Upper Stone Cornice Gallery Ring + Vault Ceiling Ring
    [9.2, 16.5].forEach(y => {
      const cornice = new THREE.Mesh(round(this.arenaRadius + 0.8, 0.42, 10, 48), stoneTrimMat);
      cornice.rotation.x = Math.PI / 2;
      cornice.position.y = y;
      this.scene.add(cornice);
    });

    // 4. Illuminated Moonlit Rose-Window Oculus + Volumetric Moonlight Shaft
    const oculusRing = new THREE.Mesh(round(6.8, 0.55, 12, 36), stoneTrimMat);
    oculusRing.rotation.x = Math.PI / 2;
    oculusRing.position.y = 21.6;
    this.scene.add(oculusRing);

    const oculusGlow = new THREE.Mesh(
      new THREE.CircleGeometry(6.6, 36),
      new THREE.MeshBasicMaterial({ color: 0x8bb8ff, transparent: true, opacity: 0.42, side: THREE.DoubleSide })
    );
    oculusGlow.rotation.x = Math.PI / 2;
    oculusGlow.position.y = 21.8;
    this.scene.add(oculusGlow);

    // Volumetric Moonlight God-Ray Cone streaming to Arena Center
    const rayGeo = new THREE.CylinderGeometry(5.8, 11.8, 21.5, 32, 1, true);
    const rayMat = new THREE.MeshBasicMaterial({
      color: 0x7da8e8,
      transparent: true,
      opacity: 0.075,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    // 光柱越靠近輪廓越淡，兩側才不會有一條直邊
    rayMat.onBeforeCompile = s => {
      s.vertexShader = 'varying vec3 vOut, vEye;\n' + s.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\nvOut = normalMatrix * normal; vEye = -mvPosition.xyz;');
      s.fragmentShader = 'varying vec3 vOut, vEye;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nfloat facing = abs(dot(normalize(vOut), normalize(vEye))); diffuseColor.a *= facing * facing;');
    };
    const moonShaft = new THREE.Mesh(rayGeo, rayMat);
    moonShaft.position.y = 10.8;
    this.scene.add(moonShaft);

    // 5. 12 Fluted Gothic Columns + Pointed Arches + Vault Ribs + Sculpted Torch Braziers
    const pillarMap = wallPBR.map.clone();
    pillarMap.repeat.set(2, 5);
    pillarMap.needsUpdate = true;
    const pillarNormal = wallPBR.normalMap.clone();
    pillarNormal.repeat.set(2, 5);
    pillarNormal.needsUpdate = true;
    const pillarPBR = { map: pillarMap, normalMap: pillarNormal };
    const pillarMat = new THREE.MeshStandardMaterial({
      map: pillarPBR.map,
      normalMap: pillarPBR.normalMap,
      normalScale: new THREE.Vector2(1.1, 1.1),
      color: 0xd0d4de,
      roughness: 0.70,
      metalness: 0.16
    });

    const flameCoreMat = new THREE.MeshBasicMaterial({ color: 0xfff0b8 });
    const flameOuterMat = new THREE.MeshBasicMaterial({ color: 0xff7b24, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
    const coalMat = new THREE.MeshStandardMaterial({ color: 0x3b1206, emissive: 0xff5a12, emissiveIntensity: 2.6 });
    const torchGlowTex = makeGlowSpriteTex('rgba(255,225,145,0.85)', 'rgba(255,110,25,0.28)');

    this.pillars = [];
    this.torches = [];
    this.torchLights = [];

    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + Math.PI / 12;
      const px = Math.cos(a) * 16.8;
      const pz = Math.sin(a) * 16.8;
      this.pillars.push({ x: px, z: pz, r: 1.25 });

      const colGroup = new THREE.Group();
      colGroup.position.set(px, 0, pz);
      colGroup.rotation.y = -a + Math.PI / 2;

      // Stepped Octagonal Stone Plinth Base
      const base1 = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.48, 0.55, 8), stoneTrimMat);
      base1.position.y = 0.275;
      base1.receiveShadow = true;
      colGroup.add(base1);

      const base2 = new THREE.Mesh(new THREE.CylinderGeometry(1.16, 1.28, 0.55, 8), stoneTrimMat);
      base2.position.y = 0.82;
      colGroup.add(base2);

      // Fluted Octagonal Shaft
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.02, 14.4, 8, 1, true), pillarMat);
      shaft.position.y = 8.2;
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      colGroup.add(shaft);

      // Gilded Brass Architectural Rings
      [1.2, 6.2, 14.8].forEach(ry => {
        const ring = new THREE.Mesh(round(0.98, 0.055, 8, 16), bronzeTrimMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = ry;
        colGroup.add(ring);
      });

      // Flared Gothic Capital
      const capital = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 0.94, 1.25, 8), stoneTrimMat);
      capital.position.y = 15.8;
      colGroup.add(capital);

      // Cathedral Ceiling Vault Rib arching from Capital toward Moonlit Oculus
      const ribLen = 11.4;
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.52, ribLen), stoneTrimMat);
      rib.position.set(0, 18.8, -5.0);
      rib.rotation.x = -0.48;
      colGroup.add(rib);

      // Sculpted Wrought-Iron Wall Brazier Sconce facing inward
      const sconceZ = -1.18;
      const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.72), wroughtIronMat);
      bracket.position.set(0, 3.15, sconceZ + 0.22);
      colGroup.add(bracket);

      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.18, 0.44, 8), wroughtIronMat);
      bowl.position.set(0, 3.42, sconceZ);
      colGroup.add(bowl);

      const coals = new THREE.Mesh(new THREE.SphereGeometry(0.28, ...(PHONE ? [6, 3] : [8, 6])), coalMat);
      coals.scale.set(1, 0.45, 1);
      coals.position.set(0, 3.64, sconceZ);
      colGroup.add(coals);

      // 火焰與光暈的位置，12 座火盆在迴圈後一起畫
      colGroup.updateMatrixWorld();
      this.torches.push({
        flame: colGroup.localToWorld(new THREE.Vector3(0, 3.72, sconceZ)), halo: colGroup.localToWorld(new THREE.Vector3(0, 4.05, sconceZ)),
        turn: colGroup.rotation.y, phase: i * 1.15
      });
      this.scene.add(colGroup);

      // Connecting Gothic Arch Beam between Pillar i and Pillar i+1
      const nextA = ((i + 1) / 12) * Math.PI * 2 + Math.PI / 12;
      const midA = (a + nextA) / 2;
      const archSpan = new THREE.Mesh(round(4.35, 0.34, 8, 16, Math.PI), stoneTrimMat);
      archSpan.position.set(Math.cos(midA) * 16.8, 15.2, Math.sin(midA) * 16.8);
      archSpan.rotation.y = -midA + Math.PI / 2;
      this.scene.add(archSpan);

      // 4 Warm Dynamic Fire PointLights (60fps budget, high luminance falloff)
      if (i % 3 === 0) {
        const tx = Math.cos(a) * 15.3;
        const tz = Math.sin(a) * 15.3;
        const pl = new THREE.PointLight(0xff8e36, 30, 28, 1.55);
        pl.position.set(tx, 4.2, tz);
        this.scene.add(pl);
        this.torchLights.push({ light: pl, phase: i * 1.7 });
      }
    }

    // Sculpted Dual-Layer Animated Flame Cones (triggers HDR Bloom cleanly!) + subtle halo
    const many = (geometry, material) => {
      const mesh = new THREE.InstancedMesh(geometry, material, this.torches.length);
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      return mesh;
    };
    this.flames = [
      many(new THREE.ConeGeometry(0.24, 0.88, 7).translate(0, 0.42, 0), flameOuterMat),
      many(new THREE.ConeGeometry(0.12, 0.56, 6).translate(0, 0.28, 0), flameCoreMat)
    ];
    this.halos = many(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({
      map: torchGlowTex, transparent: true, opacity: 0.52, depthWrite: false, blending: THREE.AdditiveBlending
    }));
    this._torchMeshes = [...this.flames, this.halos];

    // 6. Glowing Gothic Lancet Windows behind North Throne Dais (Dramatic Moonlit Backlight!)
    const windowGlowMat = new THREE.MeshBasicMaterial({ color: 0x7eb0ff });
    for (let w = -2; w <= 2; w++) {
      const wa = -Math.PI / 2 + w * 0.16;
      const wx = Math.cos(wa) * (this.arenaRadius + 0.9);
      const wz = Math.sin(wa) * (this.arenaRadius + 0.9);
      const winGroup = new THREE.Group();
      winGroup.position.set(wx, 8.8, wz);
      winGroup.lookAt(0, 8.8, 0);

      const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 8.2), windowGlowMat);
      winGroup.add(pane);
      // Gothic stone mullion crossbars over glass
      const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 8.4, 0.25), stoneTrimMat);
      const hBar1 = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.14, 0.25), stoneTrimMat);
      hBar1.position.y = 1.6;
      const hBar2 = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.14, 0.25), stoneTrimMat);
      hBar2.position.y = -1.6;
      winGroup.add(vBar, hBar1, hBar2);
      this.scene.add(winGroup);
    }

    // 7. Stepped North Boss Dais + Carved Obsidian Throne + Crimson Heraldic Banners
    const dais1 = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 6.2, 0.45, 24), stoneTrimMat);
    dais1.position.set(0, 0.22, -16.8);
    dais1.receiveShadow = true;
    this.scene.add(dais1);

    const dais2 = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.7, 0.45, 24), stoneTrimMat);
    dais2.position.set(0, 0.66, -17.3);
    dais2.receiveShadow = true;
    this.scene.add(dais2);

    const throneMat = new THREE.MeshStandardMaterial({ color: 0x2a1419, roughness: 0.45, metalness: 0.48 });
    const throneSeat = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.2, 2.0), throneMat);
    throneSeat.position.set(0, 1.48, -17.8);
    throneSeat.castShadow = true;
    this.scene.add(throneSeat);

    const throneBack = new THREE.Mesh(new THREE.BoxGeometry(3.2, 4.4, 0.5), throneMat);
    throneBack.position.set(0, 3.1, -18.6);
    throneBack.castShadow = true;
    this.scene.add(throneBack);

    const throneCrown = new THREE.Mesh(new THREE.ConeGeometry(1.2, 1.5, 4), bronzeTrimMat);
    throneCrown.position.set(0, 6.0, -18.6);
    throneCrown.rotation.y = Math.PI / 4;
    this.scene.add(throneCrown);

    // Hanging Crimson Guild Banners flanking Dais
    const bannerMat = new THREE.MeshStandardMaterial({ color: 0x6f1624, roughness: 0.78, metalness: 0.08, side: THREE.DoubleSide });
    [-4.8, 4.8].forEach(bx => {
      const banner = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 6.2), bannerMat);
      banner.position.set(bx, 6.4, -18.2);
      this.scene.add(banner);
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.8, 8), bronzeTrimMat);
      rod.rotation.z = Math.PI / 2;
      rod.position.set(bx, 9.5, -18.2);
      this.scene.add(rod);
    });

    // 8. South Monumental Relief Bronze Entry Doors
    const doorMat = new THREE.MeshStandardMaterial({ color: 0x523f2a, roughness: 0.36, metalness: 0.82 });
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(6.8, 8.8, 0.9), stoneTrimMat);
    doorFrame.position.set(0, 4.4, 21.1);
    this.scene.add(doorFrame);
    const door = new THREE.Mesh(new THREE.BoxGeometry(5.6, 7.8, 0.55), doorMat);
    door.position.set(0, 3.9, 20.7);
    this.scene.add(door);

    // 柱子、王座與旗幟擋在鏡頭和英雄之間時變透（共用模組 S21）
    for (const m of [pillarMat, stoneTrimMat, bronzeTrimMat, wroughtIronMat, throneMat, bannerMat, doorMat, coalMat, flameCoreMat, flameOuterMat, this.halos.material]) this.sight.patch(m);

    mergeStill(this.scene, [floor, wall, ...this.flames]);

    // 9. Floor 2 Azure Teleport Gate (materializes upon defeating Illfang)
    this.portalGroup = new THREE.Group();
    this.portalGroup.position.set(0, 3.0, -13.6);
    this.portalGroup.visible = false;
    const portalRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.35, 0.14, 14, 56),
      new THREE.MeshStandardMaterial({ color: 0x7ceeff, emissive: 0x38bdf8, emissiveIntensity: 2.8 })
    );
    const portalCore = new THREE.Mesh(
      new THREE.CircleGeometry(2.2, 36),
      new THREE.MeshBasicMaterial({ color: 0x9be7ff, transparent: true, opacity: 0.42, side: THREE.DoubleSide })
    );
    this.portalLight = new THREE.PointLight(0x5ce1ff, 28, 18, 1.6);
    this.portalGroup.add(portalRing, portalCore, this.portalLight);
    this.scene.add(this.portalGroup);

    // 10. Drifting Atmospheric Embers & Moonlight Dust Motes (GPU-animated)
    const eCount = 140;
    const ePos = new Float32Array(eCount * 3);
    for (let i = 0; i < eCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 2 + Math.random() * 17;
      ePos[i * 3] = Math.cos(a) * r;
      ePos[i * 3 + 1] = Math.random() * 14;
      ePos[i * 3 + 2] = Math.sin(a) * r;
    }
    const initH = this.canvas.clientHeight || window.innerHeight;
    this._emberUniforms = {
      uTime: { value: 0 },
      uScale: { value: initH * 0.5 * this.renderer.getPixelRatio() },
      uMap: { value: torchGlowTex }
    };
    const eMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: this._emberUniforms,
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform float uScale;
        void main() {
          vec3 p = position;
          p.y = 0.2 + mod(max(0.0, p.y - 0.2) + uTime * 0.55, 13.8);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = clamp(0.24 * uScale / max(-mv.z, 0.5), 1.0, 32.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        void main() {
          vec4 tex = texture2D(uMap, gl_PointCoord);
          gl_FragColor = vec4(tex.rgb, tex.a * 0.78);
        }
      `
    });
    this.arenaEmbers = new THREE.Points(
      new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(ePos, 3)),
      eMat
    );
    this.scene.add(this.arenaEmbers);
  }

  _initEntities() {
    this.playerRig = buildHeroRig(0x171a22, 0xc9a96e, WEAPONS[this.weaponKey], false);
    this.scene.add(this.playerRig.root);
    this.player = {
      x: 0, z: 7.4, yaw: Math.PI,
      hp: 1000, hpMax: 1000,
      crystals: 3,
      action: 'idle',
      timer: 0,
      comboStep: 0,
      hitApplied: false,
      invuln: 0,
      parryWindow: 0,
      switchCooldown: 0
    };

    this.allyRig = buildHeroRig(0x8c1e2e, 0xf3efe6, WEAPONS.rapier, true);
    this.scene.add(this.allyRig.root);
    this.ally = {
      x: -2.8, z: 7.8, yaw: Math.PI,
      aggroTimer: 0,
      attackCd: 0,
      dashTimer: 0
    };

    this.bossRig = buildIllfangRig();
    this.scene.add(this.bossRig.root);
    this.boss = {
      x: 0, z: -5.4, yaw: 0,
      hp: 4000, hpMax: 4000,
      phase: 1,
      state: 'idle',
      attackType: 'cleave',
      timer: 1.1,
      hitApplied: false,
      target: 'player'
    };
    this.bossPose = { ...POSES.rest, arm: [0, 0, 0] };

    // Place initial poses cleanly for the orbiting menu preview!
    this.playerRig.root.position.set(this.player.x, 0, this.player.z);
    this.playerRig.root.rotation.y = this.player.yaw;
    this.allyRig.root.position.set(this.ally.x, 0, this.ally.z);
    this.allyRig.root.rotation.y = this.ally.yaw;
    this.bossRig.root.position.set(this.boss.x, 0, this.boss.z);
    this.bossRig.root.rotation.y = this.boss.yaw;

    this._initTelegraph();

    // Boss intimidation crimson-amber rim light + subtle dark-red ground pressure ring
    this.bossAuraLight = new THREE.PointLight(0xff4828, 42, 14, 1.5);
    this.bossAuraLight.position.set(0, 3.2, 1.1);
    this.bossRig.root.add(this.bossAuraLight);

    this.bossPressureRing = new THREE.Mesh(
      new THREE.RingGeometry(1.55, 2.85, 48),
      new THREE.MeshBasicMaterial({ color: 0x991b2b, transparent: true, opacity: 0.28, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    this.bossPressureRing.rotation.x = -Math.PI / 2;
    this.bossPressureRing.position.y = 0.03;
    this.bossRig.root.add(this.bossPressureRing);

    // 回復的綠光從腳邊往上淡出，看得見主角和後面的 Boss
    const glow = new THREE.CylinderGeometry(0.75, 0.95, 1.9, 24, 4, true).translate(0, 0.95, 0);
    glow.setAttribute('color', new THREE.BufferAttribute(new Float32Array(glow.attributes.uv.count * 3).map((_, i) => (1 - glow.attributes.uv.getY(i / 3 | 0)) ** 2), 3));
    this.healAura = new THREE.Mesh(
      glow,
      new THREE.MeshBasicMaterial({ color: 0x34d399, vertexColors: true, transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    this.scene.add(this.healAura);
  }

  // 地面標示：扇形、直線道、圓形。只用一塊平面，由著色器畫出範圍、亮邊與進度，
  // 紅色內層填滿時就會命中，金色代表現在可以彈反。
  _initTelegraph() {
    const uniforms = {
      kind: { value: 0 }, reach: { value: 1 }, wide: { value: 1 }, wave: { value: 0 },
      progress: { value: 0 }, gold: { value: 0 }
    };
    // surface：這塊平面只畫在哪個圓台上，半徑 0 是整片地板
    const layer = (surface) => new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
        uniforms: { ...uniforms, surface: { value: surface } },
        vertexShader: `varying vec2 at, ground;
          void main() { vec4 w = modelMatrix * vec4(position, 1.); ground = w.xz; at = position.xz * vec2(length(modelMatrix[0].xyz), length(modelMatrix[2].xyz)); gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: `varying vec2 at, ground;
          uniform vec3 surface;
          uniform int kind; uniform float reach, wide, wave, progress, gold;
          void main() {
            if (surface.z > 0. && distance(ground, surface.xy) > surface.z) discard;
            float r = length(at), inside = reach - r, along = r / reach;   // inside：到邊界的公尺數
            if (kind == 0) inside = min(inside, abs(atan(at.x, at.y)) < wide ? r * sin(min(wide - abs(atan(at.x, at.y)), 1.57)) : -1.);
            if (kind == 1) { inside = min(wide - abs(at.x), min(at.y, reach - at.y)); along = at.y / reach; }
            float soft = max(fwidth(r), .01);
            float body = smoothstep(0., soft, inside);
            float edge = body * (1. - smoothstep(.1 + .08 * gold, .1 + .08 * gold + soft, inside));
            float fill = mix(along < progress ? .5 : .26, .24, gold);
            float ring = kind == 2 ? 1. - smoothstep(.1, .1 + soft, abs(r - wave + .1)) : 0.;
            float a = max(max(body * fill, edge * mix(.75, 1., gold)), ring * .6);
            if (a < .01) discard;
            vec3 red = vec3(.85, .06, .07), amber = vec3(1., .55, .08);
            gl_FragColor = vec4(mix(red, amber, gold * (1. - ring)) * mix(1., 1.5, edge * gold), a);
          }`
      })
    );
    this.telegraph = layer(new THREE.Vector3());
    for (const d of DAIS) {
      const top = layer(new THREE.Vector3(d.x, d.z, d.r));
      top.position.y = d.y - 0.02;   // 地板那塊在 0.05，檯面這塊在檯面上 0.03
      top.renderOrder = 1;
      this.telegraph.add(top);
    }
    this.telegraph.renderOrder = 1;
    this.telegraph.visible = false;
    this.scene.add(this.telegraph);

    // 可以彈反的瞬間，武器上的閃光
    this.parryGlint = new THREE.Sprite(new THREE.SpriteMaterial({
      map: makeGlowSpriteTex('rgba(255,255,255,1)', 'rgba(255,214,120,0.75)'),
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending
    }));
    this.parryGlint.visible = false;
    this.parryGlint.renderOrder = 5;
    this.scene.add(this.parryGlint);
  }

  _hideTelegraph() {
    this.telegraph.visible = false;
    this.parryGlint.visible = false;
  }

  _showTelegraph(b, progress, open) {
    const shape = attackShape(b.attackType, b.phase);
    const u = this.telegraph.material.uniforms;
    const size = 2 * (shape.wave || shape.reach || shape.length) + 0.4;
    this.telegraph.visible = true;
    this.telegraph.position.set(b.x, 0.05, b.z);
    this.telegraph.rotation.y = b.yaw;
    this.telegraph.scale.set(size, 1, size);
    u.kind.value = ['arc', 'lane', 'circle'].indexOf(shape.type);
    u.reach.value = shape.reach || shape.length;
    u.wide.value = shape.half || 0;
    u.wave.value = shape.wave || 0;
    u.progress.value = progress;
    u.gold.value = open ? 1 : 0;
    this.parryGlint.visible = open;
    if (open) {
      const grip = b.phase === 2 ? this.bossRig.nodachiGroup : this.bossRig.axeGroup;
      grip.localToWorld(this.parryGlint.position.set(0, 1.6, 0));
      this.parryGlint.scale.setScalar(this.still ? 0.9 : 0.9 + Math.sin(this.elapsedFight * 40) * 0.2);
    }
  }

  // Boss 血條以下、畫面中央的技能鈕以上，才算看得見
  _measureHud() {
    const box = (q) => document.querySelector(q)?.getBoundingClientRect();
    const bar = box('.boss-hud'), skills = box('#skill-bar'), h = window.innerHeight, mid = window.innerWidth / 2;
    const area = {};
    if (bar?.height) area.top = 1 - 2 * (bar.bottom + 4) / h;
    if (skills?.height && skills.left < mid && skills.right > mid) area.bottom = 2 * (skills.top - 2) / h - 1;
    this.duelCam?.setSafe(area);
  }

  // 三種前搖各用一個現有音效
  _playWindup(kind) {
    const { sfx, ctx, muted } = this.audio;
    if (!ctx || muted) return;
    const pan = Math.max(-0.7, Math.min(0.7, (this.boss.x - this.player.x) / 14));
    if (kind === 'cleave') sfx.play('equip_weapon', { gain: 0.8, rate: 0.72, pan });
    else if (kind === 'charge') sfx.play('boss_step', { gain: 0.9, rate: 1.25, pan });
    else sfx.play('boss_gate_open', { gain: 0.7, rate: 1.1, pan });
  }

  _poseBoss(name, rate, dt) {
    const to = POSES[name], now = this.bossPose, k = -Math.expm1(-rate * dt);
    for (const key of ['lean', 'twist', 'lift', 'shield']) now[key] += (to[key] - now[key]) * k;
    for (let i = 0; i < 3; i++) now.arm[i] += (to.arm[i] - now.arm[i]) * k;
    const { pose, rightArm, leftArm } = this.bossRig;
    pose.rotation.set(now.lean, now.twist, 0);
    pose.position.y = now.lift;
    rightArm.rotation.set(...now.arm);
    leftArm.rotation.y = -now.shield;
  }

  _initVfxPools() {
    // 普攻的劍光用共用模組：刃口亮、尾端淡出，不會蓋住 Boss 和地面標示
    this.trail = createSwordTrail({
      THREE, scene: this.scene, camera: this.camera, level: PHONE ? 'phone' : 'full',
      colors: Object.fromEntries(Object.entries(WEAPONS).map(([key, w]) => [key, { color: w.trailHex, inner: 0.55 }]))
    });
    this.sparkBits = createBits(this.scene, new THREE.OctahedronGeometry(1, 0).scale(0.016, 0.016, 0.17), 320);
    this.shardBits = createBits(this.scene, new THREE.TetrahedronGeometry(0.22, 0), 380, { fade: true });
    this._poseSpark = (pen, p) => {
      pen.lookAt(p.x + p.vx, p.y + p.vy, p.z + p.vz);
      const left = Math.min(1, p.life / 0.3);
      pen.scale.set(0.4 + 0.6 * left, 0.4 + 0.6 * left, left);
    };
    this._poseShard = (pen, p) => {
      pen.rotation.set(p.age * 4.5, p.age * 3.2, 0);
      return 0.96 * Math.min(1, p.life * 0.7);
    };
  }

  async _tryLoadCustomGlbs(onlySlot = null) {
    // 1. Player (Kirito — 360° PBR GPU auto-skinned SkinnedMesh + sword welded directly to RightHand bone!)
    if (!onlySlot || onlySlot === 'player') {
      const rig = this.playerRig;
      const pRes = await loadLight('player_swordsman', { targetHeight: 1.74, role: 'player' });
      // 載入途中換了武器，這一份就不用了，不然會疊成兩個主角
      if (pRes && rig !== this.playerRig) release(pRes.group);
      else if (pRes) {
        this.playerGlbRig = pRes;
        this.playerRig.body.visible = false;
        this.playerRig.root.add(pRes.group);

        // Parent weaponGroup directly to Kirito's articulated RightHand bone so arm + sword swing as one!
        if (pRes.rightHandBone) {
          this.playerRig.armPivot.visible = false;
          pRes.rightHandBone.add(this.playerRig.weaponGroup);
          this.playerRig.weaponGroup.position.set(0.01, -0.02, 0.02);
          this.playerRig.weaponGroup.rotation.set(Math.PI * 0.44, 0, 0.10);
        } else {
          this.playerRig.root.add(this.playerRig.armPivot);
          this.playerRig.armPivot.children.forEach(ch => {
            if (ch !== this.playerRig.weaponGroup) ch.visible = false;
          });
          this.playerRig.armPivot.position.set(-0.32, 0.89, 0.05);
          this.playerRig.weaponGroup.position.set(0, 0, 0);
          this.playerRig.weaponGroup.rotation.set(Math.PI * 0.34, 0, 0.18);
        }
        this.playerRig.bladeBase.position.set(0, 0.08, 0);
        this.playerRig.bladeTip.position.set(0, 1.05, 0);

        const wepFile = this.weaponKey === 'rapier' ? 'weapon_rapier' : 'weapon_straight_sword';
        const wepRole = this.weaponKey === 'rapier' ? 'weapon_rapier' : 'weapon_sword';
        const wRes = await loadLight(wepFile, { targetHeight: 1.24, role: wepRole });
        if (wRes && rig !== this.playerRig) release(wRes.group);
        else if (wRes) {
          this.playerRig.weaponGroup.children.forEach(ch => {
            if (ch !== this.playerRig.bladeTip && ch !== this.playerRig.bladeBase) ch.visible = false;
          });
          wRes.group.position.set(0, -0.14, 0);
          this.playerRig.weaponGroup.add(wRes.group);
          this.playerRig.bladeMat = wRes.material;
        }
        if (rig === this.playerRig) pRes.updatePose?.({ speed: 0, time: 0, combatReady: true });
      }
    }

    // 2. AI Ally (Asuna — 360° PBR GPU auto-skinned SkinnedMesh + Rapier welded to RightHand bone!)
    if (!onlySlot || onlySlot === 'ally') {
      const aRes = await loadLight('ally_rapier_fencer', { targetHeight: 1.64, role: 'ally' });
      if (aRes && this.allyRig) {
        this.allyGlbRig = aRes;
        this.allyRig.body.visible = false;
        this.allyRig.root.add(aRes.group);

        if (aRes.rightHandBone) {
          this.allyRig.armPivot.visible = false;
          aRes.rightHandBone.add(this.allyRig.weaponGroup);
          this.allyRig.weaponGroup.position.set(0.01, -0.02, 0.02);
          this.allyRig.weaponGroup.rotation.set(Math.PI * 0.48, 0, 0.08);
        } else {
          this.allyRig.root.add(this.allyRig.armPivot);
          this.allyRig.armPivot.children.forEach(ch => {
            if (ch !== this.allyRig.weaponGroup) ch.visible = false;
          });
          this.allyRig.armPivot.position.set(-0.39, 0.82, 0.04);
          this.allyRig.weaponGroup.position.set(0, 0, 0);
          this.allyRig.weaponGroup.rotation.set(Math.PI * 0.42, 0, 0.20);
        }

        const rRes = await loadLight('weapon_rapier', { targetHeight: 1.22, role: 'weapon_rapier' });
        if (rRes) {
          this.allyRig.weaponGroup.children.forEach(ch => {
            if (ch !== this.allyRig.bladeTip && ch !== this.allyRig.bladeBase) ch.visible = false;
          });
          rRes.group.position.set(0, -0.18, 0);
          this.allyRig.weaponGroup.add(rRes.group);
        }
        if (aRes.updatePose) aRes.updatePose({ speed: 0, time: 0, combatReady: true });
      }
    }

    // 3. Floor 001 Boss (Illfang — CANON 4.55m towering Kobold Lord + 3.85m Bone Axe & giant Buckler!)
    if (!onlySlot || onlySlot === 'boss') {
      const bRes = await loadLight('boss_illfang', { targetHeight: 4.55, role: 'boss', enableAutoRig: false });
      if (bRes && this.bossRig) {
        // 身體、武器與盾放在同一個群組，前搖時一起傾斜
        const pose = this.bossRig.pose = new THREE.Group();
        this.bossRig.root.add(pose);
        pose.add(this.bossRig.rightArm);
        this.bossRig.rightArm.children.forEach(ch => {
          if (ch !== this.bossRig.axeGroup && ch !== this.bossRig.nodachiGroup) ch.visible = false;
        });
        // Exact Illfang clawed right-fist socket scaled 1.60x for 4.55m titan frame (-X = character's right)
        this.bossRig.rightArm.position.set(-1.37, 1.66, 0.12);
        this.bossRig.axeGroup.position.set(0, 0, 0);
        this.bossRig.axeGroup.rotation.set(0.24, Math.PI, -0.12);
        this.bossRig.nodachiGroup.position.set(0, 0, 0);
        this.bossRig.nodachiGroup.rotation.set(0.28, 0, -0.16);

        pose.add(this.bossRig.leftArm);
        this.bossRig.leftArm.children.forEach(ch => {
          if (ch !== this.bossRig.shield) ch.visible = false;
        });
        // Strap colossal riveted round buckler flush onto Illfang's 4.55m left forearm bracer
        this.bossRig.leftArm.position.set(1.32, 2.15, 0.28);
        this.bossRig.shield.scale.setScalar(1.62);
        this.bossRig.shield.position.set(0.36, 0.0, 0.02);
        this.bossRig.shield.rotation.set(0, 1.05, 0);

        this.bossRig.body.visible = false;
        this.bossRig.glbMesh = bRes.group;
        // 模型的中心算進了長尾巴，往後移才會讓腳站在 Boss 的座標上，手也才握得到武器
        bRes.group.position.z = -1.1;
        this.bossAuraLight.position.z = 0;
        pose.add(this.bossAuraLight);
        pose.add(bRes.group);

        const axeRes = await loadLight('weapon_bone_axe', { targetHeight: 3.85, role: 'weapon_axe' });
        if (axeRes) {
          this.bossRig.axeGroup.children.forEach(ch => { ch.visible = false; });
          // Grip leather handle cleanly inside Illfang's giant fist (3.85m cleaver towering upright!)
          axeRes.group.position.set(0, -0.84, 0);
          this.bossRig.axeGroup.add(axeRes.group);
        }
        const nodRes = await loadLight('weapon_nodachi', { targetHeight: 4.15, role: 'weapon_nodachi' });
        if (nodRes) {
          this.bossRig.nodachiGroup.children.forEach(ch => { ch.visible = false; });
          nodRes.group.position.set(0, -0.72, 0);
          this.bossRig.nodachiGroup.add(nodRes.group);
        }
        // 繞到 Boss 背後時他會擋在鏡頭與英雄之間，和柱子一樣用共用的透視處理
        const mats = new Set();
        pose.traverse(m => { if (m.isMesh) [m.material].flat().forEach(one => mats.add(one)); });
        mats.forEach(one => this.sight.patch(one));
      }

      // 4. Twin Ruin Kobold Sentinel Honor Guards flanking Illfang's Dais (hulking 2.65m wolf-knights)
      if (!this._sentinelsLoaded) {
        this._sentinelsLoaded = true;
        const s1 = await loadLight('minion_kobold_sentinel', { targetHeight: 2.65, role: 'minion', enableAutoRig: false });
        if (s1) {
          s1.group.position.set(MINIONS[0].x, 0.05, MINIONS[0].z);
          s1.group.rotation.y = 0.38;
          s1.group.traverse(m => { if (m.isMesh) this.sight.patch(m.material); });
          this.scene.add(s1.group);
          const s2 = s1.group.clone();
          splitShade(s2);
          s2.position.set(MINIONS[1].x, 0.05, MINIONS[1].z);
          s2.rotation.y = -0.38;
          this.scene.add(s2);
        }
      }
    }
  }

  setWeapon(key) {
    if (!WEAPONS[key]) return;
    this.weaponKey = key;
    const spec = WEAPONS[key];
    this.scene.remove(this.playerRig.root);
    release(this.playerRig.root);
    this.playerGlbRig = null;
    this.playerRig = buildHeroRig(0x171a22, 0xc9a96e, spec, false);
    this.playerRig.root.position.set(this.player.x, 0, this.player.z);
    this.playerRig.root.rotation.y = this.player.yaw;
    this.scene.add(this.playerRig.root);
    this._tryLoadCustomGlbs('player');
  }

  setIronman(flag) {
    this.ironman = !!flag;
  }

  setMuted(flag) {
    this.audio.setMuted(!!flag);
  }

  _projectToScreen(wx, wy, wz) {
    this._projVec.set(wx, wy, wz).project(this.camera);
    const inFront = this._projVec.z < 1.0 && this._projVec.z > -1.0;
    const x = (this._projVec.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-this._projVec.y * 0.5 + 0.5) * window.innerHeight;
    return { x, y, visible: inFront };
  }

  startFight() {
    for (const tid of this._victoryTimers) clearTimeout(tid);
    this._victoryTimers.length = 0;

    this.audio.init();
    this.audio.setPhase(1);
    this.audio.startBgm({ track: 'boss', fadeInMs: 1200, restart: true });

    this.state = 'playing';
    this.inputBuffer=null;
    this.lightTrace.clear();
    this.elapsedFight = 0;
    this.parryCount = 0;
    this.switchCount = 0;
    this.hitstopTimer = 0;
    this._hitstopRendered = false;
    this.shakeAmp = 0;
    this._lastStepHalf = 0;
    this._lastBossStepHalf = 0;
    this.portalGroup.visible = false;
    // 上一場的震波、拋出武器與殘留粒子不可留到這一場，鎖定也要重新開啟
    for (const sw of this.shockwaves) this._dropShockwave(sw);
    this.shockwaves.length = 0;
    for (const tp of this.thrownProps) this.scene.remove(tp.mesh);
    this.thrownProps.length = 0;
    this.sparks.length = 0;
    this.shatterShards.length = 0;
    this.sparkBits.mesh.count = 0;
    this.sparkBits.mesh.visible = false;
    this.shardBits.mesh.count = 0;
    this.shardBits.mesh.visible = false;
    this.trail.clear();
    this.healAura.material.opacity = 0;
    this.keys = {};
    this.lockOn = true;
    this.hud.setLockOn(true);
    this._hideTelegraph();
    this.duelCam.reset();
    this.camBlend = 0;

    Object.assign(this.player, {
      x: 0, z: 7.4, yaw: Math.PI,
      hp: 1000, hpMax: 1000, crystals: 3,
      action: 'idle', timer: 0, comboStep: 0,
      hitApplied: false, invuln: 0, parryWindow: 0, switchCooldown: 0
    });
    Object.assign(this.ally, { x: -2.8, z: 7.8, yaw: Math.PI, aggroTimer: 0, attackCd: 0.8, dashTimer: 0 });
    this.bossRig.root.visible = true;
    this.bossRig.axeGroup.visible = true;
    this.bossRig.shield.visible = true;
    this.bossRig.nodachiGroup.visible = false;
    Object.assign(this.boss, {
      x: 0, z: -5.4, yaw: 0,
      hp: 4000, hpMax: 4000, phase: 1,
      state: 'stalk', timer: 1.0, hitApplied: false, target: 'player'
    });

    this.hud.onStart();
    this._measureHud();
    this.hud.showBanner('FLOOR 001 · BOSS ENCOUNTER', '狗頭人領主・伊爾方 — ILLFANG THE KOBOLD LORD');
  }

  _bindInputs() {
    window.addEventListener('keydown', (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.repeat || this.state !== 'playing') return;
      if (e.target.closest?.('button,a') && ['Space','Enter'].includes(e.code)) return;
      if (e.code === 'Space' || e.code === 'Tab') e.preventDefault();
      this.keys[e.code] = true;
      this.press(e.code);
    });
    window.addEventListener('keyup', (e) => { this.keys[e.code] = false; });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.state !== 'playing') return;
      if (e.pointerType === 'touch') return;
      if (e.button === 0) this._queueAction('attack');
      if (e.button === 2) this._queueAction('parry');
    });
  }

  press(code) {
    if (this.state !== 'playing') return;
    const id=readSlot(code);
    if (id!==null) return this._queueAction('skill',id);
    const action = {Space:'dodge', KeyE:'skill', guard:'parry', strike:'attack'}[code];
    if (action) this._queueAction(action);
    if (code === 'KeyQ') this._triggerSwitch();
    if (code === 'KeyF') this._triggerHeal();
    if (code === 'Tab') {
      this.lockOn = !this.lockOn;
      this.hud.setLockOn(this.lockOn);
    }
  }

  _queueAction(action, lesson=null) {
    this.inputBuffer = { action, lesson, expires: this.elapsedFight + .14 };
  }

  _consumeBuffer() {
    if (!this.inputBuffer) return;
    if (this.elapsedFight > this.inputBuffer.expires) {
      this.inputBuffer = null;
      return;
    }
    const {action:act,lesson} = this.inputBuffer;
    if (this.player.action === 'idle') {
      this.inputBuffer = null;
      this._startPlayerAction(act,lesson);
    }
  }

  _startPlayerAction(act,lesson) {
    const spec = WEAPONS[this.weaponKey];
    if (act === 'attack') {
      this.player.action = 'attack';
      this.player.timer = 0.34;
      this.player.comboStep = (this.player.comboStep + 1) % 3;
      this.player.hitApplied = false;
      this._faceBoss(this.player);
      this.audio.playSlash(false, this.player.comboStep);
    } else if (act === 'skill') {
      this.player.action = 'skill';
      this.player.timer = 0.46;
      this.player.hitApplied = false;
      this._faceBoss(this.player);
      this.audio.playSkillCharge();
      this.audio.playSlash(true, lesson ?? this.player.comboStep);
      if (lesson!==null) {
        this.trail.clear();
        const [en,zh,,,,color]=lessons[lesson];
        this.lightTrace.start(lesson,this.player,this.still);
        this.hud.showCallout(`${en.toUpperCase()} · ${zh}`, color);
        chime(this.audio,'note'+lesson);
      } else {
        this.lightTrace.clear();
        this.hud.showCallout(spec.skillName, spec.trailCss);
      }
    } else if (act === 'parry') {
      this.player.action = 'parry';
      this.player.timer = PARRY_TIME;
      this.player.parryWindow = PARRY_WINDOW;
      this._faceBoss(this.player);
      this.audio.playParryRaise?.();
    } else if (act === 'dodge') {
      this.player.action = 'dodge';
      this.player.timer = 0.38;
      this.player.invuln = 0.34;
      this.audio.playDodge?.();
      this._spawnSparks(this.player.x, 0.25, this.player.z, 0xd8bd86, 16, 3.6);
    }
  }

  _triggerSwitch() {
    if (this.player.switchCooldown > 0 || this.boss.state === 'dead') return;
    this.player.switchCooldown = 10.0;
    this.switchCount++;
    this.ally.aggroTimer = 5.8;
    this.ally.dashTimer = 0.35;
    this.boss.target = 'ally';
    this.audio.playSwitchCue();
    this.hud.showCallout('SWITCH — 細劍隊友切入承接仇恨', '#8ae8ff');
    this._spawnSparks(this.ally.x, 1.1, this.ally.z, 0x7ceeff, 32, 6.0);
  }

  _triggerHeal() {
    if (this.player.crystals <= 0 || this.player.hp >= this.player.hpMax) return;
    this.player.crystals--;
    const gain = Math.round(this.player.hpMax * 0.38);
    this.player.hp = Math.min(this.player.hpMax, this.player.hp + gain);
    this.healAura.material.opacity = 0.6;
    this.audio.playCrystalHeal();
    this.hud.showCallout(`HEALING CRYSTAL +${gain} HP`, '#5eead4');
    this._spawnSparks(this.player.x, 0.85, this.player.z, 0x34d399, 36, 4.8);
  }

  _faceBoss(ent) {
    ent.yaw = Math.atan2(this.boss.x - ent.x, this.boss.z - ent.z);
  }

  _spawnSparks(x, y, z, hex, count = 24, speed = 7) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = speed * (0.4 + Math.random() * 0.9);
      const vy = 2.0 + Math.random() * 5.2;
      this.sparks.push({ x, y, z, color: hex, vx: Math.cos(a) * sp, vy, vz: Math.sin(a) * sp, life: 0.45 + Math.random() * 0.35 });
    }
  }

  _dropShockwave(sw) {
    this.scene.remove(sw.mesh);
    sw.mesh.geometry.dispose();
    sw.mesh.material.dispose();
  }

  _spawnShockwave(x, z, hex, maxR = 9.5) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.4, 0.95, 48),
      new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.92, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.08, z);
    this.scene.add(ring);
    this.shockwaves.push({ mesh: ring, r: 1, maxR, hitPlayer: false });
  }

  _spawnPolygonShatter(x, z) {
    for (let i = 0; i < 190; i++) {
      this.shatterShards.push({
        x: x + (Math.random() - 0.5) * 1.9, y: 0.4 + Math.random() * 2.6, z: z + (Math.random() - 0.5) * 1.9,
        color: i % 3 === 0 ? 0xffffff : (i % 3 === 1 ? 0x6ce8ff : 0xf2dcac),
        vx: (Math.random() - 0.5) * 4.5,
        vy: 1.6 + Math.random() * 4.8,
        vz: (Math.random() - 0.5) * 4.5,
        age: 0, life: 2.3 + Math.random() * 1.4
      });
    }
  }

  _triggerPhase2() {
    this.boss.phase = 2;
    this.boss.state = 'recover';
    this.boss.timer = 1.4;
    this._hideTelegraph();
    this.hitstopTimer = 0.25;
    this.shakeAmp = 0.55;
    this.audio.playPhase2Unsheathe();
    this.audio.setPhase(2);

    this.bossRig.axeGroup.visible = false;
    this.bossRig.shield.visible = false;
    this.bossRig.nodachiGroup.visible = true;

    const discardedAxe = this.bossRig.axeGroup.clone();
    discardedAxe.visible = true;
    discardedAxe.position.set(this.boss.x, 1.8, this.boss.z);
    this.scene.add(discardedAxe);
    this.thrownProps.push({ mesh: discardedAxe, vx: 6.5, vy: 5.5, vz: 2.0, life: 2.5 });

    splitShade(discardedAxe);
    const discardedShield = this.bossRig.shield.clone();
    discardedShield.visible = true;
    discardedShield.position.set(this.boss.x, 1.6, this.boss.z);
    this.scene.add(discardedShield);
    this.thrownProps.push({ mesh: discardedShield, vx: -6.2, vy: 4.8, vz: -1.5, life: 2.5 });

    this._spawnSparks(this.boss.x, 1.8, this.boss.z, 0xe13d52, 85, 9.5);
    this.hud.showBanner('PHASE II · 情報差殺機', '伊爾方拋棄骨斧與圓盾，拔出雙手野太刀');
  }

  _damageBoss(amount, isSkill = false) {
    if (this.boss.state === 'dead') return;
    const isBreak = this.boss.state === 'stagger';
    const mult = isBreak ? 1.75 : 1.0;
    const dmg = Math.round(amount * mult);
    this.boss.hp = Math.max(0, this.boss.hp - dmg);
    this.audio.playHit(isSkill || isBreak);
    this._spawnSparks(this.boss.x, 1.6, this.boss.z, isSkill ? WEAPONS[this.weaponKey].trailHex : 0xffd57a, isSkill ? 38 : 18, 7.8);
    this.hitstopTimer = isSkill ? 0.065 : 0.032;
    this.shakeAmp = isSkill ? 0.28 : 0.12;

    const pt = this._projectToScreen(this.boss.x + (Math.random() - 0.5) * 1.1, 3.55, this.boss.z);
    if (pt.visible && this.hud.spawnDamage) {
      this.hud.spawnDamage(pt.x, pt.y, dmg, isBreak ? 'break' : (isSkill ? 'skill' : 'normal'));
    }

    if (this.boss.phase === 1 && this.boss.hp > 0 && this.boss.hp <= this.boss.hpMax * 0.25) {
      this._triggerPhase2();
      return;
    }

    if (this.boss.hp <= 0) {
      this.boss.state = 'dead';
      this.state = 'victory';
      this.bossRig.root.visible = false;
      this._hideTelegraph();
      this.audio.stopBgm({ fadeMs: 1200 });
      this.audio.playPolygonShatter();
      this._victoryTimers.push(setTimeout(() => this.audio.playVictoryChord(), 380));
      this._spawnPolygonShatter(this.boss.x, this.boss.z);
      this.portalGroup.visible = true;

      const rank = (this.elapsedFight < 75 && this.parryCount >= 2) ? 'S' : (this.elapsedFight < 120 ? 'A' : 'B');
      this._victoryTimers.push(setTimeout(() => {
        this.hud.onVictory({
          timeSec: this.elapsedFight,
          parries: this.parryCount,
          switches: this.switchCount,
          rank
        });
      }, 1500));
    }
  }

  _damagePlayer(amount) {
    if (this.player.invuln > 0 || this.state !== 'playing') return;

    if (this.player.parryWindow > 0) {
      this.parryCount++;
      this.player.parryWindow = 0;
      this.player.invuln = 0.5;
      this.hitstopTimer = 0.068;
      this.shakeAmp = 0.36;
      this.boss.state = 'stagger';
      this._hideTelegraph();
      this.boss.timer = 2.2;
      this.audio.playParryClang();
      this._spawnSparks(this.player.x, 1.35, this.player.z, 0xfff5cc, 105, 12.0);
      this.hud.showCallout('PERFECT PARRY — 破防硬直 ×1.75', '#fde68a');
      return;
    }

    this.player.hp = Math.max(0, this.player.hp - amount);
    this.player.invuln = 0.55;
    this.shakeAmp = 0.42;
    this.audio.playHit(true);
    this._spawnSparks(this.player.x, 1.2, this.player.z, 0xe13d52, 26, 6.2);

    const pt = this._projectToScreen(this.player.x, 1.85, this.player.z);
    if (pt.visible && this.hud.spawnDamage) {
      this.hud.spawnDamage(pt.x, pt.y, amount, 'hurt');
    }

    if (this.player.hp <= 0) {
      this.state = 'defeat';
      this.audio.stopBgm({ fadeMs: 1200 });
      this.audio.playPolygonShatter();
      this._spawnPolygonShatter(this.player.x, this.player.z);
      this.hud.onDefeat(this.ironman);
    }
  }

  _constrainToArena(ent, r = 0.5) {
    const dist = Math.hypot(ent.x, ent.z);
    const maxR = this.arenaRadius - r;
    if (dist > maxR) {
      ent.x = (ent.x / dist) * maxR;
      ent.z = (ent.z / dist) * maxR;
    }
    for (const p of this.pillars) {
      const dx = ent.x - p.x;
      const dz = ent.z - p.z;
      const d = Math.hypot(dx, dz);
      const minD = p.r + r;
      if (d < minD && d > 0.001) {
        ent.x = p.x + (dx / d) * minD;
        ent.z = p.z + (dz / d) * minD;
      }
    }
  }

  // 身體碰撞：Boss 與兩名護衛擋路，貼著走會滑過去
  _constrainToBodies(ent, r) {
    for (let i = 0; i < 2; i++) {
      if (ent !== this.boss && this.boss.state !== 'dead') pushOut(ent, r, this.boss, BODY.boss);
      for (const m of MINIONS) pushOut(ent, r, m, BODY.minion);
      this._constrainToArena(ent, ent === this.boss ? 1.55 : 0.55);
      if (ent === this.boss) pushOut(ent, r, this.player, BODY.hero);
    }
  }

  _updatePlayer(dt) {
    const p = this.player;
    const spec = WEAPONS[this.weaponKey];
    if (p.invuln > 0) p.invuln -= dt;
    if (p.parryWindow > 0) p.parryWindow -= dt;
    if (p.switchCooldown > 0) p.switchCooldown -= dt;

    this._consumeBuffer();

    let mx = this.stickX || 0, mz = -this.stickZ || 0;
    if (this.keys.KeyW || this.keys.ArrowUp) mz -= 1;
    if (this.keys.KeyS || this.keys.ArrowDown) mz += 1;
    if (this.keys.KeyA || this.keys.ArrowLeft) mx -= 1;
    if (this.keys.KeyD || this.keys.ArrowRight) mx += 1;
    const mag = Math.hypot(mx, mz);

    const camFwd = this.camForward;
    this.camera.getWorldDirection(camFwd);
    camFwd.y = 0;
    camFwd.normalize();
    const camRight = this.camRight.set(-camFwd.z, 0, camFwd.x);

    if (p.action === 'idle') {
      if (mag > 0.01) {
        mx /= mag; mz /= mag;
        const wx = camRight.x * mx + camFwd.x * (-mz);
        const wz = camRight.z * mx + camFwd.z * (-mz);
        const speed = 7.4;
        p.x += wx * speed * dt;
        p.z += wz * speed * dt;
        p.yaw = Math.atan2(wx, wz);
      } else if (this.lockOn) {
        this._faceBoss(p);
      }
      this.playerRig.armPivot.rotation.set(0, 0, 0);
      this.playerRig.bladeMat.emissive.setHex(0x000000);
      this.playerRig.bladeMat.emissiveIntensity = 0;
    } else {
      p.timer -= dt;
      if (p.action === 'dodge') {
        const speed = 13.8;
        p.x += Math.sin(p.yaw) * speed * dt;
        p.z += Math.cos(p.yaw) * speed * dt;
        this.playerRig.body.rotation.x = 0.55;
      } else if (p.action === 'attack') {
        const prog = 1 - Math.max(0, p.timer / 0.34);
        const swing = -1.6 + prog * 3.2;
        this.playerRig.armPivot.rotation.set(-0.6, p.comboStep % 2 === 0 ? swing : -swing, 0.3);
        this.playerRig.bladeMat.emissive.setHex(spec.trailHex);
        this.playerRig.bladeMat.emissiveIntensity = 1.2;
        p.x += Math.sin(p.yaw) * 3.2 * dt;
        p.z += Math.cos(p.yaw) * 3.2 * dt;
        if (!p.hitApplied && prog > 0.42) {
          p.hitApplied = true;
          if (Math.hypot(this.boss.x - p.x, this.boss.z - p.z) <= spec.range + 1.1) {
            this._damageBoss(spec.lightDmg, false);
          }
        }
      } else if (p.action === 'skill') {
        const prog = 1 - Math.max(0, p.timer / 0.46);
        this.playerRig.armPivot.rotation.set(-0.9 + Math.sin(prog * Math.PI * 3) * 0.8, -2.2 + prog * 4.6, 0.4);
        this.playerRig.bladeMat.emissive.setHex(spec.trailHex);
        this.playerRig.bladeMat.emissiveIntensity = 3.2;
        p.x += Math.sin(p.yaw) * 8.2 * dt;
        p.z += Math.cos(p.yaw) * 8.2 * dt;
        if (!p.hitApplied && prog > 0.45) {
          p.hitApplied = true;
          if (Math.hypot(this.boss.x - p.x, this.boss.z - p.z) <= spec.range + 1.6) {
            this._damageBoss(spec.skillDmg, true);
          }
        }
      } else if (p.action === 'parry') {
        this.playerRig.armPivot.rotation.set(-1.1, -0.7, 0.85);
        this.playerRig.bladeMat.emissive.setHex(0xfde68a);
        this.playerRig.bladeMat.emissiveIntensity = p.parryWindow > 0 ? 2.4 : 0.2;
      } else if (p.action === 'recovery') {
        this.playerRig.armPivot.rotation.set(0.3, 0.4, 0);
        this.playerRig.bladeMat.emissiveIntensity = 0.15;
      }

      if (p.timer <= 0) {
        this.playerRig.body.rotation.x = 0;
        if (p.action === 'skill') {
          p.action = 'recovery';
          p.timer = spec.recovery;
        } else {
          p.action = 'idle';
        }
      }
    }

    this._constrainToBodies(p, BODY.hero);
    const cycle = .46 + spec.recovery;
    const progress = p.action==='skill' ? (.46-p.timer)/cycle :
      p.action==='recovery' ? 1-p.timer/cycle : 0;
    this.lightTrace.busy(p.action!=='idle', progress);
    this.playerRig.root.position.set(p.x, 0, p.z);
    this.playerRig.root.rotation.y = p.yaw;
    this.playerRig.cape.rotation.x = 0.18 + (mag > 0 ? 0.35 : 0.05) + Math.sin(this.elapsedFight * 5.2) * 0.06;

    // Drive Kirito's GPU 9-bone skeletal stride & full-arm sword slash animation!
    if (mag > 0.01 && p.action === 'idle') {
      p.walkPhase = (p.walkPhase || 0) + dt * 11.5;
      const stepHalf = Math.floor(p.walkPhase / Math.PI);
      if (stepHalf !== this._lastStepHalf) {
        this._lastStepHalf = stepHalf;
        this.audio.playFootstep?.(stepHalf % 2 === 0 ? -0.09 : 0.09);
      }
    }
    const targetSpd = (mag > 0.01 && p.action === 'idle') ? 0.85 : (p.action === 'dodge' ? 1.0 : 0.0);
    this._pAnimSpeed = (this._pAnimSpeed || 0) + (targetSpd - (this._pAnimSpeed || 0)) * Math.min(1, dt * 12);
    if (this.playerGlbRig && this.playerGlbRig.updatePose) {
      let atkType = 'none', atkProg = 0;
      if (p.action === 'attack') { atkType = 'attack'; atkProg = 1 - Math.max(0, p.timer / 0.34); }
      else if (p.action === 'skill') { atkType = 'skill'; atkProg = 1 - Math.max(0, p.timer / 0.46); }
      else if (p.action === 'parry') { atkType = 'parry'; atkProg = 1; }
      this.playerGlbRig.updatePose({
        speed: this._pAnimSpeed,
        walkPhase: p.walkPhase || 0,
        time: this.elapsedFight,
        combatReady: true,
        attackType: atkType,
        attackProg: atkProg
      });
    }

    if (p.action === 'attack' || (p.action === 'skill' && !this.lightTrace.active)) {
      this.playerRig.bladeTip.getWorldPosition(this._tip ??= new THREE.Vector3());
      this.playerRig.bladeBase.getWorldPosition(this._base ??= new THREE.Vector3());
      this.trail.sample(this._base, this._tip, this.weaponKey);
    } else this.trail.end();
  }

  _updateAlly(dt) {
    const a = this.ally;
    if (this.boss.state === 'dead') return;
    if (a.aggroTimer > 0) {
      a.aggroTimer -= dt;
      if (a.aggroTimer <= 0) this.boss.target = 'player';
    }
    if (a.attackCd > 0) a.attackCd -= dt;

    const dx = this.boss.x - a.x;
    const dz = this.boss.z - a.z;
    const dist = Math.hypot(dx, dz);
    const desired = a.aggroTimer > 0 ? 2.5 : 5.2;
    const speed = a.aggroTimer > 0 ? 11.5 : 6.2;

    if (dist > desired + 0.4) {
      a.x += (dx / dist) * speed * dt;
      a.z += (dz / dist) * speed * dt;
    } else if (dist < desired - 0.5) {
      a.x -= (dx / dist) * 4.0 * dt;
      a.z -= (dz / dist) * 4.0 * dt;
    } else {
      a.x += (-dz / dist) * 3.2 * dt;
      a.z += (dx / dist) * 3.2 * dt;
    }
    a.yaw = Math.atan2(dx, dz);
    this._constrainToBodies(a, BODY.ally);
    this.allyRig.root.position.set(a.x, 0, a.z);
    this.allyRig.root.rotation.y = a.yaw;
    this.allyRig.cape.rotation.x = 0.22 + Math.sin(this.elapsedFight * 6.0) * 0.08;

    if (dist < 3.7 && a.attackCd <= 0) {
      a.attackCd = a.aggroTimer > 0 ? 1.15 : 2.3;
      a.slashTimer = 0.32;
      this.allyRig.armPivot.rotation.set(-0.9, 0.2, 0);
      this._spawnSparks(this.boss.x, 1.45, this.boss.z, 0xffb8cc, 12, 5.2);
      const allyDmg = a.aggroTimer > 0 ? 58 : 30;
      this.boss.hp = Math.max(1, this.boss.hp - allyDmg);
      const pt = this._projectToScreen(this.boss.x - 0.4, 2.0, this.boss.z);
      if (pt.visible && this.hud.spawnDamage) this.hud.spawnDamage(pt.x, pt.y, allyDmg, 'ally');
    } else {
      this.allyRig.armPivot.rotation.x *= 0.88;
    }

    // Drive Asuna's GPU 9-bone skeletal stride & rapier lunge animation!
    a.walkPhase = (a.walkPhase || 0) + dt * (a.aggroTimer > 0 ? 13.0 : 9.5);
    if (a.slashTimer > 0) a.slashTimer = Math.max(0, a.slashTimer - dt);
    if (this.allyGlbRig && this.allyGlbRig.updatePose) {
      this.allyGlbRig.updatePose({
        speed: 0.78,
        walkPhase: a.walkPhase,
        time: this.elapsedFight,
        combatReady: true,
        attackType: a.slashTimer > 0 ? 'attack' : 'none',
        attackProg: a.slashTimer > 0 ? (1 - a.slashTimer / 0.32) : 0
      });
    }
  }

  _updateBoss(dt) {
    const b = this.boss;
    if (b.state === 'dead') return;

    const tgt = b.target === 'ally' ? this.ally : this.player;
    const dx = tgt.x - b.x;
    const dz = tgt.z - b.z;
    const dist = Math.hypot(dx, dz);

    b.timer -= dt;

    const rules = phaseData(b.phase);
    let lunge = null;   // 這一格往前衝的秒數，沒有出招時是 null
    if (b.state !== 'windup') this._hideTelegraph();

    if (b.state === 'stagger') {
      this._poseBoss('stagger', 14, dt);
      if (b.timer <= 0) {
        b.state = 'stalk';
        b.timer = 0.7;
        b.rest = BREATHER;
      }
    } else if (b.state === 'stalk') {
      b.yaw = Math.atan2(dx, dz);
      b.rest = Math.max(0, (b.rest || 0) - dt);
      const speed = b.phase === 2 ? 6.4 : 4.5;
      if (dist > 4.4) {
        b.x += (dx / dist) * speed * dt;
        b.z += (dz / dist) * speed * dt;
        // Heavy multi-ton footstep cadence & subtle camera rumble
        const stepWave = Math.sin(this.elapsedFight * 5.2);
        if (this.bossRig.glbMesh) {
          this.bossRig.glbMesh.position.y = Math.abs(stepWave) * 0.11;
          this.bossRig.glbMesh.rotation.z = stepWave * 0.035;
        }
        if (Math.abs(stepWave) < 0.09 && this.shakeAmp < 0.04) {
          this.shakeAmp = 0.05;
        }
        const bossStepHalf = Math.floor((this.elapsedFight * 5.2) / Math.PI);
        if (bossStepHalf !== this._lastBossStepHalf) {
          this._lastBossStepHalf = bossStepHalf;
          this.audio.playBossStep?.(b.x - this.player.x);
        }
      }
      this._poseBoss('rest', 7, dt);
      if (b.rest <= 0 && (dist < (b.phase === 2 ? 7.2 : 5.8) || b.timer <= 0)) {
        b.state = 'windup';
        const r = Math.random();
        b.attackType = r < 0.55 ? 'cleave' : (r < 0.82 ? 'charge' : 'slam');
        b.timer = rules.windup[b.attackType];
        b.hitApplied = false;
        this._playWindup(b.attackType);
      }
    } else if (b.state === 'windup') {
      if (b.timer > AIM_LOCK) b.yaw = Math.atan2(dx, dz);
      this._poseBoss(b.attackType, 8, dt);
      const pDist = Math.hypot(this.player.x - b.x, this.player.z - b.z);
      const progress = Math.min(1, 1 - b.timer / rules.windup[b.attackType]);
      this._showTelegraph(b, Math.max(0.02, progress), parryOpen(b.attackType, b.phase, pDist, b.timer));
      if (b.timer <= 0) {
        b.state = 'strike';
        lunge = -b.timer;   // 這一格超出前搖的時間算進出招，畫面卡頓時命中才不會晚一格
        b.timer += STRIKE;
        b.from = { x: b.x, z: b.z };
        if (b.attackType === 'charge') this.audio.playDodge();
        else this.audio.playSlash(true);
      }
    } else if (b.state === 'strike') {
      const shape = attackShape(b.attackType, b.phase);
      const prog = 1 - Math.max(0, b.timer / STRIKE);
      this._poseBoss(b.attackType + 'Hit', 20, dt);
      let hit = false;
      if (b.attackType === 'charge') {
        lunge = Math.max(0, dt + Math.min(0, b.timer));
      } else if (!b.hitApplied && prog > HIT_AT) {
        b.hitApplied = true;
        if (b.attackType === 'slam') {
          this._spawnShockwave(b.x, b.z, 0xe13d52, shape.wave);
          this.audio.playBossSlam?.(b.x - this.player.x);
          this.shakeAmp = 0.35;
        }
        hit = inShape(shape, b, b.yaw, this.player);
      }
      if (hit) this._damagePlayer(b.phase === 2 ? 230 : 175);
      if (b.state === 'strike' && b.timer <= 0) {
        b.state = 'recover';
        b.timer = rules.recover;
      }
    } else if (b.state === 'recover') {
      this._poseBoss('rest', 2.5, dt);
      if (b.timer <= 0) {
        b.state = 'stalk';
        b.timer = 1.1;
        b.rest = BREATHER;
      }
    }

    const charging = lunge !== null && b.attackType === 'charge';
    if (charging) {
      b.x += Math.sin(b.yaw) * rules.speed * lunge;
      b.z += Math.cos(b.yaw) * rules.speed * lunge;
    }
    // 英雄擋得住 Boss：衝撞碰到人就停下，不會穿過去
    this._constrainToBodies(b, BODY.boss);
    // 被護衛或柱子擋下時，只算真正前進的距離
    if (charging && !b.hitApplied) {
      const moved = (b.x - b.from.x) * Math.sin(b.yaw) + (b.z - b.from.z) * Math.cos(b.yaw);
      if (chargeTouches(attackShape('charge', b.phase), b.from, b.yaw, moved, this.player)) {
        b.hitApplied = true;
        this._damagePlayer(b.phase === 2 ? 230 : 175);
      }
    }
    this.bossRig.root.position.set(b.x, 0, b.z);
    this.bossRig.root.rotation.y = b.yaw;
    // Breathing titan scale pulse & menacing aura flicker
    if (this.bossRig.glbMesh && b.state !== 'stalk') {
      this.bossRig.glbMesh.position.y *= 0.85;
      this.bossRig.glbMesh.rotation.z *= 0.85;
    }
    const breath = 1.0 + Math.sin(this.elapsedFight * 2.8) * 0.014;
    this.bossRig.root.scale.set(1.0, breath, 1.0);
    if (this.bossAuraLight) {
      this.bossAuraLight.intensity = (b.phase === 2 ? 62 : 42) + Math.sin(this.elapsedFight * 6.5) * 9;
    }
    if (this.bossPressureRing) {
      const ps = 1.0 + Math.sin(this.elapsedFight * 3.4) * 0.06;
      this.bossPressureRing.scale.setScalar(ps);
      this.bossPressureRing.visible = b.state !== 'windup';
      this.bossPressureRing.material.opacity = b.phase === 2 ? 0.42 : 0.26;
    }
  }

  _updateVfx(dt, t) {
    // Sculpted flickering braziers
    const pen = this._pen ??= new THREE.Object3D();
    for (let i = 0; i < this.torches.length; i++) {
      const torch = this.torches[i];
      const f = 1.0 + Math.sin(t * 13 + torch.phase) * 0.14 + Math.cos(t * 21 + torch.phase) * 0.06;
      pen.position.copy(torch.flame);
      pen.rotation.set(0, torch.turn + t * 2.2 + torch.phase, 0);
      pen.scale.set(1.0 + (f - 1) * 0.5, f, 1.0 + (f - 1) * 0.5);
      pen.updateMatrix();
      for (let j = 0; j < this.flames.length; j++) this.flames[j].setMatrixAt(i, pen.matrix);
      pen.position.copy(torch.halo);
      pen.quaternion.copy(this.camera.quaternion);
      pen.scale.set(1.55 * f, 1.85 * f, 1);
      pen.updateMatrix();
      this.halos.setMatrixAt(i, pen.matrix);
    }
    for (let i = 0; i < this._torchMeshes.length; i++) this._torchMeshes[i].instanceMatrix.needsUpdate = true;
    for (let i = 0; i < this.torchLights.length; i++) {
      const tl = this.torchLights[i];
      tl.light.intensity = 28 + Math.sin(t * 9.5 + tl.phase) * 4.5;
    }

    this._emberUniforms.uTime.value = t;

    if (this.healAura.material.opacity > 0) {
      this.healAura.position.set(this.player.x, 0.04, this.player.z);
      this.healAura.rotation.y += dt * 4.5;
      this.healAura.material.opacity = Math.max(0, this.healAura.material.opacity - dt * 0.78);
    }

    let sw = 0;
    for (let i = 0; i < this.sparks.length; i++) {
      const p = this.sparks[i];
      p.life -= dt;
      if (p.life <= 0) continue;
      p.vy -= 14 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.05) {
        p.y = 0.05;
        p.vy *= -0.42;
        p.vx *= 0.72;
        p.vz *= 0.72;
      }
      this.sparks[sw++] = p;
    }
    this.sparks.length = sw;
    // 細長的火星順著飛的方向，快熄滅時縮短
    this.sparkBits.draw(this.sparks, this._poseSpark);

    for (let i = this.thrownProps.length - 1; i >= 0; i--) {
      const tp = this.thrownProps[i];
      tp.life -= dt;
      tp.vy -= 12 * dt;
      tp.mesh.position.x += tp.vx * dt;
      tp.mesh.position.y = Math.max(0.2, tp.mesh.position.y + tp.vy * dt);
      tp.mesh.position.z += tp.vz * dt;
      tp.mesh.rotation.x += dt * 6;
      tp.mesh.rotation.z += dt * 4;
      if (tp.life <= 0) {
        this.scene.remove(tp.mesh);
        this.thrownProps.splice(i, 1);
      }
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const swItem = this.shockwaves[i];
      swItem.r += dt * 12.5;
      swItem.mesh.scale.setScalar(swItem.r);
      swItem.mesh.material.opacity = Math.max(0, 1 - swItem.r / swItem.maxR);
      if (!swItem.hitPlayer) {
        const pd = Math.hypot(this.player.x - swItem.mesh.position.x, this.player.z - swItem.mesh.position.z);
        if (waveHits(swItem.r, swItem.maxR, pd)) {
          swItem.hitPlayer = true;
          this._damagePlayer(150);
        }
      }
      if (swItem.r >= swItem.maxR) {
        this._dropShockwave(swItem);
        this.shockwaves.splice(i, 1);
      }
    }

    let shw = 0;
    for (let i = 0; i < this.shatterShards.length; i++) {
      const p = this.shatterShards[i];
      p.age += dt;
      p.life -= dt;
      if (p.life <= 0) continue;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      this.shatterShards[shw++] = p;
    }
    this.shatterShards.length = shw;
    this.shardBits.draw(this.shatterShards, this._poseShard);
    this.trail.update(dt);
  }

  // 背靠牆時鏡頭退不開，改把視角放寬一些
  _setLens(fov) {
    if (Math.abs(this.camera.fov - fov) < 0.01) return;
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
  }

  _updateCamera(dt, t) {
    if (this.state === 'menu') {
      const a = this.still ? 0 : t * 0.14;
      // Low-angle cinematic orbit looking UP at the towering 4.55m Kobold Lord!
      this.camera.position.set(Math.sin(a) * 11.8, 2.35, Math.cos(a) * 11.8);
      this.camera.lookAt(0, 2.95, -6.2);
      this._setLens(LENS);
      return;
    }

    const view = this.duelCam.update(this.player, this.boss, {
      fov: LENS, aspect: this.camera.aspect, locked: this.lockOn, dt
    });
    this._setLens(view.fov);
    this.playerRig.root.visible = view.opacity > 0.02;
    // 換目標時先淡出再淡入，柱子上的洞才不會跳來跳去
    if (this.sightOn !== view.seek && (this.still || !this.sight.uniforms.sightStrength.value)) this.sightOn = view.seek;
    const seen = this.sightOn === 'boss' ? this.boss : this.player;
    this.sight.update({ x: seen.x, y: this.sightOn === 'boss' ? 1.6 : 0, z: seen.z }, dt, this.sightOn === view.seek);
    // 從入場前的環繞鏡頭接到戰鬥鏡頭
    this.camBlend = this.still ? 1 : Math.min(1, this.camBlend + dt / 0.9);
    const k = this.camBlend * this.camBlend * (3 - 2 * this.camBlend);
    if (this.camBlend < 1) {
      this.camera.position.lerp(view.position, k);
      this.camLook.lerp(view.look, k);
    } else {
      this.camera.position.copy(view.position);
      this.camLook.copy(view.look);
    }

    if (this.shakeAmp > 0.005 && !this.still) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeAmp;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeAmp;
      this.shakeAmp *= Math.pow(0.05, dt);
    }
    this.camera.lookAt(this.camLook);
  }

  _loop(now) {
    requestAnimationFrame(this._loop);
    if (document.hidden || this._contextLost) return;
    if (this.state === 'playing') this.budget.sample(now);
    else this.budget.reset();
    const rawDt = Math.min(this.clock.getDelta(), 0.05);
    const t = this.clock.getElapsedTime();

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= rawDt;
      if (!this._hitstopRendered) {
        this._hitstopRendered = true;
        this.composer.render();
      }
      return;
    }
    this._hitstopRendered = false;

    if (this.state === 'playing') {
      this.elapsedFight += rawDt;
      this._updatePlayer(rawDt);
      this._updateAlly(rawDt);
      this._updateBoss(rawDt);
    }

    this.lightTrace.update(rawDt,this.player);
    this._updateVfx(rawDt, t);
    this._updateCamera(rawDt, t);

    // Project 3D Lock-On Reticle to Boss Towering Chest (4.55m titan)
    if (this.hud.updateReticle) {
      if (this.state === 'playing' && this.lockOn && this.boss.state !== 'dead') {
        const rp = this._projectToScreen(this.boss.x, 2.85, this.boss.z);
        this.hud.updateReticle(rp.x, rp.y, rp.visible, this.boss.state === 'stagger');
      } else {
        this.hud.updateReticle(0, 0, false, false);
      }
    }

    this.hud.sync(this.player, this.boss, this.elapsedFight);
    this.composer.render();
  }
}
