/**
 * SAO 100 Floors — Floor 015 Textured PBR 3D World, Architecture, NPCs & Monsters
 * Zero greybox / zero binary duplication:
 * - Reuses CC0 1K WebP PBR textures from ../floor-001/textures/pbr/*
 * - Generates Sobel normal/roughness PBR maps for crystalline salt crust, wet mud, basalt & bronze
 * - Smooth walkable terrain heightfield connecting Brinehold (+32m), Saltledge (+28m),
 *   Brine-Mist Fen (+4m), White Crustflat & Rivet-Pillar Hollow (0m), Submerged Quench-Vault (0m),
 *   East Cliffline Walk (+25m), Anchorpost (+22m), and Sunken Sluice Labyrinth (0.5m -> +8m)
 */

import * as THREE from 'three';

const PBR_BASE = new URL('../floor-001/textures/pbr/', import.meta.url).href;
const _texLoader = new THREE.TextureLoader();

function loadPbr(file, rx, ry, isColor = false) {
  const t = _texLoader.load(`${PBR_BASE}${file}`);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.anisotropy = 8;
  if (isColor) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeSaltCrustPbr() {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ddd8ce';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 1600; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 1 + Math.random() * 4.5;
    ctx.fillStyle = Math.random() < 0.55 ? 'rgba(255,252,245,0.45)' : 'rgba(145,152,158,0.28)';
    ctx.fillRect(x, y, r, r * 0.8);
  }
  ctx.strokeStyle = 'rgba(110,120,128,0.34)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 28; i++) {
    const x0 = Math.random() * size, y0 = Math.random() * size;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x0 + (Math.random() - 0.5) * 44, y0 + (Math.random() - 0.5) * 44);
    ctx.stroke();
  }
  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(22, 22);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

function makeTeleportSealTexture() {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d');
  const cx = 256, cy = 256;
  ctx.strokeStyle = 'rgba(125, 224, 255, 0.94)';
  [230, 212, 166, 152, 96].forEach((r, idx) => {
    ctx.lineWidth = idx % 2 === 0 ? 3.5 : 1.6;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  });
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    ctx.lineWidth = i % 2 === 0 ? 2.2 : 1.0;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 166, cy + Math.sin(a) * 166);
    ctx.lineTo(cx + Math.cos(a) * 212, cy + Math.sin(a) * 212);
    ctx.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createFloor15Materials() {
  return {
    basalt: new THREE.MeshStandardMaterial({
      map: loadPbr('castle_stone_diff.webp', 3, 3, true),
      normalMap: loadPbr('castle_stone_nor.webp', 3, 3, false),
      roughnessMap: loadPbr('castle_stone_rough.webp', 3, 3, false),
      color: 0x56606d,
      roughness: 0.84,
      metalness: 0.08
    }),
    cobble: new THREE.MeshStandardMaterial({
      map: loadPbr('cobble_diff.webp', 12, 12, true),
      normalMap: loadPbr('cobble_nor.webp', 12, 12, false),
      roughnessMap: loadPbr('cobble_rough.webp', 12, 12, false),
      color: 0xa5adb6,
      roughness: 0.82,
      metalness: 0.06
    }),
    wood: new THREE.MeshStandardMaterial({
      map: loadPbr('oak_wood_diff.webp', 2, 2, true),
      normalMap: loadPbr('oak_wood_nor.webp', 2, 2, false),
      roughnessMap: loadPbr('oak_wood_rough.webp', 2, 2, false),
      color: 0x7c5a3e,
      roughness: 0.74,
      metalness: 0.06
    }),
    plaster: new THREE.MeshStandardMaterial({
      map: loadPbr('plaster_diff.webp', 2, 2, true),
      normalMap: loadPbr('plaster_nor.webp', 2, 2, false),
      roughnessMap: loadPbr('plaster_rough.webp', 2, 2, false),
      color: 0xe3dcd0,
      roughness: 0.88,
      metalness: 0.02
    }),
    roof: new THREE.MeshStandardMaterial({
      map: loadPbr('roof_diff.webp', 3, 2, true),
      normalMap: loadPbr('roof_nor.webp', 3, 2, false),
      roughnessMap: loadPbr('roof_rough.webp', 3, 2, false),
      color: 0x5c7288,
      roughness: 0.78,
      metalness: 0.12
    }),
    steel: new THREE.MeshStandardMaterial({
      map: loadPbr('dark_iron_diff.webp', 3, 4, true),
      normalMap: loadPbr('dark_iron_nor.webp', 3, 4, false),
      roughnessMap: loadPbr('dark_iron_rough.webp', 3, 4, false),
      color: 0x627082,
      roughness: 0.44,
      metalness: 0.82
    }),
    bronze: new THREE.MeshStandardMaterial({
      color: 0xc2944f,
      roughness: 0.34,
      metalness: 0.84
    }),
    copperGlow: new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.85,
      roughness: 0.3,
      metalness: 0.6
    }),
    saltCrystal: new THREE.MeshStandardMaterial({
      map: makeSaltCrustPbr(),
      roughness: 0.56,
      metalness: 0.08,
      color: 0xf1ece2
    }),
    warmWindow: new THREE.MeshStandardMaterial({
      color: 0xffd27a,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.25,
      roughness: 0.2
    }),
    moltenSalt: new THREE.MeshStandardMaterial({
      color: 0xff6b35,
      emissive: 0xe63917,
      emissiveIntensity: 1.85,
      roughness: 0.25
    }),
    oreGlow: new THREE.MeshStandardMaterial({
      color: 0x8ea4bc,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.48,
      roughness: 0.28,
      metalness: 0.88
    }),
    redCloth: new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.78, side: THREE.DoubleSide }),
    blueCloth: new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.78, side: THREE.DoubleSide }),
    goldCloth: new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.72, side: THREE.DoubleSide }),
    teleportSealTex: makeTeleportSealTexture()
  };
}

/* ============================================================================
 * CANONICAL FLOOR 015 TERRAIN HEIGHTFIELD & SURFACE PHYSICS
 * Coordinate system: North = -Z, East = +X, Elevation = +Y (1 unit = 1m)
 * ============================================================================ */
function ss(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Distance from point (x,z) to line segment (ax,az)-(bx,bz), returns { dist, t } */
function segDist(x, z, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const lenSq = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / lenSq));
  const px = ax + dx * t, pz = az + dz * t;
  return { dist: Math.hypot(x - px, z - pz), t };
}

export function getFloor15Height(x, z) {
  // Base fjord channel floor: ~0.28m (dips to 0.0m inside Rivet-Pillar Hollow)
  let h = 0.28 + Math.sin(x * 0.06) * Math.cos(z * 0.05) * 0.14;
  const hollowD = Math.hypot(x - 0, z - 54);
  h -= (1 - ss(12, 34, hollowD)) * 0.24;

  // Fjord channel half-width curves gently like floor-015-map.svg
  const fjordCenterX = Math.sin(z * 0.017) * 5.0;
  const relX = x - fjordCenterX;

  // 1. WEST CLIFF PLATEAU: Brinehold Town (+32m) & Southwest Brine-Mist Fen (+4m)
  const westWall = ss(-42, -55, relX);
  if (westWall > 0) {
    // Transition south of z = 54 down into Southwest Brine-Mist Fen (+4m)
    const fenBlend = ss(52, 76, z) * (1 - ss(152, 178, z));
    const townH = 32.0;
    const fenH = 4.0 + Math.sin(x * 0.09) * Math.cos(z * 0.08) * 0.55;
    const westTarget = townH * (1 - fenBlend) + fenH * fenBlend;
    // Taper down gently north of z = -54 toward north cliff
    const northSlope = ss(-50, -90, z);
    const northWestH = 26.0 + Math.sin(x * 0.05 + z * 0.04) * 3.0;
    const finalWest = westTarget * (1 - northSlope) + northWestH * northSlope;
    h = Math.max(h, h + (finalWest - h) * westWall);
  }

  // 2. EAST CLIFF PLATEAU: Saltledge (+28m), Cliffline Walk (+25m), Anchorpost (+22m)
  const eastWall = ss(42, 55, relX);
  if (eastWall > 0) {
    let eastTarget = 28.0;
    if (z < -34) {
      const cliffT = ss(-34, -118, z);
      eastTarget = 28.0 - cliffT * 6.0; // slopes smoothly +28m -> +22m toward Anchorpost
    } else if (z > 48) {
      eastTarget = 28.0 + ss(48, 95, z) * 14.0;
    }
    h = Math.max(h, h + (eastTarget - h) * eastWall);
  }

  // 3. NORTH ANCHORPOST PROMONTORY (+22m shelf projecting slightly west to x = +32)
  const anchorD = Math.hypot((x - 44) * 0.9, (z + 124) * 0.9);
  const anchorMask = 1 - ss(16, 28, anchorD);
  if (anchorMask > 0) {
    h = h * (1 - anchorMask) + 22.0 * anchorMask;
  }

  // 4. SUNKEN SLUICE LABYRINTH TERRACE (North extreme z < -144)
  if (z < -142 && Math.abs(x) < 34) {
    const labMid = ss(-150, -162, z) * (1 - ss(18, 32, Math.abs(x)));
    const labBoss = ss(-170, -180, z) * (1 - ss(14, 24, Math.abs(x)));
    h = Math.max(h, 0.55 + labMid * 3.5 + labBoss * 4.2);
  }

  // 5. WALKABLE SWITCHBACK RAMPS (Override cliff walls cleanly so player can walk EVERYWHERE!)
  // Ramp A: West Brinehold (-66, -34, +32m) -> White Crustflat (-32, -24, +0.35m)
  const rWest = segDist(x, z, -66, -34, -32, -24);
  if (rWest.dist < 9.5) {
    const blend = 1 - ss(5.0, 9.5, rWest.dist);
    const rampY = 32.0 * (1 - rWest.t) + 0.35 * rWest.t;
    h = h * (1 - blend) + rampY * blend;
  }
  // Ramp B: East Saltledge (+58, +32, +28m) -> White Crustflat (+32, +42, +0.35m)
  const rEast = segDist(x, z, 58, 32, 32, 42);
  if (rEast.dist < 9.5) {
    const blend = 1 - ss(5.0, 9.5, rEast.dist);
    const rampY = 28.0 * (1 - rEast.t) + 0.35 * rEast.t;
    h = h * (1 - blend) + rampY * blend;
  }
  // Ramp C: Anchorpost (+36, -124, +22m) -> Labyrinth Approach (+8, -148, +0.6m)
  const rNorth = segDist(x, z, 36, -124, 8, -148);
  if (rNorth.dist < 9.5) {
    const blend = 1 - ss(4.8, 9.5, rNorth.dist);
    const rampY = 22.0 * (1 - rNorth.t) + 0.6 * rNorth.t;
    h = h * (1 - blend) + rampY * blend;
  }
  // Ramp D: Hidden Quench-Vault mouth (-36, +56, +0.2m) -> Interior (-52, +56, +0.2m)
  const rVault = segDist(x, z, -34, 56, -54, 56);
  if (rVault.dist < 9.5) {
    const blend = 1 - ss(5.5, 9.5, rVault.dist);
    h = h * (1 - blend) + 0.22 * blend;
  }

  // 6. OUTER FLOOR 015 SCENIC RIM MOUNTAINS (r > 172m)
  const rad = Math.hypot(x, z);
  const rim = ss(168, 218, rad);
  if (rim > 0) {
    const ridge = 38 + Math.sin(Math.atan2(z, x) * 9) * 14 + Math.cos(Math.atan2(z, x) * 5) * 10;
    h = Math.max(h, h + (ridge - h) * rim);
  }

  return h;
}

/** Canonical zone + tactile surface + friction from floors/floor-015/environment.yaml */
export function getFloor15Surface(x, z, y, waterY) {
  if (x < -50 && z > -50 && z < 54 && y > 26) {
    return { zone: 'brinehold', zoneZh: '主城：索橋鎮・布萊恩港（+32m 安全圈）', safe: true, surface: 'basalt', surfaceZh: '防滑玄武岩板', friction: 0.76 };
  }
  if (x > 50 && z > -38 && z < 46 && y > 24) {
    return { zone: 'saltledge', zoneZh: '東岸採鹽村・索爾特崖（+28m 安全圈）', safe: true, surface: 'wood', surfaceZh: '松脂防潮木石路', friction: 0.70 };
  }
  if (Math.hypot(x - 44, z + 124) < 24 && y > 18) {
    return { zone: 'anchorpost', zoneZh: '北岬避潮前哨・錨石站（+22m 安全圈）', safe: true, surface: 'basalt', surfaceZh: '岩窟石台', friction: 0.74 };
  }
  if (x > 50 && z <= -34 && z >= -126 && y > 18) {
    return { zone: 'cliffline', zoneZh: '東岸斷崖棧道與鐵索吊橋群', safe: false, surface: 'wood', surfaceZh: '松脂木棧道／吊橋', friction: 0.62 };
  }
  if (x < -52 && z >= 60 && y < 14) {
    return { zone: 'fen', zoneZh: '海霧鹽沼（西南濕地）', safe: false, surface: 'salt_mud', surfaceZh: '鹹濕沼澤泥地', friction: 0.36 };
  }
  if (x < -38 && z > 46 && z < 66 && y < 6) {
    return { zone: 'quench_vault', zoneZh: '隱藏區域：沉鐵淬火室', safe: false, surface: 'basalt', surfaceZh: '古鍛爐濕鹽石', friction: 0.54 };
  }
  if (z < -138 && Math.abs(x) < 38) {
    return { zone: 'labyrinth', zoneZh: '迷宮區：沉潮海閘塔', safe: false, surface: 'basalt', surfaceZh: '海閘濕石與銅標尺', friction: 0.44 };
  }
  if (Math.hypot(x, z - 54) < 28 && y < 10) {
    return { zone: 'rivet_hollow', zoneZh: '鋼柱潮穴（6×8m 防鏽鋼桁架柱）', safe: false, surface: 'salt_mud', surfaceZh: '潮穴濕鹽泥', friction: 0.34 };
  }
  // White Crustflat: Ancient moss-slick stone causeway near center x ≈ sin(z*0.02)*4
  if (Math.abs(x) < 46 && y < 12) {
    const causewayDist = Math.abs(x - Math.sin(z * 0.025) * 4.5);
    if (causewayDist < 4.0) {
      return { zone: 'crustflat', zoneZh: '白殼鹽灘・古石板路', safe: false, surface: 'salt_mud', surfaceZh: '濕鹽苔古石道（極滑！）', friction: 0.24 };
    }
    const isMud = (Math.sin(x * 0.16) * Math.cos(z * 0.14) > 0.38) || waterY > y + 0.05;
    return {
      zone: 'crustflat',
      zoneZh: '白殼鹽灘（0m 潮汐底谷）',
      safe: false,
      surface: isMud ? 'salt_mud' : 'salt_crust',
      surfaceZh: isMud ? '底層濕鹽泥' : '結晶鹽殼（踩踏喀滋）',
      friction: isMud ? 0.34 : 0.68
    };
  }
  return { zone: 'crustflat', zoneZh: '潮汐鹽峽崖道', safe: false, surface: 'basalt', surfaceZh: '玄武岩坡道', friction: 0.66 };
}

/* ============================================================================
 * 1. TEXTURED VERTEX-COLORED TERRAIN MESH (ZERO GREYBOX)
 * ============================================================================ */
function makeOrganicRockNormal() {
  const size = 256;
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = x / size * Math.PI * 2;
      const ny = y / size * Math.PI * 2;
      // Seamless multi-frequency volcanic rock roughness (ZERO brick grid!)
      const v =
        Math.sin(nx * 3 + Math.cos(ny * 2)) * 0.35 +
        Math.cos(ny * 5 - Math.sin(nx * 4)) * 0.25 +
        Math.sin(nx * 11 + ny * 9) * 0.18 +
        Math.cos(nx * 19 - ny * 17) * 0.12 +
        (Math.random() - 0.5) * 0.16;
      h[y * size + x] = v;
    }
  }
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const at = (x, y) => h[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * 1.4;
      const dy = (at(x, y + 1) - at(x, y - 1)) * 1.4;
      const len = Math.hypot(-dx, -dy, 1);
      const i = (y * size + x) * 4;
      d[i] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      d[i + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      d[i + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(28, 28);
  return tex;
}

export function buildFloor15Terrain(mats) {
  const size = 440;
  const segs = 176;
  const geo = new THREE.PlaneGeometry(size, size, segs, segs);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  const cBasalt = new THREE.Color(0x323d4a);
  const cHighMoss = new THREE.Color(0x3d5144);
  const cSalt = new THREE.Color(0xe6dfd2);
  const cMud = new THREE.Color(0x414c52);
  const cMoss = new THREE.Color(0x4a634b);
  const cTown = new THREE.Color(0x6d7784);
  const cFen = new THREE.Color(0x2c4b45);
  const cWetBand = new THREE.Color(0x23303b);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = getFloor15Height(x, z);
    pos.setY(i, y);

    const n1 = Math.sin(x * 0.09 + Math.cos(z * 0.08) * 1.6) * Math.cos(z * 0.11);
    const n2 = Math.sin(x * 0.23 - z * 0.19) * 0.5;
    const rad = Math.hypot(x, z);

    if (y < 2.2) {
      const causeway = Math.abs(x - Math.sin(z * 0.025) * 4.5);
      if (causeway < 3.6 && z > -145 && z < 135) {
        tmp.copy(cMoss);
      } else if (n1 > 0.32 || Math.hypot(x, z - 54) < 24) {
        tmp.copy(cMud);
      } else {
        tmp.copy(cSalt);
      }
    } else if (x < -52 && z > 60 && y < 12) {
      tmp.copy(cFen);
    } else if (y < 18.8) {
      const t = (y - 2.2) / 16.6;
      tmp.copy(cWetBand).lerp(cBasalt, t * 0.85);
      if (y > 17.5 && y < 18.4 && rad < 165) tmp.lerp(cSalt, 0.22); // subtle +18m tide mineral line
    } else if ((x < -52 && z > -48 && z < 52) || (x > 52 && z > -36 && z < 44)) {
      tmp.copy(cTown);
    } else {
      // Natural Nordic fjord basalt + coastal mossy ridges (ZERO striped patterns!)
      tmp.copy(cBasalt).lerp(cHighMoss, Math.max(0, Math.min(1, (y - 28) / 26 + n1 * 0.25)));
    }

    const grain = (n1 * 0.035 + n2 * 0.025);
    colors[i * 3] = Math.min(1, Math.max(0, tmp.r + grain));
    colors[i * 3 + 1] = Math.min(1, Math.max(0, tmp.g + grain));
    colors[i * 3 + 2] = Math.min(1, Math.max(0, tmp.b + grain));
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    normalMap: makeOrganicRockNormal(),
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.88,
    metalness: 0.05
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}

/* ============================================================================
 * 2. BRINEHOLD TOWN, BELL TOWER, INN, FORGE, LOTTI HUT & CABLEWAY
 * ============================================================================ */
function makeHarborHouse(mats, w = 9, h = 7.5, d = 8, isInn = false) {
  const g = new THREE.Group();
  // Basalt plinth
  const base = new THREE.Mesh(new THREE.BoxGeometry(w, 2.8, d), mats.basalt);
  base.position.y = 1.4;
  base.castShadow = true; base.receiveShadow = true;
  g.add(base);
  // Salt-plaster + pine-tar timber upper story
  const upper = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, h - 2.8, d + 0.4), mats.plaster);
  upper.position.y = 2.8 + (h - 2.8) / 2;
  upper.castShadow = true;
  g.add(upper);
  // Corner pine-tar beams
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.42, h, 0.42), mats.wood);
    beam.position.set(sx * (w / 2 + 0.12), h / 2, sz * (d / 2 + 0.12));
    g.add(beam);
  });
  // Pitched coastal slate roof
  const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.78, 3.6, 4), mats.roof);
  roof.rotation.y = Math.PI / 4;
  roof.position.y = h + 1.8;
  roof.castShadow = true;
  g.add(roof);
  // Warm anti-rust harbor windows
  [-w * 0.24, w * 0.24].forEach(wx => {
    const win = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.5, 0.2), mats.warmWindow);
    win.position.set(wx, h * 0.65, d / 2 + 0.22);
    g.add(win);
  });
  // Doorway + oil lantern
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.3, 0.22), mats.wood);
  door.position.set(0, 1.15, d / 2 + 0.08);
  g.add(door);
  if (isInn) {
    const sign = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.9, 0.16), mats.bronze);
    sign.position.set(0, 3.2, d / 2 + 0.6);
    g.add(sign);
  }
  return g;
}

export function buildWorldArchitecture(scene, mats) {
  const anim = {
    pendulum: null,
    bellBeaconMat: null,
    waterwheels: [],
    cages: [],
    cableFlags: [],
    sealMesh: null,
    resonancePipes: [],
    nicheCrabsProp: null,
    winchHandles: [],
    bossPortalRing: null,
    f16Underside: null
  };

  // Helper to batch repeated static meshes into a single InstancedMesh draw call
  const _instDummy = new THREE.Object3D();
  function addInstanced(geo, mat, specs, castShadow = false, receiveShadow = false) {
    if (!specs.length) return null;
    const im = new THREE.InstancedMesh(geo, mat, specs.length);
    for (let i = 0; i < specs.length; i++) {
      const s = specs[i];
      _instDummy.position.set(s.x || 0, s.y || 0, s.z || 0);
      _instDummy.rotation.set(s.rx || 0, s.ry || 0, s.rz || 0);
      _instDummy.scale.set(s.sx || 1, s.sy || 1, s.sz || 1);
      _instDummy.updateMatrix();
      im.setMatrixAt(i, _instDummy.matrix);
    }
    im.instanceMatrix.needsUpdate = true;
    im.castShadow = castShadow;
    im.receiveShadow = receiveShadow;
    scene.add(im);
    return im;
  }

  // --- A. OVERHEAD FLOOR 16 STEEL UNDERSIDE MEGASTRUCTURE (20% Steel Visibility!) ---
  const f16Group = new THREE.Group();
  f16Group.position.set(0, 148, -40);
  const f16Disk = new THREE.Mesh(
    new THREE.RingGeometry(48, 220, 48),
    new THREE.MeshStandardMaterial({
      color: 0x3b4859, roughness: 0.72, metalness: 0.68, transparent: true, opacity: 0.42, side: THREE.DoubleSide
    })
  );
  f16Disk.rotation.x = Math.PI / 2;
  f16Group.add(f16Disk);
  const f16Ribs = new THREE.InstancedMesh(new THREE.BoxGeometry(4.5, 3.2, 220), mats.steel, 12);
  for (let i = 0; i < 12; i++) {
    _instDummy.position.set(0, -2, 0);
    _instDummy.rotation.set(0, (i / 12) * Math.PI * 2, 0);
    _instDummy.scale.set(1, 1, 1);
    _instDummy.updateMatrix();
    f16Ribs.setMatrixAt(i, _instDummy.matrix);
  }
  f16Ribs.instanceMatrix.needsUpdate = true;
  f16Group.add(f16Ribs);
  scene.add(f16Group);
  anim.f16Underside = f16Group;

  // --- B. BRINEHOLD MAIN TOWN (+32m West Cliff Plateau) ---
  // Paved Harbor Plaza deck
  const plazaDeck = new THREE.Mesh(new THREE.BoxGeometry(82, 0.6, 86), mats.cobble);
  plazaDeck.position.set(-96, 31.8, 2);
  plazaDeck.receiveShadow = true;
  scene.add(plazaDeck);

  // Teleport Gate Plaza Dais (-108, 32, 0)
  const dais = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 7.0, 0.45, 32), mats.basalt);
  dais.position.set(-108, 32.15, 0);
  dais.receiveShadow = true;
  scene.add(dais);
  const daisRing = new THREE.Mesh(new THREE.TorusGeometry(6.0, 0.14, 10, 48), mats.bronze);
  daisRing.rotation.x = Math.PI / 2;
  daisRing.position.set(-108, 32.38, 0);
  scene.add(daisRing);
  const sealMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(10.5, 10.5),
    new THREE.MeshBasicMaterial({
      map: mats.teleportSealTex, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false
    })
  );
  sealMesh.rotation.x = -Math.PI / 2;
  sealMesh.position.set(-108, 32.42, 0);
  scene.add(sealMesh);
  anim.sealMesh = sealMesh;
  // Wind-shielding basalt colonnade behind teleport gate
  for (let i = -2; i <= 2; i++) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.72, 6.2, 10), mats.basalt);
    col.position.set(-120, 35.1, i * 4.5);
    col.castShadow = true;
    scene.add(col);
  }
  const archBeam = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.1, 20.5), mats.basalt);
  archBeam.position.set(-120, 38.4, 0);
  scene.add(archBeam);

  // TWIN-PENDULUM BRONZE TIDE BELL TOWER (-78, 32, 26)
  const tower = new THREE.Group();
  tower.position.set(-78, 32, 26);
  const tBase = new THREE.Mesh(new THREE.BoxGeometry(7.6, 15, 7.6), mats.basalt);
  tBase.position.y = 7.5; tBase.castShadow = true;
  tower.add(tBase);
  const tBelfry = new THREE.Mesh(new THREE.BoxGeometry(6.2, 5.5, 6.2), mats.wood);
  tBelfry.position.y = 17.5;
  tower.add(tBelfry);
  const tRoof = new THREE.Mesh(new THREE.ConeGeometry(5.8, 5.2, 4), mats.roof);
  tRoof.rotation.y = Math.PI / 4; tRoof.position.y = 22.8;
  tower.add(tRoof);
  // Giant E2 Bronze Bell + Swinging Twin Pendulum
  const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.75, 2.3, 18), mats.bronze);
  bell.position.set(0, 17.8, 0);
  tower.add(bell);
  const pendulum = new THREE.Group();
  pendulum.position.set(0, 14.5, 3.9);
  const pRod = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 6.4, 8), mats.bronze);
  pRod.position.y = -3.2;
  const pBob = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.25, 18), mats.bronze);
  pBob.rotation.x = Math.PI / 2; pBob.position.y = -6.4;
  pendulum.add(pRod, pBob);
  tower.add(pendulum);
  anim.pendulum = pendulum;
  // Alert Beacon Lantern atop Bell Tower
  const beaconMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 2.0 });
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.85, 14, 12), beaconMat);
  beacon.position.y = 25.8;
  tower.add(beacon);
  anim.bellBeaconMat = beaconMat;
  // Bulletin Board at South Steps
  const board = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.0, 0.22), mats.wood);
  board.position.set(0, 2.0, 4.4);
  tower.add(board);
  scene.add(tower);

  // TIDEMARK INN (潮痕亭酒館, -96, 32, 18)
  const inn = makeHarborHouse(mats, 12, 8.6, 9.5, true);
  inn.position.set(-96, 32, 18);
  inn.rotation.y = Math.PI * 0.08;
  scene.add(inn);

  // KLAUS'S BRINE-SMITHY (-98, 32, -24) with Dual-Bath Forge (Water + Glowing Molten Salt!)
  const smithy = makeHarborHouse(mats, 11, 7.2, 8.5, false);
  smithy.position.set(-98, 32, -26);
  scene.add(smithy);
  // Outdoor Covered Dual-Tank Quench Forge
  const forgeGroup = new THREE.Group();
  forgeGroup.position.set(-92, 32, -21);
  const anvil = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.9, 0.65), mats.steel);
  anvil.position.set(0, 0.45, 0);
  const waterTank = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.95, 1.1), mats.basalt);
  waterTank.position.set(-2.2, 0.48, -0.6);
  const waterFill = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.1, 0.8), new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.15 }));
  waterFill.position.set(-2.2, 0.96, -0.6);
  const saltTank = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.95, 1.1), mats.steel);
  saltTank.position.set(2.2, 0.48, -0.6);
  const saltFill = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.12, 0.8), mats.moltenSalt);
  saltFill.position.set(2.2, 0.98, -0.6);
  const forgeLight = new THREE.PointLight(0xff7b33, 24, 18, 1.6);
  forgeLight.position.set(2.2, 2.2, -0.6);
  forgeGroup.add(anvil, waterTank, waterFill, saltTank, saltFill, forgeLight);
  scene.add(forgeGroup);

  // LOTTI'S CLIFFSIDE NICHE-KEEPER HUT (-72, 32, 40) (@bruceko PR #46)
  const lottiHut = makeHarborHouse(mats, 7.2, 5.6, 6.4, false);
  lottiHut.position.set(-72, 32, 41);
  lottiHut.rotation.y = -0.35;
  scene.add(lottiHut);
  // Brass Status Tag Rack outside Lotti's Hut
  const tagRack = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.8, 0.18), mats.wood);
  tagRack.position.set(-75.2, 33.1, 37.2);
  tagRack.rotation.y = -0.35;
  scene.add(tagRack);
  for (let i = 0; i < 3; i++) {
    const tag = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.08, 12), mats.bronze);
    tag.rotation.x = Math.PI / 2;
    tag.position.set(-75.8 + i * 0.65, 33.3, 37.35);
    scene.add(tag);
  }

  // Supporting Brinehold Town Houses framing the harbor cliff street
  [
    { x: -116, z: -20, ry: 0.4, w: 9.5, h: 8.2, d: 8.2 },
    { x: -118, z: 22, ry: 1.2, w: 9.0, h: 7.4, d: 7.8 },
    { x: -80, z: -24, ry: -0.2, w: 8.6, h: 7.2, d: 7.4 }
  ].forEach(cfg => {
    const house = makeHarborHouse(mats, cfg.w, cfg.h, cfg.d, false);
    house.position.set(cfg.x, 32, cfg.z);
    house.rotation.y = cfg.ry;
    scene.add(house);
  });

  // --- C. MAIN TRIPLE SUSPENSION CABLEWAY (X = -54 -> +54, Z = 0) ---
  [
    { x: -55, y: 32, side: -1 },
    { x: 55, y: 28, side: 1 }
  ].forEach(st => {
    const g = new THREE.Group();
    g.position.set(st.x, st.y, 0);
    const pier = new THREE.Mesh(new THREE.BoxGeometry(7.5, 4.2, 13.0), mats.basalt);
    pier.position.y = -1.6;
    g.add(pier);
    // Steel gantry frame
    [-4.8, 4.8].forEach(gz => {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 9.6, 1.1), mats.steel);
      pillar.position.set(0, 4.8, gz);
      pillar.castShadow = true;
      g.add(pillar);
    });
    const cross = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.1, 11.2), mats.steel);
    cross.position.set(0, 9.4, 0);
    g.add(cross);
    // Animated Waterwheel Winch
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.22, 8, 16), mats.wood);
    wheel.position.set(-st.side * 3.8, 3.0, 5.4);
    for (let k = 0; k < 6; k++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.2, 0.2), mats.bronze);
      spoke.rotation.z = (k / 6) * Math.PI;
      wheel.add(spoke);
    }
    g.add(wheel);
    anim.waterwheels.push(wheel);
    // Status Wind Flag atop gantry
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 4.2, 8), mats.steel);
    pole.position.set(0, 11.6, -4.8);
    const flagMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.7, side: THREE.DoubleSide });
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.4), flagMat);
    flag.position.set(1.3, 12.9, -4.8);
    g.add(pole, flag);
    anim.cableFlags.push({ mesh: flag, mat: flagMat });
    scene.add(g);
  });

  // 3 Massive Tensioned Forged-Steel Catenary Cables spanning the Fjord
  [-3.2, 0, 3.2].forEach(cz => {
    const pts = [];
    for (let i = 0; i <= 24; i++) {
      const t = i / 24;
      const cx = -55 + t * 110;
      const cy = (32 + 8.6) * (1 - t) + (28 + 8.6) * t - Math.sin(t * Math.PI) * 3.4;
      pts.push(new THREE.Vector3(cx, cy, cz));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const cable = new THREE.Mesh(new THREE.TubeGeometry(curve, 28, cz === 0 ? 0.16 : 0.11, 6, false), mats.steel);
    scene.add(cable);
  });

  // 2 Rideable Animated Timber-and-Iron Cable Cages
  [-3.2, 3.2].forEach((cz, idx) => {
    const cage = new THREE.Group();
    const pulley = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.55, 0.6), mats.bronze);
    const hanger = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.8, 8), mats.steel);
    hanger.position.y = -1.5;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.25, 2.6), mats.wood);
    deck.position.y = -4.2;
    const rail = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.15, 2.6), mats.steel);
    rail.material = new THREE.MeshStandardMaterial({ color: 0x4b5563, wireframe: true });
    rail.position.y = -3.5;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.18, 2.8), mats.wood);
    roof.position.y = -2.2;
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), mats.warmWindow);
    lantern.position.set(0, -2.5, 0);
    cage.add(pulley, hanger, deck, rail, roof, lantern);
    cage.userData = { zOffset: cz, phase: idx * 0.5, dir: idx === 0 ? 1 : -1 };
    scene.add(cage);
    anim.cages.push(cage);
  });

  // --- D. EAST SALTLEDGE VILLAGE (+68, 28, 2) ---
  const caravanHall = makeHarborHouse(mats, 12.5, 8.0, 9.2, true);
  caravanHall.position.set(70, 28, 12);
  caravanHall.rotation.y = -Math.PI * 0.5;
  scene.add(caravanHall);
  const smokehouse = makeHarborHouse(mats, 8.5, 6.2, 7.5, false);
  smokehouse.position.set(72, 28, -14);
  smokehouse.rotation.y = -Math.PI * 0.42;
  scene.add(smokehouse);
  // Salt-Evaporation Drying Pans glistening white
  for (let i = 0; i < 3; i++) {
    const pan = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.45, 5.2), mats.basalt);
    pan.position.set(86, 28.2, -10 + i * 7.4);
    const saltBed = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.2, 4.4), mats.saltCrystal);
    saltBed.position.set(86, 28.48, -10 + i * 7.4);
    scene.add(pan, saltBed);
  }

  // --- E. EAST CLIFFLINE WALK (Instanced Timber Catwalk & Handrail Posts — 2 Draw Calls!) ---
  const cliffDecks = [];
  const cliffPosts = [];
  for (let z = -34; z >= -114; z -= 10) {
    const py = getFloor15Height(72, z);
    cliffDecks.push({ x: 72, y: py + 0.15, z });
    cliffPosts.push({ x: 72 - 2.2, y: py + 0.8, z }, { x: 72 + 2.2, y: py + 0.8, z });
  }
  addInstanced(new THREE.BoxGeometry(4.8, 0.35, 10.2), mats.wood, cliffDecks, false, true);
  addInstanced(new THREE.CylinderGeometry(0.11, 0.12, 1.3, 6), mats.wood, cliffPosts, false, false);

  // --- F. RIVET-PILLAR HOLLOW (6 Colossal 8m-Scale Riveted Steel Pillars — 2 Instanced Draw Calls!) ---
  const pillarCoords = [
    [-16, 46], [0, 42], [16, 46],
    [-14, 62], [2, 66], [18, 60]
  ];
  const pillarShafts = [];
  const pillarRings = [];
  pillarCoords.forEach(([px, pz]) => {
    pillarShafts.push({ x: px, y: 17, z: pz });
    [4, 11, 18, 26].forEach(ry => {
      pillarRings.push({ x: px, y: ry, z: pz, rx: Math.PI / 2 });
    });
  });
  addInstanced(new THREE.CylinderGeometry(2.5, 2.75, 34, 14), mats.steel, pillarShafts, true, true);
  addInstanced(new THREE.TorusGeometry(2.68, 0.26, 8, 16), mats.bronze, pillarRings, false, false);

  // 3 Bronze Resonance Pipe Sockets (for Heinz's quest 《聽鐘的測潮人》)
  [
    { x: -12, z: 6 },
    { x: -6, z: 48 },
    { x: -10, z: -134 }
  ].forEach((loc, idx) => {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 3.6, 12), mats.bronze);
    pipe.position.set(loc.x, getFloor15Height(loc.x, loc.z) + 1.8, loc.z);
    pipe.visible = false; // Appears once player plants pipe!
    scene.add(pipe);
    anim.resonancePipes.push(pipe);
  });

  // --- G. HIDDEN SUBMERGED QUENCH-VAULT (-46, 0, +56) ---
  const vaultGroup = new THREE.Group();
  vaultGroup.position.set(-46, 0.2, 56);
  const arch = new THREE.Mesh(new THREE.TorusGeometry(5.6, 1.5, 8, 16, Math.PI), mats.basalt);
  arch.rotation.y = Math.PI / 2;
  arch.position.set(5.5, 0, 0);
  vaultGroup.add(arch);
  const ceiling = new THREE.Mesh(new THREE.BoxGeometry(14, 1.4, 12), mats.basalt);
  ceiling.position.set(-1, 6.2, 0);
  vaultGroup.add(ceiling);
  // Ancient Unrusted Cast-Iron Salt-Bath Forge + Cracked Forgemaster Stele
  const oldForge = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.25, 1.8), mats.steel);
  oldForge.position.set(-2, 0.65, 0);
  const oldSalt = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.16, 1.3), mats.moltenSalt);
  oldSalt.position.set(-2, 1.32, 0);
  const stele = new THREE.Mesh(new THREE.BoxGeometry(0.55, 3.2, 2.2), mats.basalt);
  stele.position.set(-5.2, 1.6, 0);
  const vLight = new THREE.PointLight(0xff7a29, 26, 18, 1.5);
  vLight.position.set(-2, 3.2, 0);
  vaultGroup.add(oldForge, oldSalt, stele, vLight);
  scene.add(vaultGroup);

  // --- H. 4 ELEVATED +20m SHELTER NICHES (Instanced 80 Rungs & 8 Rails -> 2 Draw Calls!) ---
  const niches = [
    { id: 'north',   x: -44, z: -78, dir: 1 },
    { id: 'central', x: -45, z: 6,   dir: 1 },
    { id: 'south',   x: -44, z: 92,  dir: 1 },
    { id: 'east4',   x: 45,  z: -48, dir: -1 }
  ];
  const ladderRails = [];
  const ladderRungs = [];
  const nicheLedges = [];
  const nicheRoofs = [];
  const nicheLamps = [];
  niches.forEach(n => {
    nicheLedges.push({ x: n.x, y: 20.0, z: n.z });
    nicheRoofs.push({ x: n.x, y: 23.8, z: n.z });
    nicheLamps.push({ x: n.x + n.dir * 3.1, y: 22.8, z: n.z });
    // Iron Rescue Ladder running 20m straight down to canyon floor!
    ladderRails.push(
      { x: n.x + n.dir * 3.7, y: 10.2, z: n.z - 0.55 },
      { x: n.x + n.dir * 3.7, y: 10.2, z: n.z + 0.55 }
    );
    for (let ry = 0; ry < 20; ry += 1.0) {
      ladderRungs.push({ x: n.x + n.dir * 3.7, y: 20.0 - ry, z: n.z, rx: Math.PI / 2 });
    }
    // South Niche Supply Crate (Lotti's quest clue!)
    if (n.id === 'south') {
      const crate = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.0, 1.1), mats.wood);
      crate.position.set(n.x - 0.5, 21.1, n.z + 1.5);
      scene.add(crate);
    }
  });
  addInstanced(new THREE.BoxGeometry(7.2, 1.2, 8.6), mats.basalt, nicheLedges, true, true);
  addInstanced(new THREE.BoxGeometry(6.8, 0.6, 8.2), mats.wood, nicheRoofs, false, false);
  addInstanced(new THREE.SphereGeometry(0.42, 10, 10), mats.warmWindow, nicheLamps, false, false);
  addInstanced(new THREE.CylinderGeometry(0.08, 0.08, 20.4, 6), mats.steel, ladderRails, false, false);
  addInstanced(new THREE.CylinderGeometry(0.05, 0.05, 1.15, 6), mats.bronze, ladderRungs, false, false);

  // --- I. NORTH ANCHORPOST VANGUARD BASE (+44, 22, -124) ---
  const ap = new THREE.Group();
  ap.position.set(44, 22.0, -124);
  const apDeck = new THREE.Mesh(new THREE.CylinderGeometry(17, 19, 1.0, 20), mats.cobble);
  apDeck.position.y = -0.3;
  ap.add(apDeck);
  // DKB Crimson Tent & ALS Blue Tent
  const dkbTent = new THREE.Mesh(new THREE.ConeGeometry(4.2, 4.4, 5), mats.redCloth);
  dkbTent.position.set(-5.5, 2.2, -4);
  const alsTent = new THREE.Mesh(new THREE.ConeGeometry(4.2, 4.4, 5), mats.blueCloth);
  alsTent.position.set(5.5, 2.2, -3);
  const brazier = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 0.7, 1.1, 10), mats.steel);
  brazier.position.set(0, 0.6, 1.5);
  const fire = new THREE.Mesh(new THREE.SphereGeometry(0.65, 10, 10), mats.moltenSalt);
  fire.position.set(0, 1.4, 1.5);
  const fireLight = new THREE.PointLight(0xff8c32, 32, 26, 1.5);
  fireLight.position.set(0, 3.0, 1.5);
  ap.add(dkbTent, alsTent, brazier, fire, fireLight);
  scene.add(ap);

  // --- J. SUNKEN SLUICE LABYRINTH & BOSS CHAMBER GATE (0, 0.5, -168) ---
  const lab = new THREE.Group();
  lab.position.set(0, 0, -164);
  // Massive flanking riveted basalt-and-steel dam walls
  [-18, 18].forEach(lx => {
    const towerW = new THREE.Mesh(new THREE.BoxGeometry(11, 32, 26), mats.basalt);
    towerW.position.set(lx, 16, 0);
    towerW.castShadow = true;
    lab.add(towerW);
    const steelBand = new THREE.Mesh(new THREE.BoxGeometry(11.4, 2.2, 26.4), mats.steel);
    steelBand.position.set(lx, 18, 0);
    lab.add(steelBand);
  });
  // Sluice Gate Overhead Lintel
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(36, 6.5, 8.5), mats.steel);
  lintel.position.set(0, 16.5, 14);
  lab.add(lintel);
  // 3 Interactive Bronze Counterweight Winches in mid-courtyard
  [-8.5, 0, 8.5].forEach((wx, idx) => {
    const wg = new THREE.Group();
    wg.position.set(wx, 4.1, 2.0);
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, 1.4, 10), mats.basalt);
    ped.position.y = 0.7;
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.14, 8, 12), mats.bronze);
    wheel.position.y = 1.65;
    wg.add(ped, wheel);
    lab.add(wg);
    anim.winchHandles.push(wheel);
  });
  // Top Boss Chamber Portal Gate (Leads straight to ./boss.html!)
  const bossArch = new THREE.Mesh(new THREE.TorusGeometry(5.2, 0.72, 10, 24, Math.PI), mats.bronze);
  bossArch.position.set(0, 8.3, -16.5);
  const bossDoor = new THREE.Mesh(new THREE.PlaneGeometry(8.8, 8.8), new THREE.MeshStandardMaterial({
    color: 0x3b0d17, emissive: 0xe11d48, emissiveIntensity: 0.95, roughness: 0.3, side: THREE.DoubleSide
  }));
  bossDoor.position.set(0, 11.4, -16.6);
  const bossRing = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.16, 8, 32), new THREE.MeshBasicMaterial({ color: 0xfde68a }));
  bossRing.position.set(0, 11.6, -16.4);
  const bossLight = new THREE.PointLight(0xff425c, 42, 32, 1.4);
  bossLight.position.set(0, 12.5, -14);
  lab.add(bossArch, bossDoor, bossRing, bossLight);
  anim.bossPortalRing = bossRing;
  scene.add(lab);

  return anim;
}

/* ============================================================================
 * 3. ARTICULATED 3D NPC RIGS & FLOATING SAO NAMEPLATES
 * ============================================================================ */
export function makeFloatingLabel(text, subText = '', accentHex = '#34e0a1') {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 512, 128);
  ctx.fillStyle = 'rgba(10, 16, 26, 0.78)';
  ctx.beginPath();
  ctx.roundRect(24, 18, 464, 92, 14);
  ctx.fill();
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 30px "Noto Serif TC", "Microsoft JhengHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(text, 256, 58);

  if (subText) {
    ctx.fillStyle = accentHex;
    ctx.font = '600 20px "JetBrains Mono", Consolas, monospace';
    ctx.fillText(subText, 256, 92);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  sp.scale.set(4.6, 1.15, 1);
  return sp;
}

export function buildNpcRig(def) {
  const root = new THREE.Group();
  const coatMat = new THREE.MeshStandardMaterial({ color: def.coatHex, roughness: 0.54, metalness: 0.16 });
  const underMat = new THREE.MeshStandardMaterial({ color: 0x222834, roughness: 0.62 });
  const trimMat = new THREE.MeshStandardMaterial({ color: def.trimHex, roughness: 0.30, metalness: 0.72 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xefd5c2, roughness: 0.58 });
  const hairMat = new THREE.MeshStandardMaterial({ color: def.hairHex, roughness: 0.62 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x1e222a, roughness: 0.52 });

  // Sculpted boots & trousers
  [-0.12, 0.12].forEach(lx => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.068, 0.82, 10), underMat);
    leg.position.set(lx, 0.42, 0); leg.castShadow = true;
    const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.088, 0.34, 10), bootMat);
    boot.position.set(lx, 0.17, 0.02);
    root.add(leg, boot);
  });
  // Layered tunic + flared harbor coat skirt + shoulder mantle
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.20, 0.66, 12), coatMat);
  torso.position.y = 1.16; torso.scale.set(1.08, 1, 0.8); torso.castShadow = true;
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.38, 0.58, 14, 1, true), coatMat);
  skirt.material.side = THREE.DoubleSide;
  skirt.position.y = 0.58; skirt.castShadow = true;
  const mantle = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.36, 0.30, 12), coatMat);
  mantle.position.y = 1.38;
  const sash = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.23, 0.09, 12), trimMat);
  sash.position.y = 0.86;
  const strap = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.66, 0.36), trimMat);
  strap.position.set(0, 1.16, 0); strap.rotation.z = 0.52;
  root.add(torso, skirt, mantle, sash, strap);

  // Articulated shoulders & gloved arms
  [-0.30, 0.30].forEach(ax => {
    const sh = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), trimMat);
    sh.position.set(ax, 1.40, 0);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.056, 0.64, 10), coatMat);
    arm.position.set(ax, 1.10, 0.05);
    arm.rotation.z = ax < 0 ? 0.16 : -0.16;
    const glove = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), bootMat);
    glove.position.set(ax * 1.08, 0.78, 0.08);
    root.add(sh, arm, glove);
  });

  // Sculpted head + sculpted hair + collar
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.12, 10), trimMat);
  collar.position.y = 1.52;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 12), skinMat);
  head.position.y = 1.72;
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.66), hairMat);
  hair.position.set(0, 1.74, -0.02);
  root.add(collar, head, hair);

  // Signature character props!
  if (def.id === 'heinz') {
    const cane = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.024, 1.18, 8), trimMat);
    cane.position.set(0.36, 0.65, 0.24);
    const cape = new THREE.Mesh(new THREE.BoxGeometry(0.56, 1.05, 0.08), coatMat);
    cape.position.set(0, 1.02, -0.22); cape.rotation.x = 0.12;
    root.add(cane, cape);
  } else if (def.id === 'klaus') {
    const apron = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.88, 0.08), bootMat);
    apron.position.set(0, 0.86, 0.21);
    const hammer = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.18), trimMat);
    hammer.position.set(0.36, 0.90, 0.34);
    root.add(apron, hammer);
  } else if (def.id === 'marta') {
    const braid = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.035, 0.55, 8), hairMat);
    braid.position.set(0, 1.48, -0.22); braid.rotation.x = 0.25;
    const wrench = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.68, 0.12), trimMat);
    wrench.position.set(-0.36, 0.94, 0.24);
    root.add(braid, wrench);
  } else if (def.id === 'tobias') {
    const satchel = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.36, 0.16), trimMat);
    satchel.position.set(0.28, 0.86, 0.08);
    root.add(satchel);
  } else if (def.id === 'lotti') {
    for (let i = 0; i < 3; i++) {
      const tag = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.025, 10), trimMat);
      tag.rotation.x = Math.PI / 2;
      tag.position.set(-0.22 + i * 0.08, 0.80, 0.24);
      root.add(tag);
    }
    const ropeCoil = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.04, 8, 14), trimMat);
    ropeCoil.position.set(0.28, 0.88, -0.05); ropeCoil.rotation.y = Math.PI / 2;
    root.add(ropeCoil);
  }

  // Ground halo + SAO Nameplate + Quest Marker
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.78, 0.96, 24),
    new THREE.MeshBasicMaterial({ color: def.id === 'lotti' ? 0xfbbf24 : 0x34e0a1, side: THREE.DoubleSide, transparent: true, opacity: 0.72 })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.06;
  root.add(ring);

  const label = makeFloatingLabel(def.name, def.en, def.id === 'lotti' ? '#fbbf24' : '#34e0a1');
  label.position.set(0, 2.75, 0);
  root.add(label);

  const qMark = makeFloatingLabel('!', 'QUEST', '#fbbf24');
  qMark.scale.set(1.1, 0.62, 1);
  qMark.position.set(0, 3.65, 0);
  root.add(qMark);
  root.userData.questMarker = qMark;

  return root;
}

/* ============================================================================
 * 4. SCULPTED ARTICULATED 3D MONSTERS (SHARED MATERIALS + ZERO DUPLICATION!)
 * ============================================================================ */
let _mobSharedCache = null;
function getMobShared(mats) {
  if (_mobSharedCache && _mobSharedCache._mats === mats) return _mobSharedCache;
  _mobSharedCache = {
    _mats: mats,
    chitinMat: new THREE.MeshStandardMaterial({ normalMap: mats.basalt.normalMap, color: 0x3d4d5e, roughness: 0.36, metalness: 0.45 }),
    eyeMat: new THREE.MeshStandardMaterial({ color: 0xffd166, emissive: 0xf59e0b, emissiveIntensity: 1.8 }),
    lizardMat: new THREE.MeshStandardMaterial({ normalMap: mats.basalt.normalMap, color: 0x2f6359, roughness: 0.24, metalness: 0.20 }),
    bellyMat: new THREE.MeshStandardMaterial({ color: 0x8db5a8, roughness: 0.42 }),
    featherMat: new THREE.MeshStandardMaterial({ color: 0x3b4d63, roughness: 0.58 }),
    breastMat: new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.68 }),
    lobMat: new THREE.MeshStandardMaterial({ map: mats.steel.map, normalMap: mats.steel.normalMap, color: 0x4b637e, roughness: 0.32, metalness: 0.72 }),
    eliteMat: new THREE.MeshStandardMaterial({ map: mats.basalt.map, normalMap: mats.steel.normalMap, color: 0x6b3a34, roughness: 0.36, metalness: 0.62 }),
    hpBgGeo: new THREE.PlaneGeometry(2.1, 0.18),
    hpBgMat: new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide }),
    hpFillGeo: new THREE.PlaneGeometry(2.02, 0.12),
    hpFillStdMat: new THREE.MeshBasicMaterial({ color: 0xf43f5e, side: THREE.DoubleSide }),
    hpFillEliteMat: new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide }),
    eyeGeo: new THREE.SphereGeometry(0.095, 8, 8)
  };
  return _mobSharedCache;
}

export function buildMonsterRig(typeId, mats) {
  const g = new THREE.Group();
  const S = getMobShared(mats);
  const { chitinMat, eyeMat, lizardMat, bellyMat, featherMat, breastMat, lobMat, eliteMat } = S;
  const limbs = [];

  if (typeId === 'brine_hermit') {
    // 鹽殼寄居蟹 (Lv.26): Faceted crystal salt dome + spire ridges + asymmetric pincers + 6 jointed legs
    const shell = new THREE.Mesh(new THREE.DodecahedronGeometry(1.08, 1), mats.saltCrystal);
    shell.scale.set(1.08, 0.88, 1.24);
    shell.position.set(0, 0.94, -0.18);
    shell.castShadow = true;
    g.add(shell);
    for (let s = 0; s < 5; s++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.72, 5), mats.saltCrystal);
      const a = (s / 5) * Math.PI * 2;
      spike.position.set(Math.cos(a) * 0.62, 1.48, -0.2 + Math.sin(a) * 0.62);
      spike.rotation.z = -Math.cos(a) * 0.45;
      g.add(spike);
    }
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.58, 12, 10), chitinMat);
    body.scale.set(1.1, 0.68, 1.0);
    body.position.set(0, 0.48, 0.58);
    g.add(body);
    [-0.68, 0.68].forEach((cx, i) => {
      const clawG = new THREE.Group();
      clawG.position.set(cx, 0.56, 0.95);
      const palm = new THREE.Mesh(new THREE.SphereGeometry(0.28 + i * 0.1, 10, 8), mats.bronze);
      palm.scale.set(0.85, 0.75, 1.55);
      const pinch = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.56, 6), mats.saltCrystal);
      pinch.rotation.x = Math.PI / 2; pinch.position.z = 0.48;
      clawG.add(palm, pinch);
      g.add(clawG);
      limbs.push(clawG);
    });
    for (let i = 0; i < 6; i++) {
      const s = i < 3 ? -1 : 1;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.035, 0.92, 6), chitinMat);
      leg.position.set(s * 0.86, 0.34, -0.35 + (i % 3) * 0.45);
      leg.rotation.z = s * 0.68;
      g.add(leg);
      limbs.push(leg);
    }
  } else if (typeId === 'reef_monitor') {
    // 礁霧蜥 (Lv.27): Sinuous wet amphibious monitor with dorsal fin spines & whip tail
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 10), lizardMat);
    torso.scale.set(0.75, 0.68, 1.85);
    torso.position.set(0, 0.50, 0); torso.castShadow = true;
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.95, 7), lizardMat);
    head.rotation.x = Math.PI / 2; head.position.set(0, 0.56, 1.32);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.24, 2.05, 7), lizardMat);
    tail.rotation.x = -Math.PI / 2; tail.position.set(0, 0.38, -1.85);
    g.add(torso, head, tail);
    limbs.push(tail);
    for (let k = -3; k <= 3; k++) {
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.10, 0.38, 4), bellyMat);
      fin.position.set(0, 0.85, k * 0.32);
      g.add(fin);
    }
    [[-0.52, 0.55], [0.52, 0.55], [-0.52, -0.55], [0.52, -0.55]].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.08, 0.54, 7), lizardMat);
      leg.position.set(lx, 0.26, lz); leg.rotation.z = lx > 0 ? -0.45 : 0.45;
      g.add(leg);
      limbs.push(leg);
    });
  } else if (typeId === 'cable_osprey') {
    // 斷崖索翼鶚 (Lv.28): Swept-wing coastal falcon-osprey with bronze talons & crest
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 10), featherMat);
    torso.scale.set(0.8, 0.72, 1.65); torso.position.y = 2.6;
    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), breastMat);
    chest.position.set(0, 2.52, 0.35);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.52, 6), mats.bronze);
    beak.rotation.x = Math.PI * 0.58; beak.position.set(0, 2.66, 0.92);
    g.add(torso, chest, beak);
    [-1, 1].forEach(side => {
      const wg = new THREE.Group();
      wg.position.set(side * 0.32, 2.66, 0);
      const inner = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.09, 0.66), featherMat);
      inner.position.set(side * 0.58, 0, 0);
      const outer = new THREE.Mesh(new THREE.ConeGeometry(0.36, 1.1, 4), featherMat);
      outer.rotation.z = side * -Math.PI / 2;
      outer.position.set(side * 1.48, 0, -0.14);
      wg.add(inner, outer);
      g.add(wg);
      limbs.push(wg);
    });
  } else if (typeId === 'hollow_lobster') {
    // 潮穴巨螯蝦 (Lv.29): Segmented curved metallic-ore carapace, swept antennae, beveled claws & 6 legs!
    for (let seg = 0; seg < 4; seg++) {
      const r = 0.68 - seg * 0.09;
      const plate = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), lobMat);
      plate.scale.set(1.18, 0.72, 1.15);
      plate.position.set(0, 0.78 - seg * 0.06, 0.48 - seg * 0.62);
      plate.castShadow = true;
      g.add(plate);
    }
    [-0.36, 0, 0.36].forEach(tx => {
      const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.14, 0.10, 8), mats.oreGlow);
      fan.scale.set(1.0, 1.0, 1.8);
      fan.position.set(tx, 0.44, -1.92);
      fan.rotation.y = tx * -0.5;
      g.add(fan);
    });
    [-0.25, 0.25].forEach(ax => {
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.012, 2.2, 6), mats.bronze);
      ant.position.set(ax * 2.2, 1.12, 1.55);
      ant.rotation.set(Math.PI * 0.38, 0, ax < 0 ? 0.45 : -0.45);
      g.add(ant);
    });
    [-0.95, 0.95].forEach(cx => {
      const cg = new THREE.Group();
      cg.position.set(cx, 0.72, 0.95);
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.85, 8), mats.bronze);
      arm.rotation.x = Math.PI / 2;
      const mainClaw = new THREE.Mesh(new THREE.SphereGeometry(0.38, 10, 8), lobMat);
      mainClaw.scale.set(0.85, 0.65, 1.85); mainClaw.position.set(0, 0.05, 0.72);
      const blade = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.82, 5), mats.oreGlow);
      blade.rotation.x = Math.PI / 2; blade.position.set(cx > 0 ? -0.14 : 0.14, 0.02, 1.38);
      cg.add(arm, mainClaw, blade);
      g.add(cg);
      limbs.push(cg);
    });
    for (let i = 0; i < 6; i++) {
      const s = i < 3 ? -1 : 1;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.04, 1.05, 6), chitinMat);
      leg.position.set(s * 0.98, 0.42, 0.45 - (i % 3) * 0.55);
      leg.rotation.z = s * 0.72;
      g.add(leg);
      limbs.push(leg);
    }
  } else {
    // 海閘重裝蟹衛 (Lv.30 菁英): Hulking riveted bronze-domed war-crab with sculpted fortress shield claws & 8 legs!
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1.55, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), eliteMat);
    dome.scale.set(1.18, 0.82, 1.05);
    dome.position.set(0, 0.85, 0); dome.castShadow = true;
    const collarRing = new THREE.Mesh(new THREE.TorusGeometry(1.48, 0.16, 8, 16), mats.bronze);
    collarRing.rotation.x = Math.PI / 2; collarRing.position.y = 0.98;
    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.14, 8, 14), mats.bronze);
    crown.rotation.x = Math.PI / 2; crown.position.y = 1.92;
    g.add(dome, collarRing, crown);
    [-1.32, 1.32].forEach(cx => {
      const sg = new THREE.Group();
      sg.position.set(cx, 1.05, 1.15);
      const shieldPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.54, 1.48, 8, 1, false, -0.9, 1.8), mats.steel);
      shieldPlate.rotation.y = cx > 0 ? -0.35 : 0.35;
      const trim = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.08, 6, 10), mats.bronze);
      trim.position.z = 0.45;
      sg.add(shieldPlate, trim);
      g.add(sg);
      limbs.push(sg);
    });
    for (let i = 0; i < 8; i++) {
      const s = i < 4 ? -1 : 1;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.06, 1.45, 7), mats.steel);
      leg.position.set(s * 1.58, 0.55, 0.72 - (i % 4) * 0.52);
      leg.rotation.z = s * 0.65;
      g.add(leg);
      limbs.push(leg);
    }
  }

  // Glowing eyes for crisp silhouette readability (shared geometry + material)
  [-0.24, 0.24].forEach(ex => {
    const eye = new THREE.Mesh(S.eyeGeo, eyeMat);
    eye.position.set(ex, typeId === 'cable_osprey' ? 2.75 : (typeId === 'sluice_guard' ? 1.25 : 0.86), typeId === 'sluice_guard' ? 1.42 : 1.08);
    g.add(eye);
  });

  // Floating SAO Monster HP Bar (shared geometries + materials)
  const hpBarBg = new THREE.Mesh(S.hpBgGeo, S.hpBgMat);
  const hpBarFill = new THREE.Mesh(S.hpFillGeo, typeId === 'sluice_guard' ? S.hpFillEliteMat : S.hpFillStdMat);
  hpBarFill.position.z = 0.01;
  const hpWrap = new THREE.Group();
  hpWrap.add(hpBarBg, hpBarFill);
  hpWrap.position.y = typeId === 'cable_osprey' ? 3.8 : (typeId === 'sluice_guard' ? 2.85 : 2.15);
  g.add(hpWrap);

  g.userData.limbs = limbs;
  g.userData.hpWrap = hpWrap;
  g.userData.hpFill = hpBarFill;
  return g;
}
