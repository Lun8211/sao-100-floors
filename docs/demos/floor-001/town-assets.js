/**
 * SAO 100 Floors — Floor 001 High-Craft Procedural PBR Asset & Architecture Library
 *
 * Zero-download 2026 Three.js photorealism builders:
 * - Procedural 512px PBR Texture Suites (Diffuse + Sobel Normal + Roughness) for:
 *   1. European Fan-Cobblestone Plaza
 *   2. Brutalist Riveted Black-Iron Plates (Black Iron Palace)
 *   3. Medieval Half-Timbered Tudor Plaster & Dark Oak Beams + Mullioned Windows
 *   4. Overlapping Scalloped Clay Terracotta Roof Shingles
 *   5. Furrowed Oak Bark + Alpha-Cutout Leaf-Cluster Cards (alphaTest + normalMap + wind)
 * - Canon Architecture Builders:
 *   - Black Iron Palace (Kokutetsukyu) with flying buttresses, pointed gothic arches & Monument of Life
 *   - Multi-story Half-Timbered Town of Beginnings Houses with overhangs, dormers, balconies & awnings
 *   - Organic Forked-Branch Alpha-Card Oak Trees (no more low-poly spheres!)
 *   - Weathered Gothic Labyrinth Citadel with flying buttresses & bronze boss gatehouse
 */

import * as THREE from 'three';
import { buildPalaceFront } from './palace-front.js';

/* =========================================================
 * SOBEL NORMAL MAP GENERATOR FROM CANVAS LUMINANCE
 * ========================================================= */
export function buildNormalFromCanvas(canvas, strength = 2.8, repeatX = 1, repeatY = 1) {
  const size = canvas.width;
  const ctx = canvas.getContext('2d');
  const img = ctx.getImageData(0, 0, size, size).data;
  const height = new Float32Array(size * size);
  for (let i = 0; i < size * size; i++) {
    height[i] = (img[i * 4] * 0.3 + img[i * 4 + 1] * 0.59 + img[i * 4 + 2] * 0.11) / 255;
  }

  const out = document.createElement('canvas');
  out.width = size; out.height = size;
  const octx = out.getContext('2d');
  const oimg = octx.createImageData(size, size);
  const d = oimg.data;
  const h = (x, y) => height[((y + size) % size) * size + ((x + size) % size)];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (h(x + 1, y - 1) + 2 * h(x + 1, y) + h(x + 1, y + 1)) - (h(x - 1, y - 1) + 2 * h(x - 1, y) + h(x - 1, y + 1));
      const dy = (h(x - 1, y + 1) + 2 * h(x, y + 1) + h(x + 1, y + 1)) - (h(x - 1, y - 1) + 2 * h(x, y - 1) + h(x + 1, y - 1));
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
  octx.putImageData(oimg, 0, 0);
  const tex = new THREE.CanvasTexture(out);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}

function finalizeColorTex(canvas, repeatX = 1, repeatY = 1) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * 2026 Zero-Lag Realism Shader Injection:
 * Adds world-space anti-tiling macro weathering, vertical ground-contact AO,
 * and subtle roughness wear variation directly into MeshStandardMaterial!
 */
function injectWorldWeathering(mat, { isPlaza = false, groundAoH = 2.2, groundAoStr = 0.28, macroStr = 0.14, snowMix = 0 } = {}) {
  mat.customProgramCacheKey = () => [isPlaza, groundAoH, groundAoStr, macroStr, snowMix.toFixed(2)].join(",");
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorldP;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWorldP = (modelMatrix * vec4(transformed, 1.0)).xyz;');

    const snowExtra = isPlaza && snowMix > 0.001 ? `
      float sEdgeX = smoothstep(8.2, 16.0, abs(vWorldP.x)) * step(vWorldP.z, 25.8);
      float sMoat = smoothstep(-16.0, -23.0, vWorldP.z) * smoothstep(3.8, 7.6, abs(vWorldP.x));
      float sGate = smoothstep(16.8, 24.5, vWorldP.z) * step(vWorldP.z, 26.2) * smoothstep(3.6, 8.2, abs(vWorldP.x));
      float sPatch = smoothstep(0.18, 0.72, wN1 * 0.55 + wN2 * 0.45 + 0.15) * step(vWorldP.z, 25.8) * smoothstep(6.2, 9.5, length(vWorldP.xz));
      float sMask = clamp(max(max(sEdgeX * 0.72, sMoat * 0.85), max(sGate * 0.75, sPatch * 0.42)), 0.0, 1.0) * ${snowMix.toFixed(3)};
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.76, 0.82, 0.90), sMask);
    ` : '';

    const plazaExtra = isPlaza ? `
      // Subtle concentric medieval plaza paving rings radiating around Teleport Gate (0,0)
      float pr = length(vWorldP.xz);
      float pRing = smoothstep(0.92, 0.99, abs(sin(pr * 0.72))) * smoothstep(26.0, 6.2, pr);
      diffuseColor.rgb *= (1.0 - pRing * 0.10);
      // Soft baked ambient occlusion near West/East Tudor house walls & North moat curb
      float wallAo = smoothstep(14.0, 20.5, abs(vWorldP.x)) * 0.24;
      float moatAo = smoothstep(-18.5, -23.5, vWorldP.z) * 0.18;
      diffuseColor.rgb *= (1.0 - max(wallAo, moatAo));
      ${snowExtra}
    ` : `
      // Natural vertical ground-contact Ambient Occlusion so architecture feels deeply grounded!
      float gAo = 1.0 - (1.0 - smoothstep(0.0, ${groundAoH.toFixed(2)}, vWorldP.y)) * ${groundAoStr.toFixed(2)};
      diffuseColor.rgb *= gAo;
    `;

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorldP;')
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
         float wN1 = sin(vWorldP.x * 0.19 + sin(vWorldP.z * 0.17) * 1.4) * cos(vWorldP.z * 0.21 + vWorldP.y * 0.15);
         float wN2 = sin(vWorldP.x * 0.53 - vWorldP.z * 0.47 + vWorldP.y * 0.31);
         float macroVar = (wN1 * 0.65 + wN2 * 0.35) * ${macroStr.toFixed(3)};
         diffuseColor.rgb *= (1.0 + macroVar);
         ${plazaExtra}`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
         float rWear = sin(vWorldP.x * 0.27 + vWorldP.z * 0.23) * cos(vWorldP.z * 0.39 - vWorldP.x * 0.18);
         roughnessFactor = clamp(roughnessFactor + rWear * 0.11, 0.18, 0.96);`
      );
  };
  return mat;
}

/** Soft baked radial contact shadow decal material (replaces fragile GPU GTAOPass cleanly!) */
function createContactShadowMaterial() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  g.addColorStop(0, 'rgba(6, 10, 18, 0.62)');
  g.addColorStop(0.55, 'rgba(6, 10, 18, 0.26)');
  g.addColorStop(1, 'rgba(6, 10, 18, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  return new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1
  });
}

/* =========================================================
 * 1. REAL CC0 PHOTOGRAMMETRY PBR TEXTURE SUITES (POLY HAVEN)
 *    Loaded as ultra-crisp 1K WebP (Diffuse + Normal + Roughness)
 * ========================================================= */
const _texLoader = new THREE.TextureLoader();

function loadPbrMap(file, repeatX, repeatY, isColor = false) {
  const tex = _texLoader.load(`./textures/pbr/${file}?v=1`);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createTownPBRMaterials(windTimeUniform, { snowMix = 0 } = {}) {
  // --- A. Real European Cobblestone Plaza (Poly Haven cobblestone_floor_02) ---
  const plazaCobbleMat = injectWorldWeathering(new THREE.MeshStandardMaterial({
    map: loadPbrMap('cobble_diff.webp', 18, 18, true),
    normalMap: loadPbrMap('cobble_nor.webp', 18, 18, false),
    normalScale: new THREE.Vector2(1.45, 1.45),
    roughnessMap: loadPbrMap('cobble_rough.webp', 18, 18, false),
    color: snowMix > 0 ? 0xd9e0ea : 0xe6dccb,
    roughness: 0.86,
    metalness: 0.06
  }), { isPlaza: true, macroStr: 0.14, snowMix });

  // --- B. Real Forged Dark Iron Plates (Black Iron Palace — Poly Haven metal_plate) ---
  const blackIronMat = injectWorldWeathering(new THREE.MeshStandardMaterial({
    map: loadPbrMap('dark_iron_diff.webp', 4, 5, true),
    normalMap: loadPbrMap('dark_iron_nor.webp', 4, 5, false),
    normalScale: new THREE.Vector2(1.35, 1.35),
    roughnessMap: loadPbrMap('dark_iron_rough.webp', 4, 5, false),
    color: 0x3b4454,
    roughness: 0.52,
    metalness: 0.82
  }), { groundAoH: 3.6, groundAoStr: 0.36, macroStr: 0.16 });

  // --- C. Pure Medieval Lime Plaster Stucco (Poly Haven beige_wall_001 — ZERO 2D painted windows!) ---
  const tudorMat = injectWorldWeathering(new THREE.MeshStandardMaterial({
    map: loadPbrMap('plaster_diff.webp', 2, 2, true),
    normalMap: loadPbrMap('plaster_nor.webp', 2, 2, false),
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: loadPbrMap('plaster_rough.webp', 2, 2, false),
    color: 0xf2e8d4,
    roughness: 0.88,
    metalness: 0.02
  }), { groundAoH: 1.4, groundAoStr: 0.16, macroStr: 0.12 });

  // --- D. Real Clay Terracotta Roof Shingles (Poly Haven clay_roof_tiles) ---
  const terracottaMat = new THREE.MeshStandardMaterial({
    map: loadPbrMap('roof_diff.webp', 3, 2, true),
    normalMap: loadPbrMap('roof_nor.webp', 3, 2, false),
    normalScale: new THREE.Vector2(1.4, 1.4),
    roughnessMap: loadPbrMap('roof_rough.webp', 3, 2, false),
    color: 0xd99b84,
    roughness: 0.82,
    metalness: 0.05
  });

  // --- E. Real Medieval Castle Stone Ashlar (Poly Haven castle_brick_01) ---
  const limestoneMat = injectWorldWeathering(new THREE.MeshStandardMaterial({
    map: loadPbrMap('castle_stone_diff.webp', 3, 2, true),
    normalMap: loadPbrMap('castle_stone_nor.webp', 3, 2, false),
    normalScale: new THREE.Vector2(1.35, 1.35),
    roughnessMap: loadPbrMap('castle_stone_rough.webp', 3, 2, false),
    color: 0xded4c2,
    roughness: 0.86,
    metalness: 0.04
  }), { groundAoH: 2.0, groundAoStr: 0.32, macroStr: 0.15 });

  const cloneRepeat = (tex, rx, ry) => {
    const c = tex.clone();
    c.repeat.set(rx, ry);
    c.needsUpdate = true;
    return c;
  };
  const labyrinthStoneMat = new THREE.MeshStandardMaterial({
    map: cloneRepeat(limestoneMat.map, 8, 12),
    normalMap: cloneRepeat(limestoneMat.normalMap, 8, 12),
    normalScale: new THREE.Vector2(1.5, 1.5),
    roughnessMap: cloneRepeat(limestoneMat.roughnessMap, 8, 12),
    color: 0x6c7382,
    roughness: 0.84,
    metalness: 0.12
  });

  // --- F. Dark Slate Gothic Roof + Burnished Brass + Wrought Iron + Real Aged Dark Oak ---
  const slateRoofMat = new THREE.MeshStandardMaterial({
    map: terracottaMat.map,
    normalMap: terracottaMat.normalMap,
    normalScale: new THREE.Vector2(1.35, 1.35),
    roughnessMap: terracottaMat.roughnessMap,
    color: 0x45546b,
    roughness: 0.62,
    metalness: 0.28
  });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd8b878, roughness: 0.24, metalness: 0.90 });
  const wroughtIronMat = new THREE.MeshStandardMaterial({ color: 0x22262e, roughness: 0.38, metalness: 0.86 });
  const oakWoodMat = new THREE.MeshStandardMaterial({
    map: loadPbrMap('oak_wood_diff.webp', 2, 2, true),
    normalMap: loadPbrMap('oak_wood_nor.webp', 2, 2, false),
    normalScale: new THREE.Vector2(1.25, 1.25),
    roughnessMap: loadPbrMap('oak_wood_rough.webp', 2, 2, false),
    color: 0x7c5a44,
    roughness: 0.82,
    metalness: 0.05
  });

  // --- Real Animated Volumetric Brazier Flame Shader (replaces crude orange cones!) ---
  const fireMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: windTimeUniform },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        float sway = sin(uTime * 7.5 + p.y * 5.0 + position.x * 8.0) * 0.08 * uv.y;
        p.x += sway;
        p.z += cos(uTime * 6.2 + p.y * 4.5) * 0.06 * uv.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv - vec2(0.5, 0.0);
        float w = mix(0.42, 0.04, pow(vUv.y, 0.85));
        float flick = sin(vUv.y * 11.0 - uTime * 10.0) * 0.07 + cos(vUv.y * 17.0 - uTime * 14.0) * 0.04;
        float shape = smoothstep(w, w * 0.15, abs(p.x + flick * vUv.y));
        float vert = smoothstep(0.0, 0.18, vUv.y) * smoothstep(1.0, 0.22, vUv.y);
        float alpha = shape * vert;
        vec3 col = mix(vec3(1.0, 0.34, 0.06), vec3(1.0, 0.84, 0.35), smoothstep(0.0, 0.65, 1.0 - vUv.y));
        col += vec3(1.0, 0.96, 0.82) * smoothstep(0.38, 0.0, length(vec2(p.x * 2.2, vUv.y - 0.18))) * 0.7;
        gl_FragColor = vec4(col * 1.45, alpha * 0.92);
      }
    `
  });

  // --- G. Furrowed Oak Bark + Alpha-Cutout Organic Leaf Cluster Card Material ---
  const barkC = document.createElement('canvas');
  barkC.width = 256; barkC.height = 256;
  const bc = barkC.getContext('2d');
  bc.fillStyle = '#3b2b1f';
  bc.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 180; i++) {
    const x = Math.random() * 256;
    const w = 3 + Math.random() * 8;
    const shade = 42 + Math.floor(Math.random() * 34);
    bc.fillStyle = `rgb(${shade + 12}, ${shade}, ${shade - 10})`;
    bc.fillRect(x, 0, w, 256);
  }
  const barkMat = new THREE.MeshStandardMaterial({
    map: finalizeColorTex(barkC, 2, 3),
    normalMap: buildNormalFromCanvas(barkC, 4.5, 2, 3),
    roughness: 0.92
  });

  // Alpha-cutout lush oak leaf cluster sprite (drawn procedurally with 55 individual overlapping leaflets!)
  const leafC = document.createElement('canvas');
  leafC.width = 256; leafC.height = 256;
  const lc = leafC.getContext('2d');
  lc.clearRect(0, 0, 256, 256);
  // Central fine twig
  lc.strokeStyle = '#3d2b1c';
  lc.lineWidth = 4;
  lc.beginPath(); lc.moveTo(128, 245); lc.quadraticCurveTo(124, 150, 132, 46); lc.stroke();
  for (let i = 0; i < 260; i++) {
    const ang = (i / 260) * Math.PI * 2 + Math.random() * 0.4;
    const dist = 16 + Math.pow(Math.random(), 0.65) * 90;
    const lx = 128 + Math.cos(ang) * dist;
    const ly = 126 + Math.sin(ang) * dist;
    const r = 5 + Math.random() * 7;
    // Deep forest core transitioning to sunlit golden-emerald leaf tips
    const outer = dist / 105;
    const rr = Math.round(32 + outer * 53 + Math.random() * 16);
    const gg = Math.round(55 + outer * 51 + Math.random() * 22);
    const bb = Math.round(42 + outer * 17 + Math.random() * 10);
    lc.save();
    lc.translate(lx, ly);
    lc.rotate(ang + (Math.random() - 0.5) * 0.7);
    lc.fillStyle = `rgb(${rr},${gg},${bb})`;
    lc.beginPath();
    lc.ellipse(0, 0, r, r * 0.56, 0, 0, Math.PI * 2);
    lc.fill();
    // Subtle center leaf vein highlight
    lc.strokeStyle = `rgba(${rr + 42},${gg + 46},${bb + 18},0.35)`;
    lc.lineWidth = 1;
    lc.beginPath(); lc.moveTo(-r * 0.7, 0); lc.lineTo(r * 0.7, 0); lc.stroke();
    lc.restore();
  }
  const leafTex = new THREE.CanvasTexture(leafC);
  leafTex.colorSpace = THREE.SRGBColorSpace;
  leafTex.anisotropy = 4;
  const leafNorm = buildNormalFromCanvas(leafC, 2.2, 1, 1);

  const leafCardMat = new THREE.MeshStandardMaterial({
    map: leafTex,
    normalMap: leafNorm,
    normalScale: new THREE.Vector2(0.85, 0.85),
    alphaTest: 0.45,
    roughness: 0.74,
    metalness: 0.04,
    side: THREE.DoubleSide
  });
  // Inject GPU vertex leaf-rustle wind shader into standard PBR leaf material!
  leafCardMat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windTimeUniform;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWindTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vec4 localLeaf = vec4(transformed, 1.0);
         #ifdef USE_INSTANCING
           localLeaf = instanceMatrix * localLeaf;
         #endif
         vec4 wpLeaf = modelMatrix * localLeaf;
         float rustle = sin(uWindTime * 2.4 + wpLeaf.x * 0.7 + wpLeaf.z * 0.6) * 0.14;
         transformed.x += rustle * (uv.y);
         transformed.z += cos(uWindTime * 1.9 + wpLeaf.z * 0.8) * 0.09 * (uv.y);`
      );
  };

  // --- H. Procedural Gothic Stained-Glass Rose Window (512px) ---
  const roseC = document.createElement('canvas');
  roseC.width = 512; roseC.height = 512;
  const rctx = roseC.getContext('2d');
  const rcx = 256, rcy = 256;
  rctx.fillStyle = '#0d111a';
  rctx.fillRect(0, 0, 512, 512);
  // Enamel, lead and glass share the twelve axes of the physical tracery.
  rctx.translate(rcx, rcy);
  const colors = ['#183860', '#4080a4', '#80c9cf', '#e5bd7a', '#315281', '#1c6d86'];
  rctx.lineWidth = 2.6;
  rctx.strokeStyle = '#152238';
  for (let i=0; i<12; i++) {
    for (let j=0; j<11; j++) {
      const r = 21 + j*22;
      for (let side of [-1,1]) {
        rctx.fillStyle = colors[(i%2 + j*2 + (side+1)) % colors.length];
        rctx.beginPath();
        rctx.arc(0,0,r,0,side*Math.PI/12,side<0);
        rctx.arc(0,0,r+23,side*Math.PI/12,0,side>0);
        rctx.closePath();
        rctx.fill();
        rctx.stroke();
      }
    }
    rctx.rotate(Math.PI/6);
  }
  rctx.fillStyle = '#ffde98';
  rctx.beginPath();
  for (let i=0; i<24; i++) {
    const a=i*Math.PI/12, r=i%2 ? 23 : 56;
    rctx.lineTo(r*Math.cos(a),r*Math.sin(a));
  }
  rctx.fill();
  rctx.stroke();
  const roseTex = new THREE.CanvasTexture(roseC);
  roseTex.colorSpace = THREE.SRGBColorSpace;
  const roseGlassMat = new THREE.MeshStandardMaterial({
    map: roseTex,
    emissiveMap: roseTex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.95,
    roughness: 0.2,
    metalness: 0.1
  });

  // --- I. Engraved Monument of Life Texture (Glowing Cyan-Gold Player Names!) ---
  const monC = document.createElement('canvas');
  monC.width = 256; monC.height = 512;
  const mctx = monC.getContext('2d');
  mctx.fillStyle = '#0e131c';
  mctx.fillRect(0, 0, 256, 512);
  mctx.strokeStyle = 'rgba(216, 184, 120, 0.55)';
  mctx.lineWidth = 4;
  mctx.strokeRect(10, 10, 236, 492);
  mctx.fillStyle = '#e5c88c';
  mctx.font = 'bold 14px monospace';
  mctx.textAlign = 'center';
  mctx.fillText('MONUMENT OF LIFE', 128, 38);
  // Hundreds of fine engraved glowing player name rows
  for (let row = 0; row < 44; row++) {
    const y = 58 + row * 10;
    for (let col = 0; col < 3; col++) {
      const x = 22 + col * 74;
      const w = 36 + ((row * 17 + col * 31) % 24);
      const isStruck = (row * 7 + col * 13) % 19 === 0;
      mctx.fillStyle = isStruck ? 'rgba(220, 75, 92, 0.55)' : 'rgba(135, 224, 255, 0.72)';
      mctx.fillRect(x, y, w, 2.5);
    }
  }
  const monTex = new THREE.CanvasTexture(monC);
  monTex.colorSpace = THREE.SRGBColorSpace;
  const monumentMat = new THREE.MeshStandardMaterial({
    map: monTex,
    emissiveMap: monTex,
    emissive: new THREE.Color(0x9be6ff),
    emissiveIntensity: 0.62,
    roughness: 0.22,
    metalness: 0.82
  });

  // --- J. Radial Carved Marble Teleport Dais Texture ---
  const daisC = document.createElement('canvas');
  daisC.width = 512; daisC.height = 512;
  const dctx = daisC.getContext('2d');
  dctx.fillStyle = '#d5cec0';
  dctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4000; i++) {
    dctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,252,245,0.18)' : 'rgba(120,112,96,0.14)';
    dctx.fillRect(Math.random() * 512, Math.random() * 512, 4, 4);
  }
  [70, 130, 190, 244].forEach(rad => {
    dctx.strokeStyle = 'rgba(92, 84, 70, 0.45)';
    dctx.lineWidth = 3;
    dctx.beginPath(); dctx.arc(256, 256, rad, 0, Math.PI * 2); dctx.stroke();
  });
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    dctx.strokeStyle = 'rgba(92, 84, 70, 0.35)';
    dctx.lineWidth = 2;
    dctx.beginPath();
    dctx.moveTo(256 + Math.cos(a) * 70, 256 + Math.sin(a) * 70);
    dctx.lineTo(256 + Math.cos(a) * 250, 256 + Math.sin(a) * 250);
    dctx.stroke();
  }
  const marbleDaisMat = new THREE.MeshStandardMaterial({
    map: finalizeColorTex(daisC, 1, 1),
    normalMap: buildNormalFromCanvas(daisC, 2.4, 1, 1),
    roughness: 0.48,
    metalness: 0.14
  });

  // --- K. Mossy Field Granite Boulder Material ---
  const rockC = document.createElement('canvas');
  rockC.width = 256; rockC.height = 256;
  const rkc = rockC.getContext('2d');
  rkc.fillStyle = '#6c6e69';
  rkc.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2500; i++) {
    const p = Math.random();
    rkc.fillStyle = p < 0.25 ? 'rgba(65, 96, 46, 0.35)' : (p < 0.65 ? 'rgba(135,138,132,0.28)' : 'rgba(42,44,40,0.32)');
    rkc.fillRect(Math.random() * 256, Math.random() * 256, 5, 5);
  }
  const boulderMat = new THREE.MeshStandardMaterial({
    map: finalizeColorTex(rockC, 2, 2),
    normalMap: buildNormalFromCanvas(rockC, 4.0, 2, 2),
    roughness: 0.88,
    metalness: 0.06
  });

  const contactShadowMat = createContactShadowMaterial();
  // Reflective Physical Medieval Casement Window Glass (catches live sky + warm amber interior glow at dusk/dawn!)
  const windowGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x263a52,
    emissive: new THREE.Color(0xffb454),
    emissiveIntensity: 0.22,
    roughness: 0.09,
    metalness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06
  });

  // Shared Warm Lantern Glass Material (triggers soft golden halo in aincrad-lighting.js linear bloom!)
  const warmLanternMat = new THREE.MeshStandardMaterial({
    color: 0xfff3d4,
    emissive: new THREE.Color(0xffc05c),
    emissiveIntensity: 1.15,
    roughness: 0.2,
    metalness: 0.05
  });

  // Procedural Striped European Market Awning Textures (crimson/ivory & sapphire/ivory)
  function makeAwningTex(stripeHex) {
    const ac = document.createElement('canvas');
    ac.width = 256; ac.height = 128;
    const actx = ac.getContext('2d');
    const stripeW = 32;
    for (let x = 0; x < 256; x += stripeW) {
      actx.fillStyle = (x / stripeW) % 2 === 0 ? stripeHex : '#f3ebd8';
      actx.fillRect(x, 0, stripeW, 128);
    }
    // Subtle woven fabric horizontal texture & dark bottom trim
    actx.fillStyle = 'rgba(20, 14, 10, 0.12)';
    for (let y = 0; y < 128; y += 6) actx.fillRect(0, y, 256, 1);
    actx.fillStyle = '#d4aa58';
    actx.fillRect(0, 118, 256, 10);
    return finalizeColorTex(ac, 2, 1);
  }
  const awningCrimsonMat = new THREE.MeshStandardMaterial({ map: makeAwningTex('#9c2332'), roughness: 0.78 });
  const awningAzureMat = new THREE.MeshStandardMaterial({ map: makeAwningTex('#234c75'), roughness: 0.78 });

  return {
    plazaCobbleMat,
    blackIronMat,
    tudorMat,
    terracottaMat,
    limestoneMat,
    labyrinthStoneMat,
    slateRoofMat,
    brassMat,
    wroughtIronMat,
    oakWoodMat,
    barkMat,
    leafCardMat,
    roseGlassMat,
    monumentMat,
    marbleDaisMat,
    boulderMat,
    contactShadowMat,
    windowGlassMat,
    warmLanternMat,
    awningCrimsonMat,
    awningAzureMat,
    fireMat
  };
}

/* =========================================================
 * LIVE 2048x1024 CANON MONUMENT OF LIFE WALL TEXTURE
 * 開服時刻的名錄節錄與建造者銘牌
 * ========================================================= */
// 開服時刻的碑文快照，與查詢視窗共用同一份名錄。
export const registry = ['Agil', 'Argo', 'Asuna', 'Caynz', 'Coper', 'Corvatz', 'Diavel', 'Ducker', 'Egbert', 'Fuujin', 'Godfree', 'Grimlock', 'Griselda', 'Heathcliff', 'Hafner', 'Keita', 'Kibaou', 'Kirito', 'Klein', 'Kobatz', 'Kuradeel', 'Lind', 'Lisbeth', 'Morte', 'Nautilus', 'Nezha', 'Nishida', 'PoH', 'Rosalia', 'Sachi', 'Sasha', 'Sasamaru', 'Schmitt', 'Shivata', 'Silica', 'Tetsuo', 'Thinker', 'Yolko', 'Yulier', 'Yuna'];
const roots = ['Ael','Bel','Cal','Dor','Eri','Fal','Gar','Hal','Ira','Jin','Kai','Leo','Mir','Nox','Orv','Pax','Ren','Sol','Tor','Val','Wyr','Xan','Yor','Zen'];
for (const suffix of ['ric','win','den']) {
  for (const root of roots) registry.push(root + suffix);
}
registry.sort();
registry.length = Math.min(registry.length, 108);

export function buildMonumentOfLifeTexture(builders = []) {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 1024;
  const ctx = c.getContext('2d');

  // Deep brushed black-iron obsidian slate background
  const bg = ctx.createLinearGradient(0, 0, 0, 1024);
  bg.addColorStop(0, '#090d14');
  bg.addColorStop(0.5, '#0e141f');
  bg.addColorStop(1, '#070a10');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 2048, 1024);

  // Subtle etched iron grid seams
  ctx.strokeStyle = 'rgba(130, 185, 230, 0.08)';
  ctx.lineWidth = 2;
  for (let x = 0; x <= 2048; x += 256) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 1024); ctx.stroke();
  }
  for (let y = 0; y <= 1024; y += 128) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(2048, y); ctx.stroke();
  }

  // Ornate Double Brass Perimeter Frame
  ctx.strokeStyle = 'rgba(216, 184, 120, 0.72)';
  ctx.lineWidth = 6;
  ctx.strokeRect(26, 24, 1996, 976);
  ctx.strokeStyle = 'rgba(120, 215, 255, 0.35)';
  ctx.lineWidth = 2;
  ctx.strokeRect(40, 38, 1968, 948);

  // Monumental Header Typography
  ctx.textAlign = 'center';
  ctx.fillStyle = '#e7cf98';
  ctx.font = '600 44px Georgia, serif';
  ctx.fillText('M O N U M E N T   O F   L I F E   //   黒 鉄 宮 ・ 生 命 之 碑', 1024, 104);

  ctx.fillStyle = 'rgba(145, 224, 255, 0.85)';
  ctx.font = '500 22px monospace';
  ctx.fillText('AINCRAD CARDINAL SYSTEM REGISTRY   |   OPENING RECORD   |   2022.11.06 13:00   |   TOTAL PLAYERS: 10,000', 1024, 146);

  ctx.strokeStyle = 'rgba(216, 184, 120, 0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(140, 170); ctx.lineTo(1908, 170); ctx.stroke();

  const fullList = registry;

  ctx.textAlign = 'left';
  const cols = 6;
  const rowsPerCol = 18;
  const colW = 312;
  const startX = 96;
  const startY = 212;
  const rowH = 29;

  for (let i = 0; i < Math.min(fullList.length, cols * rowsPerCol); i++) {
    const col = Math.floor(i / rowsPerCol);
    const row = i % rowsPerCol;
    const x = startX + col * colW;
    const y = startY + row * rowH;
    ctx.font = '500 21px monospace';
    ctx.fillStyle = 'rgba(218, 240, 255, 0.92)';
    ctx.fillText(fullList[i], x, y);
  }

  // Bottom Golden Honor Plaque: LIVE REAL GITHUB BUILDERS OF THIS REPOSITORY (auto-scales for 23..100+ builders!)
  ctx.strokeStyle = 'rgba(216, 184, 120, 0.58)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(120, 744); ctx.lineTo(1928, 744); ctx.stroke();

  const list = Array.isArray(builders) && builders.length
    ? builders.map(b => `@${b.handle}`)
    : [
        '@waterdolphinkiller', '@7766846', '@BearTechnician', '@kttcat', '@tsengpo', '@james941022',
        '@p2586033', '@roblox01011', '@Lun8211', '@SYZBZ', '@hozircon', '@chiaomao666',
        '@michaelthwan', '@dimon-kee', '@dominickwan1025', '@jeffrey14023', '@jeffery0103', '@sanxian-4348',
        '@tommykm', '@BlackShadowLimit', '@bruceko', '@HentaiP', '@tony54812026'
      ];

  ctx.textAlign = 'center';
  ctx.fillStyle = '#f3d89b';
  ctx.font = '600 24px Georgia, serif';
  ctx.fillText(`ARCHITECTS OF AINCRAD  //  LIVE OPEN-SOURCE BUILDERS (${list.length})`, 1024, 782);

  const perRow = list.length <= 18 ? 6 : (list.length <= 28 ? 6 : (list.length <= 42 ? 7 : 8));
  const maxRows = 5;
  const rows = [];
  for (let i = 0; i < list.length && rows.length < maxRows; i += perRow) {
    rows.push(list.slice(i, i + perRow).join('   ·   '));
  }
  const fontSize = rows.length <= 3 ? 21 : (rows.length === 4 ? 19 : 17);
  const lineGap = rows.length <= 3 ? 42 : (rows.length === 4 ? 38 : 33);
  ctx.font = `600 ${fontSize}px monospace`;
  ctx.fillStyle = '#ffe9b2';
  rows.forEach((line, idx) => {
    ctx.fillText(line, 1024, 828 + idx * lineGap, 1860);
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/* =========================================================
 * 2. TRUE CANON WALK-IN BLACK IRON PALACE (黒鉄宮)
 *    - Exterior: Security Moat + Stone Drawbridge + Glossy Black-Iron Citadel + Byzantine Hagia-Sophia Dome
 *    - Interior: Walk-In Domed Public Hall + Reflective Forged-Steel Floor + 12 Glossy Iron Columns
 *    - Centerpiece: Colossal 21m Curved 3-Panel Monument of Life Wall INSIDE the Hall!
 * ========================================================= */
export function buildBlackIronPalace(mats) {
  const g = new THREE.Group();
  const { blackIronMat, limestoneMat, slateRoofMat, brassMat, wroughtIronMat } = mats;

  // Glossy Forged Black-Iron Interior Steel Material (Canon: "dark glossy black iron pillars & heavy steel flooring")
  const glossyIronMat = new THREE.MeshStandardMaterial({
    map: blackIronMat.map,
    normalMap: blackIronMat.normalMap,
    normalScale: new THREE.Vector2(1.1, 1.1),
    color: 0x262d3a,
    roughness: 0.24,
    metalness: 0.88
  });
  const steelFloorMat = new THREE.MeshStandardMaterial({
    map: blackIronMat.map,
    normalMap: blackIronMat.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    color: 0x222936,
    roughness: 0.22,
    metalness: 0.86
  });

  // --- A. SECURITY MOAT & GRAND STONE DRAWBRIDGE (local z = +18 .. +27) ---
  const moatWaterMat = new THREE.MeshStandardMaterial({
    color: 0x0f2536,
    roughness: 0.12,
    metalness: 0.72
  });
  const moatWater = new THREE.Mesh(new THREE.PlaneGeometry(58, 9.4), moatWaterMat);
  moatWater.rotation.x = -Math.PI / 2;
  moatWater.position.set(0, 0.04, 22.8);
  g.add(moatWater);

  [-17, 17].forEach(mx => {
    const bankS = new THREE.Mesh(new THREE.BoxGeometry(24, 0.8, 0.9), limestoneMat);
    bankS.position.set(mx, 0.35, 27.4);
    const bankN = new THREE.Mesh(new THREE.BoxGeometry(24, 1.2, 1.2), blackIronMat);
    bankN.position.set(mx, 0.55, 18.2);
    g.add(bankS, bankN);
  });

  // Carved Stone Drawbridge spanning across Moat (Walkable! Width 10m!)
  const bridgeDeck = new THREE.Mesh(new THREE.BoxGeometry(10.4, 0.52, 10.6), limestoneMat);
  bridgeDeck.position.set(0, 0.14, 22.8);
  bridgeDeck.receiveShadow = true;
  g.add(bridgeDeck);
  [-5.2, 5.2].forEach(bx => {
    const parapet = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.05, 10.6), limestoneMat);
    parapet.position.set(bx, 0.80, 22.8);
    parapet.castShadow = true;
    g.add(parapet);
    const coping = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.16, 10.7), wroughtIronMat);
    coping.position.set(bx, 1.38, 22.8);
    g.add(coping);
    // Authentic Wrought-Iron Bowl Braziers with Animated Volumetric GLSL Fire (NO paper cones!)
    [27.2, 18.6].forEach(bz => {
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.82, 1.35, 0.82), limestoneMat);
      plinth.position.set(bx, 0.92, bz);
      g.add(plinth);
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.28, 0.72, 10), wroughtIronMat);
      stand.position.set(bx, 1.92, bz);
      g.add(stand);
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.22, 0.34, 12), wroughtIronMat);
      bowl.position.set(bx, 2.38, bz);
      g.add(bowl);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.045, 8, 16), brassMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.set(bx, 2.54, bz);
      g.add(rim);
      const ember = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
        new THREE.MeshBasicMaterial({ color: 0xff6a1a })
      );
      ember.position.set(bx, 2.46, bz);
      g.add(ember);
      if (mats.fireMat) {
        [0, Math.PI / 3, (2 * Math.PI) / 3].forEach(rot => {
          const flame = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 1.28, 2, 6), mats.fireMat);
          flame.position.set(bx, 3.06, bz);
          flame.rotation.y = rot;
          g.add(flame);
        });
      }
    });
  });

  // --- B. MASSIVE RECTANGULAR BLACK-IRON FORTRESS HALL (HOLLOW WALK-IN INTERIOR!) ---
  const hallFloor = new THREE.Mesh(new THREE.BoxGeometry(38, 0.6, 39), steelFloorMat);
  hallFloor.position.set(0, 0.08, -1.0);
  hallFloor.receiveShadow = true;
  g.add(hallFloor);

  [-18.8, 18.8].forEach(wx => {
    const wallLow = new THREE.Mesh(new THREE.BoxGeometry(2.0, 23, 39), blackIronMat);
    wallLow.position.set(wx, 11.5, -1.0);
    wallLow.castShadow = true;
    wallLow.receiveShadow = true;
    g.add(wallLow);

    for (let i = 0; i < 5; i++) {
      const wz = -14 + i * 7.0;
      const win = new THREE.Mesh(
        new THREE.PlaneGeometry(2.6, 7.2),
        new THREE.MeshBasicMaterial({ color: 0xbfe2ff, side: THREE.DoubleSide })
      );
      win.position.set(wx > 0 ? wx - 1.05 : wx + 1.05, 16.5, wz);
      win.rotation.y = wx > 0 ? -Math.PI / 2 : Math.PI / 2;
      g.add(win);
    }
  });

  const northWall = new THREE.Mesh(new THREE.BoxGeometry(39.6, 24, 2.2), blackIronMat);
  northWall.position.set(0, 12, -20.5);
  northWall.receiveShadow = true;
  g.add(northWall);

  g.add(buildPalaceFront(mats));

  [-5.1, 5.1].forEach((gx, idx) => {
    const openDoor = new THREE.Mesh(new THREE.BoxGeometry(0.45, 11.4, 4.8), glossyIronMat);
    openDoor.position.set(gx, 5.8, 15.6);
    openDoor.rotation.y = idx === 0 ? 0.18 : -0.18;
    openDoor.castShadow = true;
    g.add(openDoor);
  });

  // --- C. BYZANTINE HAGIA-SOPHIA INSPIRED MASSIVE RIBBED BLACK-IRON DOME + 4 FORTRESS TOWERS ---
  const roofDeck = new THREE.Mesh(new THREE.BoxGeometry(40, 1.4, 41), blackIronMat);
  roofDeck.position.set(0, 23.4, -1.0);
  g.add(roofDeck);

  const domeDrumMat = blackIronMat.clone();
  domeDrumMat.side = THREE.DoubleSide;
  const domeDrum = new THREE.Mesh(new THREE.CylinderGeometry(14.5, 15.2, 5.5, 32, 1, true), domeDrumMat);
  domeDrum.position.set(0, 25.8, -1.0);
  g.add(domeDrum);

  const domeCap = new THREE.Mesh(
    new THREE.SphereGeometry(14.8, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.5),
    new THREE.MeshStandardMaterial({ color: 0x3d5367, roughness: 0.48, metalness: 0.67, side: THREE.DoubleSide })
  );
  domeCap.position.set(0, 28.2, -1.0);
  domeCap.castShadow = true;
  g.add(domeCap);

  // 12 Raised Meridional Forged-Brass Ribs arching over the Hagia-Sophia Dome + Cupola Lantern!
  for (let r = 0; r < 12; r++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(14.92, 0.16, 6, 28, Math.PI), brassMat);
    rib.position.set(0, 28.2, -1.0);
    rib.rotation.y = (r / 12) * Math.PI;
    g.add(rib);
  }
  const cupolaBase = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.1, 3.2, 12), glossyIronMat);
  cupolaBase.position.set(0, 43.4, -1.0);
  g.add(cupolaBase);
  const cupolaRoof = new THREE.Mesh(new THREE.ConeGeometry(3.0, 4.2, 12), brassMat);
  cupolaRoof.position.set(0, 47.0, -1.0);
  g.add(cupolaRoof);
  const domeSpire = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.28, 7.8, 8), brassMat);
  domeSpire.position.set(0, 52.0, -1.0);
  g.add(domeSpire);

  [[-19.2, -20.2], [19.2, -20.2]].forEach(([tx, tz]) => {
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(6.2, 31, 6.2), blackIronMat);
    shaft.position.set(tx, 15.5, tz);
    shaft.castShadow = true;
    g.add(shaft);
    const crown = new THREE.Mesh(new THREE.BoxGeometry(7.0, 1.2, 7.0), wroughtIronMat);
    crown.position.set(tx, 31.2, tz);
    g.add(crown);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(4.8, 13.5, 4), slateRoofMat);
    spire.position.set(tx, 38.4, tz);
    spire.rotation.y = Math.PI / 4;
    spire.castShadow = true;
    g.add(spire);
  });

  // --- D. INTERIOR HAGIA-SOPHIA DOUBLE COLONNADE (10 GLOSSY BLACK-IRON PILLARS) ---
  // 柱子擋住主角時要單獨變透，所以另用一份材質。
  const [columnMat, plinthMat, ringMat] = [glossyIronMat, wroughtIronMat, brassMat].map(material => Object.assign(material.clone(), { name: 'hall column' }));
  for (const cx of [-11.5, 11.5]) {
    for (let i = 0; i < 5; i++) {
      const cz = -14.0 + i * 7.2;
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.1, 2.2), plinthMat);
      plinth.position.set(cx, 0.8, cz);
      g.add(plinth);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.88, 21.5, 16), columnMat);
      col.position.set(cx, 11.8, cz);
      col.castShadow = true;
      g.add(col);
      [1.8, 11.0, 21.2].forEach(ry => {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.08, 8, 20), ringMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(cx, ry, cz);
        g.add(ring);
      });
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.2, 36), glossyIronMat);
    beam.position.set(cx, 22.0, -1.0);
    g.add(beam);
  }

  // Cool Hushed Interior Sanctuary Lights (Authentic Cooler Interior Tone)
  const hallLight1 = new THREE.PointLight(0xaad6ff, 44, 46, 1.35);
  hallLight1.position.set(0, 14.5, -10.0);
  g.add(hallLight1);
  const hallLight2 = new THREE.PointLight(0x88c4ff, 34, 38, 1.4);
  hallLight2.position.set(0, 12.0, 6.0);
  g.add(hallLight2);

  // Soft Fresnel-Faded Volumetric Sanctuary Sunbeams (dissolves seamlessly on edges & floor — ZERO hard rectangle clip!)
  const shaftMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        vUv = uv;
        vN = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        float fres = pow(abs(dot(normalize(vN), normalize(vV))), 2.6);
        float vert = smoothstep(0.0, 0.34, vUv.y) * smoothstep(1.0, 0.20, vUv.y);
        gl_FragColor = vec4(0.72, 0.88, 1.0, fres * vert * 0.085);
      }
    `
  });
  [-8.0, 1.5].forEach(sz => {
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 4.6, 20, 24, 1, true), shaftMat);
    beam.position.set(0, 12.2, sz);
    beam.rotation.z = 0.24;
    g.add(beam);
  });

  // --- E. COLOSSAL 21m CURVED 3-PANEL MONUMENT OF LIFE WALL (INSIDE THE GRAND HALL!) ---
  for (let s = 0; s < 3; s++) {
    const st = new THREE.Mesh(new THREE.BoxGeometry(24 - s * 1.4, 0.35, 7.5 - s * 1.2), glossyIronMat);
    st.position.set(0, 0.45 + s * 0.35, -15.6 - s * 0.4);
    st.receiveShadow = true;
    g.add(st);
  }

  const monumentTex = buildMonumentOfLifeTexture([]);
  const monumentWallMat = new THREE.MeshStandardMaterial({
    map: monumentTex,
    emissiveMap: monumentTex,
    emissive: new THREE.Color(0xc8ecff),
    emissiveIntensity: 0.82,
    roughness: 0.22,
    metalness: 0.72
  });

  const centerSlab = new THREE.Mesh(new THREE.BoxGeometry(11.8, 9.8, 0.65), monumentWallMat);
  centerSlab.position.set(0, 6.4, -18.2);
  g.add(centerSlab);
  const centerFrame = new THREE.Mesh(new THREE.BoxGeometry(12.2, 10.2, 0.45), brassMat);
  centerFrame.position.set(0, 6.4, -18.35);
  g.add(centerFrame);

  [-1, 1].forEach(side => {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(5.6, 8.8, 0.55), monumentWallMat);
    wing.position.set(side * 8.4, 5.9, -16.8);
    wing.rotation.y = -side * 0.42;
    g.add(wing);
    const wingFrame = new THREE.Mesh(new THREE.BoxGeometry(5.9, 9.1, 0.4), brassMat);
    wingFrame.position.set(side * 8.45, 5.9, -16.92);
    wingFrame.rotation.y = -side * 0.42;
    g.add(wingFrame);
  });

  const floorLight = new THREE.PointLight(0x6ad4ff, 28, 24, 1.5);
  floorLight.position.set(0, 4.5, -13.5);
  g.add(floorLight);

  return {
    group: g,
    monumentWallMat,
    updateBuilders(builders) {
      const freshTex = buildMonumentOfLifeTexture(builders);
      if (monumentWallMat.map) monumentWallMat.map.dispose();
      monumentWallMat.map = freshTex;
      monumentWallMat.emissiveMap = freshTex;
      monumentWallMat.needsUpdate = true;
    }
  };
}

/* =========================================================
 * 4. ORGANIC FORKED-BRANCH ALPHA-CARD OAK TREE (2026 REALISM!)
 * ========================================================= */
export function buildOrganicOakTree(mats, seed = 1) {
  const g = new THREE.Group();
  const { barkMat, leafCardMat } = mats;
  let s = seed * 9301 + 49297;
  const rand = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };

  // Tapered Gnarled Main Trunk with Flared Roots
  const trunkH = 3.6 + rand() * 1.1;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.31, trunkH, 10), barkMat);
  trunk.position.y = trunkH / 2;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  g.add(trunk);

  // 4 Primary Spreading Boughs + Secondary Limbs
  const boughEnds = [];
  const boughCount = 4 + Math.floor(rand() * 2);
  for (let i = 0; i < boughCount; i++) {
    const a = (i / boughCount) * Math.PI * 2 + (rand() - 0.5) * 0.5;
    const len = 1.8 + rand() * 1.1;
    const tilt = 0.58 + rand() * 0.32;
    const bough = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.19, len, 7), barkMat);
    const startY = trunkH * (0.72 + rand() * 0.22);
    bough.position.set(
      Math.cos(a) * Math.sin(tilt) * len * 0.45,
      startY + Math.cos(tilt) * len * 0.45,
      Math.sin(a) * Math.sin(tilt) * len * 0.45
    );
    bough.rotation.order = 'YXZ';
    bough.rotation.y = -a + Math.PI / 2;
    bough.rotation.x = tilt;
    bough.castShadow = true;
    g.add(bough);

    boughEnds.push(new THREE.Vector3(
      Math.cos(a) * Math.sin(tilt) * len * 0.92,
      startY + Math.cos(tilt) * len * 0.92,
      Math.sin(a) * Math.sin(tilt) * len * 0.92
    ));
  }
  boughEnds.push(new THREE.Vector3(0, trunkH + 1.0, 0));

  // One draw per canopy, including the shadow pass.
  const cardGeo = new THREE.PlaneGeometry(2.15, 2.15);
  const clusterCount = 88;
  const foliage = new THREE.InstancedMesh(cardGeo, leafCardMat, clusterCount);
  foliage.castShadow = foliage.receiveShadow = true;
  const card = new THREE.Object3D();
  for (let i = 0; i < clusterCount; i++) {
    const anchor = boughEnds[i % boughEnds.length];
    const spread = 1.65;
    card.position.set(
      anchor.x + (rand() - 0.5) * spread * 2.0,
      anchor.y + (rand() - 0.32) * spread * 1.35,
      anchor.z + (rand() - 0.5) * spread * 2.0
    );
    const sc = 0.72 + rand() * 0.65;
    card.scale.setScalar(sc);
    card.rotation.set(
      (rand() - 0.5) * 1.4,
      rand() * Math.PI * 2,
      (rand() - 0.5) * 1.4
    );
    card.updateMatrix();
    foliage.setMatrixAt(i, card.matrix);
  }
  g.add(foliage);

  return g;
}

/* =========================================================
 * 5. ORNATE PLAZA WROUGHT-IRON STREETLAMP & BENCH
 * ========================================================= */
export function buildStreetLamp(mats) {
  const g = new THREE.Group();
  const { wroughtIronMat, brassMat } = mats;
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.13, 4.4, 8), wroughtIronMat);
  post.position.y = 2.2;
  post.castShadow = true;
  g.add(post);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.08, 0.08), wroughtIronMat);
  arm.position.set(0.4, 4.25, 0);
  g.add(arm);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.28, 6), brassMat);
  cap.position.set(0.82, 4.08, 0);
  g.add(cap);
  const glass = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.13, 0.42, 6),
    new THREE.MeshBasicMaterial({ color: 0xffe6a6 })
  );
  glass.position.set(0.82, 3.74, 0);
  g.add(glass);
  return g;
}

/* =========================================================
 * 6. MONUMENTAL EUROPEAN MEDIEVAL SOUTH GATEHOUSE & WALLS
 *    (True Vaulted Stone Arch, Iron Portcullis, Cylindrical Bastions & Tudor Watchtower!)
 * ========================================================= */
export function buildSouthGatehouse(mats) {
  const gate = new THREE.Group();
  const { limestoneMat, marbleDaisMat, tudorMat, terracottaMat, oakWoodMat, wroughtIronMat, brassMat, windowGlassMat } = mats;

  // 1. Central Vaulted Stone Gate Archway (True Curved Semicircular Arch — NOT a flat box bridge!)
  const archW = 13.0;
  const archH = 13.2;
  const openHalfW = 4.6;
  const archSpringY = 5.4;
  const shape = new THREE.Shape();
  shape.moveTo(-archW / 2, 0);
  shape.lineTo(-openHalfW, 0);
  shape.lineTo(-openHalfW, archSpringY);
  shape.absarc(0, archSpringY, openHalfW, Math.PI, 0, true);
  shape.lineTo(openHalfW, 0);
  shape.lineTo(archW / 2, 0);
  shape.lineTo(archW / 2, archH);
  shape.lineTo(-archW / 2, archH);
  shape.closePath();

  const archGeo = new THREE.ExtrudeGeometry(shape, { depth: 5.8, bevelEnabled: false });
  archGeo.translate(0, 0, -2.9);
  const aUv = archGeo.attributes.uv;
  for (let i = 0; i < aUv.count; i++) aUv.setXY(i, aUv.getX(i) * 0.16, aUv.getY(i) * 0.16);
  aUv.needsUpdate = true;
  const archWall = new THREE.Mesh(archGeo, limestoneMat);
  archWall.castShadow = true;
  archWall.receiveShadow = true;
  gate.add(archWall);

  // Clean Carved Travertine Stone Arch Moulding & Keystone on North & South faces (no stretched bricks!)
  const trimStone = marbleDaisMat || limestoneMat;
  [-2.92, 2.92].forEach(az => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(openHalfW + 0.14, 0.28, 12, 36, Math.PI), trimStone);
    ring.position.set(0, archSpringY, az);
    gate.add(ring);
    const keyStone = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.25, 0.56), trimStone);
    keyStone.position.set(0, archSpringY + openHalfW + 0.18, az);
    gate.add(keyStone);
  });

  // Raised Wrought-Iron Portcullis Grille — mathematically clamped to exact semicircular arch curve (ZERO floating spears!)
  const portBottomY = archSpringY + 1.55;
  for (let px = -3.6; px <= 3.61; px += 0.9) {
    const archTopY = archSpringY + Math.sqrt(Math.max(0.1, openHalfW * openHalfW - px * px)) + 0.18;
    const barH = Math.max(0.4, archTopY - portBottomY);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, barH, 8), wroughtIronMat);
    bar.position.set(px, portBottomY + barH * 0.5, 0);
    gate.add(bar);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.10, 0.34, 4), wroughtIronMat);
    tip.rotation.x = Math.PI;
    tip.position.set(px, portBottomY - 0.16, 0);
    gate.add(tip);
  }
  [portBottomY + 0.45, portBottomY + 1.55].forEach(by => {
    const dy = by - archSpringY;
    const chordW = Math.sqrt(Math.max(0.2, openHalfW * openHalfW - dy * dy)) * 2.0 + 0.15;
    const cross = new THREE.Mesh(new THREE.BoxGeometry(chordW, 0.11, 0.14), wroughtIronMat);
    cross.position.set(0, by, 0);
    gate.add(cross);
  });

  // Overhanging Half-Timbered Tudor Gatehouse Watch Gallery above the Archway!
  const gallery = new THREE.Mesh(new THREE.BoxGeometry(11.6, 3.6, 6.6), tudorMat);
  gallery.position.set(0, archH + 1.8, 0);
  gallery.castShadow = true;
  gate.add(gallery);
  [-3.35, 3.35].forEach(gz => {
    [-4.5, -1.5, 1.5, 4.5].forEach(gx => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.7, 0.18), oakWoodMat);
      post.position.set(gx, archH + 1.8, gz);
      gate.add(post);
    });
    [-3.0, 0, 3.0].forEach(wx => {
      const winF = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.5, 0.22), oakWoodMat);
      winF.position.set(wx, archH + 1.85, gz + (gz > 0 ? 0.04 : -0.04));
      gate.add(winF);
      const winG = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.2), windowGlassMat);
      winG.position.set(wx, archH + 1.85, gz + (gz > 0 ? 0.16 : -0.16));
      if (gz < 0) winG.rotation.y = Math.PI;
      gate.add(winG);
    });
  });
  // Pitched Terracotta Roof capping the Watch Gallery
  const galRoof = new THREE.Mesh(new THREE.ConeGeometry(8.2, 4.4, 4), terracottaMat);
  galRoof.position.set(0, archH + 5.7, 0);
  galRoof.rotation.y = Math.PI / 4;
  galRoof.scale.set(1.22, 1.0, 0.82);
  galRoof.castShadow = true;
  gate.add(galRoof);

  // 2. Twin Cylindrical Stone Bastion Towers with Corbelled Machicolations & Tall Steep Spires!
  [-8.6, 8.6].forEach(gx => {
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(4.1, 4.6, 4.2, 16), limestoneMat);
    plinth.position.set(gx, 2.1, 0);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    gate.add(plinth);

    const tower = new THREE.Mesh(new THREE.CylinderGeometry(3.85, 4.05, 12.6, 16), limestoneMat);
    tower.position.set(gx, 10.2, 0);
    tower.castShadow = true;
    tower.receiveShadow = true;
    gate.add(tower);

    // Corbelled Stone Parapet Ring + Battlement Crown
    const mach = new THREE.Mesh(new THREE.CylinderGeometry(4.35, 3.9, 1.6, 16), limestoneMat);
    mach.position.set(gx, 16.8, 0);
    gate.add(mach);
    const band = new THREE.Mesh(new THREE.TorusGeometry(4.25, 0.16, 8, 24), brassMat);
    band.rotation.x = Math.PI / 2;
    band.position.set(gx, 17.5, 0);
    gate.add(band);

    // Tall Steep Conical Medieval Terracotta Spire + Brass Finial
    const spire = new THREE.Mesh(new THREE.ConeGeometry(4.65, 10.2, 16), terracottaMat);
    spire.position.set(gx, 22.6, 0);
    spire.castShadow = true;
    gate.add(spire);
    const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.16, 2.6, 8), brassMat);
    finial.position.set(gx, 28.6, 0);
    gate.add(finial);

    // Arrow-Slit Gothic Windows on Plaza Face (-Z)
    [6.5, 12.0].forEach(wy => {
      const slit = new THREE.Mesh(new THREE.BoxGeometry(0.65, 2.1, 0.4), wroughtIronMat);
      slit.position.set(gx, wy, -3.85);
      gate.add(slit);
    });
  });

  // 3. Fortified Curtain Walls with Real Battlement Crenellations & Wall-Walk Cornices
  [-26, 26].forEach(wx => {
    const wallSeg = new THREE.Mesh(new THREE.BoxGeometry(28, 9.2, 3.6), limestoneMat);
    wallSeg.position.set(wx, 4.6, 0);
    wallSeg.castShadow = true;
    wallSeg.receiveShadow = true;
    gate.add(wallSeg);

    const wallCornice = new THREE.Mesh(new THREE.BoxGeometry(28.2, 0.55, 4.2), limestoneMat);
    wallCornice.position.set(wx, 9.3, 0);
    gate.add(wallCornice);

    for (let mx = -12.5; mx <= 12.5; mx += 2.5) {
      const merlon = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.35, 0.9), limestoneMat);
      merlon.position.set(wx + mx, 10.2, -1.55);
      merlon.castShadow = true;
      gate.add(merlon);
    }
  });

  return gate;
}

/* =========================================================
 * 7. GOTHIC STONE LABYRINTH CITADEL (FLOOR 001 DUNGEON)
 * ========================================================= */
export function buildLabyrinthCitadel(mats) {
  const tower = new THREE.Group();
  const { labyrinthStoneMat, wroughtIronMat, brassMat } = mats;

  // Massive Octagonal Fortified Keep Base
  const keep = new THREE.Mesh(new THREE.CylinderGeometry(12.2, 15.2, 24, 12), labyrinthStoneMat);
  keep.position.y = 12;
  keep.castShadow = true;
  keep.receiveShadow = true;
  tower.add(keep);

  // 8 Towering Gothic Flying Buttress Piers with Spiked Pinnacles
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const pier = new THREE.Mesh(new THREE.BoxGeometry(2.2, 44, 3.2), labyrinthStoneMat);
    pier.position.set(Math.cos(a) * 12.4, 22, Math.sin(a) * 12.4);
    pier.rotation.y = -a;
    pier.castShadow = true;
    tower.add(pier);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(1.4, 6.2, 4), wroughtIronMat);
    tip.position.set(Math.cos(a) * 12.4, 47.0, Math.sin(a) * 12.4);
    tip.rotation.y = -a + Math.PI / 4;
    tower.add(tip);
  }

  // Upper Citadel Tier + Stepped Battlement Gallery + Gothic Spire
  const upper = new THREE.Mesh(new THREE.CylinderGeometry(8.8, 11.4, 28, 12), labyrinthStoneMat);
  upper.position.y = 37;
  tower.add(upper);

  const spire = new THREE.Mesh(new THREE.ConeGeometry(9.4, 26, 12), wroughtIronMat);
  spire.position.y = 64;
  tower.add(spire);

  // Burnished Bronze & Subtle Glowing Boss Seal Rings
  const brassBand = new THREE.Mesh(new THREE.TorusGeometry(12.2, 0.42, 10, 48), brassMat);
  brassBand.rotation.x = Math.PI / 2;
  brassBand.position.y = 24.2;
  tower.add(brassBand);

  // Fortified Gothic Gatehouse flanking the Bronze Boss Door
  const gatehouse = new THREE.Mesh(new THREE.BoxGeometry(10.5, 11.5, 5.2), labyrinthStoneMat);
  gatehouse.position.set(0, 5.75, -13.2);
  gatehouse.castShadow = true;
  tower.add(gatehouse);

  const doorLeaves = new THREE.Mesh(new THREE.BoxGeometry(5.6, 7.6, 0.8), brassMat);
  doorLeaves.position.set(0, 3.8, -15.7);
  tower.add(doorLeaves);

  // Subtle Crimson Boss Gate Arch Glow (refined gothic arch instead of floating pink circle)
  const archRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.9, 0.14, 10, 32, Math.PI),
    new THREE.MeshBasicMaterial({ color: 0xff5a6e })
  );
  archRing.position.set(0, 4.6, -16.15);
  tower.add(archRing);

  return tower;
}

/* =========================================================
 * 7. PLAZA LIVING PROPS (STONE PLANTERS, BENCHES, BOULDERS, PETALS)
 * ========================================================= */
export function buildStonePlanterAndBench(mats) {
  const g = new THREE.Group();
  const { limestoneMat, oakWoodMat, leafCardMat } = mats;
  // Carved Stone Bench
  const seat = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.14, 0.65), oakWoodMat);
  seat.position.set(0, 0.52, 0);
  seat.castShadow = true;
  g.add(seat);
  [-0.95, 0.95].forEach(lx => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.48, 0.56), limestoneMat);
    leg.position.set(lx, 0.24, 0);
    leg.castShadow = true;
    g.add(leg);
  });
  // Flanking Stone Flower Planter Box with Alpha-Card Shrubs & Blossoms
  const box = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.68, 1.15), limestoneMat);
  box.position.set(1.95, 0.34, 0);
  box.castShadow = true;
  box.receiveShadow = true;
  g.add(box);
  const shrubGeo = new THREE.PlaneGeometry(1.05, 1.05);
  for (let i = 0; i < 6; i++) {
    const card = new THREE.Mesh(shrubGeo, leafCardMat);
    card.position.set(1.95 + (Math.random() - 0.5) * 0.35, 0.92, (Math.random() - 0.5) * 0.35);
    card.rotation.set((Math.random() - 0.5) * 0.5, (i / 6) * Math.PI, (Math.random() - 0.5) * 0.5);
    g.add(card);
  }
  return g;
}

export function buildMossyBoulder(mats, seed = 1) {
  let s = seed * 7919 + 104729;
  const rand = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  const geo = new THREE.DodecahedronGeometry(1.2 + rand() * 0.9, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
    const jitter = 0.82 + rand() * 0.36;
    pos.setXYZ(i, vx * jitter * 1.25, vy * jitter * 0.72, vz * jitter);
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mats.boulderMat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function makePetalFlowerTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 64, 64);
  // 5 crisp white petals (tinted by vertexColors!)
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    ctx.save();
    ctx.translate(32 + Math.cos(a) * 12, 32 + Math.sin(a) * 12);
    ctx.rotate(a);
    ctx.beginPath();
    ctx.ellipse(0, 0, 12, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = '#f8d24c';
  ctx.beginPath(); ctx.arc(32, 32, 7.5, 0, Math.PI * 2); ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* =========================================================
 * 9. SAO LAUNCH-DAY FESTIVAL PENNANT BUNTING & WARM LANTERN GARLANDS
 *    (Draped along East & West Tudor streetscapes — framing the sky cleanly!)
 * ========================================================= */
export function buildPlazaBuntingGarlands(mats) {
  const g = new THREE.Group();
  const cableMat = mats.wroughtIronMat;
  const bulbGeo = new THREE.SphereGeometry(0.14, 8, 6);
  const flagGeo = new THREE.ConeGeometry(0.22, 0.56, 3);
  flagGeo.rotateX(Math.PI);

  const flagPalette = [0xc9313d, 0xf2e4c4, 0xd8a33a, 0x2d6aa6].map(
    (hex) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.72, side: THREE.DoubleSide })
  );

  // Overhead catenary spans along the East & West Tudor facades (never crossing center Black Iron Palace sightline!)
  const spans = [-16.5,16.5].flatMap(x => [
    { a: [x, 7.6, -14], b: [x, 7.6, -4], sag: 1.1 },
    { a: [x, 7.6, -4], b: [x, 7.6, 9.5], sag: 1.2 },
    { a: [x, 7.6, 9.5], b: [x, 7.6, 17], sag: .8 }
  ]);

  const pA = new THREE.Vector3();
  const pB = new THREE.Vector3();
  const pt = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);

  spans.forEach((sp, sIdx) => {
    pA.set(...sp.a);
    pB.set(...sp.b);
    const steps = 12;
    let prev = null;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      pt.lerpVectors(pA, pB, t);
      pt.y -= Math.sin(t * Math.PI) * sp.sag;

      if (prev) {
        const segLen = prev.distanceTo(pt);
        const mid = prev.clone().lerp(pt, 0.5);
        const dir = pt.clone().sub(prev).normalize();
        const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, segLen, 5), cableMat);
        seg.position.copy(mid);
        seg.quaternion.setFromUnitVectors(up, dir);
        g.add(seg);
      }
      if (i > 0 && i < steps) {
        if (i % 2 === 0) {
          const bulb = new THREE.Mesh(bulbGeo, mats.warmLanternMat);
          bulb.position.set(pt.x, pt.y - 0.14, pt.z);
          g.add(bulb);
        } else {
          const flag = new THREE.Mesh(flagGeo, flagPalette[(i + sIdx) % flagPalette.length]);
          flag.position.set(pt.x, pt.y - 0.28, pt.z);
          g.add(flag);
        }
      }
      prev = pt.clone();
    }
  });

  return g;
}
