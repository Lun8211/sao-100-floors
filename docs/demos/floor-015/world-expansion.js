/**
 * SAO 100 Floors — Floor 015 Circular Disc 8.6 km Vista, Blender PBR Architecture,
 * Exhaustive Shared-Library Integration & Creature-Library Wildlife Module
 *
 * Strictly zero binary duplication: references ../../shared/*, ../floor-001/*,
 * ../../creature-library/*, and ./models/* via relative ES-module paths.
 * All instanced props are batched (1 Draw Call per archetype) with zero per-frame allocations.
 */

import * as THREE from 'three';
import { ageForeign, weatherLandmark } from './world-ground.js';
import { perimeterGeometry } from './disc/perimeter.js';
import { coreSwap } from './disc/core-swap.js';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import {
  getFloor15Height,
  getFloor15WalkableHeight,
  extractExternalInstancedModel,
  loadExternalModel,
  injectWorldWeathering,
  BLOOM_LAYER
} from './world-assets.js';

const SHARED_LANDMARKS = '../../shared/models/landmarks/';
const SHARED_PROPS = '../../shared/models/props/';
const SHARED_WEAPONS = '../../shared/models/weapons/';
const F001_ENV = '../floor-001/models/env/';
const LOCAL_MODELS = './models/';

function seededRng(seed = 15086) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeInstancedGroup(asset, items, {
  castShadow = false,
  receiveShadow = true,
  palette = null,
  frustumCulled = true,
  parent = null,
  groundFn = getFloor15WalkableHeight,
  name = ''
} = {}) {
  if (!asset || !items || !items.length) return null;
  const im = new THREE.InstancedMesh(asset.geometry, asset.material, items.length);
  if (name) im.name = name;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  const c = new THREE.Color();

  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const y = it.y !== undefined ? it.y : groundFn(it.x, it.z);
    p.set(it.x, y + (it.dy || 0), it.z);
    e.set(it.rx || 0, it.ry || 0, it.rz || 0);
    q.setFromEuler(e);
    const sc = it.s ?? 1;
    s.set(it.sx ?? sc, it.sy ?? sc, it.sz ?? sc);
    m.compose(p, q, s);
    im.setMatrixAt(i, m);
    if (palette && palette.length) {
      c.setHex(it.tint ?? palette[i % palette.length]);
      im.setColorAt(i, c);
    }
  }
  im.instanceMatrix.needsUpdate = true;
  if (im.instanceColor) im.instanceColor.needsUpdate = true;
  im.castShadow = castShadow;
  im.receiveShadow = receiveShadow;
  im.frustumCulled = frustumCulled;
  im.computeBoundingSphere();
  if (parent) parent.add(im);
  return im;
}

/* ============================================================================
 * PART 1: TRUE CIRCULAR AINCRAD DISC (R=340m) + Ø 8.6 km (R=4,300m) MACRO VISTA
 * ============================================================================ */
export function buildCircularDiscVista(scene, mats, skyUniforms) {
  const vistaRoot = new THREE.Group();
  vistaRoot.name = 'aincrad_8_6km_circular_vista';
  scene.add(vistaRoot);

  // 1a. Sheer Aincrad Underside Basalt & Steel Hull Skirt (drops from R=340m -> R=275m, y=+26m -> -125m)
  const skirtGeo = new THREE.CylinderGeometry(340, 278, 148, 96, 5, true);
  const skPos = skirtGeo.attributes.position;
  for (let i = 0; i < skPos.count; i++) {
    const x = skPos.getX(i);
    const y = skPos.getY(i); // -74 .. +74
    const z = skPos.getZ(i);
    const ang = Math.atan2(z, x);
    const t = (74 - y) / 148; // 0 top .. 1 bottom
    const crag = (Math.sin(ang * 13 + t * 4.2) * 5.5 + Math.cos(ang * 23 - t * 6.0) * 3.2) * t;
    const r = Math.hypot(x, z) + crag;
    const inFjord = Math.abs(x - Math.sin(z * 0.017) * 5.0) < 42;
    const topY = inFjord ? 0.2 : Math.min(30.0, getFloor15Height(x * 0.96, z * 0.96));
    const worldY = (1 - t) * topY + t * (-125.0);
    skPos.setXYZ(i, Math.cos(ang) * r, worldY, Math.sin(ang) * r);
  }
  skirtGeo.computeVertexNormals();
  const skirtMat = new THREE.MeshStandardMaterial({
    color: 0x26313d,
    roughness: 0.92,
    metalness: 0.24,
    side: THREE.DoubleSide
  });
  const skirtMesh = new THREE.Mesh(skirtGeo, skirtMat);
  vistaRoot.add(skirtMesh);

  // 1b. Sleek Low Circular Basalt Coastal Rim Curb at r = 331m (open at North/South fjord & low banks!)
  const rimSegs = 152;
  const rimPosts = [];
  for (let i = 0; i < rimSegs; i++) {
    const ang = (i / rimSegs) * Math.PI * 2;
    const x = Math.cos(ang) * 331;
    const z = Math.sin(ang) * 331;
    const fjordX = Math.sin(z * 0.017) * 5.0;
    if (Math.abs(x - fjordX) < 64) continue;
    const cy = getFloor15Height(x, z);
    const tx = -Math.sin(ang) * 7.0;
    const tz = Math.cos(ang) * 7.0;
    if (cy < 14.0 || getFloor15Height(x + tx, z + tz) < 14.0 || getFloor15Height(x - tx, z - tz) < 14.0) continue;
    rimPosts.push({
      x, z,
      y: cy + 0.38,
      ry: -ang,
      pitch: Math.atan2(getFloor15Height(x - tx, z - tz) - getFloor15Height(x + tx, z + tz), 14.0)
    });
  }
  const rimGeo = new THREE.BoxGeometry(1.4, 1.05, 14.0);
  const rimMat = mats.prop;
  rimGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(rimGeo.attributes.position.count * 3).fill(0.17), 3));
  const rimIm = new THREE.InstancedMesh(rimGeo, rimMat, rimPosts.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const e = new THREE.Euler(0, 0, 0, 'YXZ');
  rimPosts.forEach((rp, i) => {
    q.setFromEuler(e.set(rp.pitch, rp.ry, 0, 'YXZ'));
    m.compose(new THREE.Vector3(rp.x, rp.y, rp.z), q, new THREE.Vector3(1, 1, 1));
    rimIm.setMatrixAt(i, m);
  });
  rimIm.instanceMatrix.needsUpdate = true;
  vistaRoot.add(rimIm);

  // 1c. Macro Outer Ø 8.6 km (R = 329m .. 4,300m) Circular Terrain Ring (seamless daylight Nordic highlands!)
  const outerHeightAt = (x, z, tr = 0.5) => {
    const zBeyond = Math.sign(z) * Math.max(0, Math.abs(z) - 335.0);
    const fjordCenterX = Math.sin(z * 0.017) * 5.0 * Math.max(0, 1.0 - tr * 4.0)
                       + Math.sin(zBeyond * 0.0022) * 140.0 * Math.min(1.0, tr * 2.5);
    const distFromFjord = Math.abs(x - fjordCenterX);
    // Smooth widening from inner fjord half-width (48m at r=329m) -> canonical 650m gorge (325m half-width)
    const fjordHalfW = 48.0 + Math.min(1.0, tr * 2.2) * 265.0;
    const gorgeWall = Math.max(0, Math.min(1, (distFromFjord - fjordHalfW) / (28.0 + tr * 130.0)));
    const gorgeS = gorgeWall * gorgeWall * (3 - 2 * gorgeWall);
    const wave =
      Math.sin(x * 0.0032 + z * 0.0021) * 14.0 +
      Math.cos(x * 0.0018 - z * 0.0038) * 18.0 +
      Math.sin(Math.atan2(z, x) * 7.0) * 10.0 * tr;
    // Outside the fjord, ALWAYS stay cleanly >= 28m so outer water NEVER pokes through distant hills!
    const highland = Math.max(28.0, 38.0 + wave + tr * 34.0);
    const edgeLip = Math.max(0, Math.min(1, (Math.hypot(x, z) - 4040) / 260)) * 28.0;
    return -3.0 + (highland + edgeLip) * gorgeS;
  };

  const rRings = 34;
  const aSegs = 180;
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let ri = 0; ri <= rRings; ri++) {
    const tr = ri / rRings;
    const r = 329 + Math.pow(tr, 1.55) * (4300 - 329);
    for (let ai = 0; ai <= aSegs; ai++) {
      const ta = ai / aSegs;
      const ang = ta * Math.PI * 2;
      const x = Math.cos(ang) * r;
      const z = Math.sin(ang) * r;
      const macroY = outerHeightAt(x, z, tr);
      // Seamless blend at the inner edge r=329m with actual inner disc rim height!
      let y = macroY;
      if (tr < 0.08) {
        const innerY = Math.max(-2.5, getFloor15Height(x, z) - 0.14);
        const bt = tr / 0.08;
        const bs = bt * bt * (3 - 2 * bt);
        y = innerY * (1 - bs) + macroY * bs;
      }
      positions.push(x, y, z);
      uvs.push(tr, ta);
    }
  }
  const stride = aSegs + 1;
  for (let ri = 0; ri < rRings; ri++) {
    for (let ai = 0; ai < aSegs; ai++) {
      const a = ri * stride + ai;
      const b = a + 1;
      const c = (ri + 1) * stride + ai;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const outerGeo = new THREE.BufferGeometry();
  outerGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  outerGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  outerGeo.setIndex(indices);
  outerGeo.computeVertexNormals();

  const outerUniforms = {
    uHorizon: skyUniforms.uHorizon,
    uZenith: skyUniforms.uZenith,
    uDusk: mats.duskUniform,
    uTime: { value: 0 },
    uWaterY: mats.waterLevelUniform,
    uFogColor: { value: new THREE.Color(0xb4c2cc) },
    uFogDensity: { value: 0.0042 }
  };
  const outerMat = new THREE.ShaderMaterial({
    uniforms: outerUniforms,
    fog: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec3 vWp;
      varying vec3 vWn;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWp = wp.xyz;
        vWn = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uHorizon, uZenith, uFogColor;
      uniform float uDusk, uWaterY, uFogDensity;
      varying vec3 vWp, vWn;
      void main() {
        float dist = length(vWp.xz);
        float y = vWp.y;
        float slope = 1.0 - clamp(abs(vWn.y), 0.0, 1.0);
        // Daylight-calibrated Nordic basalt, coastal pine meadow & pale salt-line matching inner disc!
        float n = sin(vWp.x * 0.011) * cos(vWp.z * 0.010) * 0.5 + 0.5;
        float n2 = sin(vWp.x * 0.033 + vWp.z * 0.027) * 0.5 + 0.5;
        vec3 basalt = mix(vec3(0.085, 0.090, 0.092), vec3(0.150, 0.150, 0.142), n);
        vec3 highland = mix(vec3(0.150, 0.158, 0.082), vec3(0.235, 0.215, 0.125), n * 0.7 + n2 * 0.3);
        vec3 saltBand = vec3(0.52, 0.53, 0.50);
        vec3 col = mix(basalt, highland, smoothstep(14.0, 29.0, y) * (1.0 - smoothstep(0.18, 0.52, slope)));
        float saltLine = exp(-pow((y - 18.0) * 0.38, 2.0)) * smoothstep(0.16, 0.48, slope);
        col = mix(col, saltBand, saltLine * 0.45);
        // Bright crisp Nordic sun + sky hemisphere fill (matches inner PBR lighting!)
        vec3 sunDir = normalize(mix(vec3(0.52, 0.45, 0.72), vec3(-0.58, 0.25, 0.72), uDusk));
        float ndl = max(0.0, dot(normalize(vWn), sunDir));
        vec3 sunCol = mix(vec3(0.95, 0.98, 1.0), vec3(1.0, 0.56, 0.32), uDusk);
        vec3 hemiCol = mix(vec3(0.58, 0.68, 0.76), vec3(0.32, 0.25, 0.42), uDusk);
        col *= (hemiCol * 0.78 + sunCol * ndl * 0.62);
        // Smooth aerial perspective blending cleanly into bright sky horizon across 8.6 km!
        vec3 hazeDay = mix(vec3(0.68, 0.76, 0.82), uHorizon * 0.95, 0.35);
        vec3 hazeDusk = vec3(0.34, 0.26, 0.40);
        vec3 haze = mix(hazeDay, hazeDusk, uDusk * 0.82);
        float fogF = smoothstep(320.0, 4450.0, dist) * 0.78;
        col = mix(col, haze, fogF);
        // Sync camera exponential fog so distant inner-disc silhouettes NEVER pop white against dark hills!
        float camD = length(cameraPosition - vWp);
        float expFog = clamp(1.0 - exp(-pow(camD * uFogDensity * 0.88, 2.0)), 0.0, 0.92);
        col = mix(col, uFogColor, expFog);
        // Crisp distant outpost pinpoint light clusters along dusk highlands
        float town = step(0.982, sin(vWp.x * 0.065) * cos(vWp.z * 0.072)) * smoothstep(22.0, 42.0, y);
        col += vec3(1.0, 0.68, 0.30) * town * uDusk * 0.55;
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `
  });
  const outerRingMesh = new THREE.Mesh(outerGeo, outerMat);
  outerRingMesh.renderOrder = -1;
  vistaRoot.add(outerRingMesh);

  // 1d. Macro Outer Fjord Water Ribbon (STRICTLY clipped inside bisecting fjord gorge!)
  const outerWaterGeo = new THREE.RingGeometry(325, 4280, 96, 2);
  outerWaterGeo.rotateX(-Math.PI / 2);
  const outerWaterMat = new THREE.ShaderMaterial({
    uniforms: outerUniforms,
    fog: false,
    transparent: true,
    vertexShader: /* glsl */ `
      varying vec3 vWp;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWp = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uHorizon, uZenith, uFogColor;
      uniform float uDusk, uTime, uFogDensity;
      varying vec3 vWp;
      void main() {
        // Match outerHeightAt fjord centerline so water aligns seamlessly across r=325..4280m!
        float dist = length(vWp.xz);
        float tr = clamp((dist - 329.0) / (4300.0 - 329.0), 0.0, 1.0);
        float zBeyond = sign(vWp.z) * max(0.0, abs(vWp.z) - 335.0);
        float fjordX = sin(vWp.z * 0.017) * 5.0 * max(0.0, 1.0 - tr * 4.0)
                     + sin(zBeyond * 0.0022) * 140.0 * min(1.0, tr * 2.5);
        float maxHalfW = 54.0 + min(1.0, tr * 2.2) * 290.0;
        if (abs(vWp.x - fjordX) > maxHalfW) discard;
        float shim = sin(vWp.x * 0.04 + uTime * 0.9) * cos(vWp.z * 0.03 - uTime * 0.7) * 0.05;
        vec3 deep = mix(vec3(0.012, 0.075, 0.088), vec3(0.03, 0.05, 0.12), uDusk);
        vec3 skyRef = mix(vec3(0.34, 0.45, 0.50), vec3(0.45, 0.30, 0.44), uDusk);
        vec3 col = mix(deep, skyRef, 0.40 + shim);
        float fogF = smoothstep(380.0, 4450.0, dist) * 0.72;
        vec3 haze = mix(vec3(0.68, 0.76, 0.82), vec3(0.34, 0.26, 0.40), uDusk * 0.82);
        col = mix(col, haze, fogF);
        float camD = length(cameraPosition - vWp);
        float expFog = clamp(1.0 - exp(-pow(camD * uFogDensity * 0.88, 2.0)), 0.0, 0.92);
        col = mix(col, uFogColor, expFog);
        gl_FragColor = vec4(col, 0.94);
        #include <colorspace_fragment>
      }
    `
  });
  const outerWaterMesh = new THREE.Mesh(outerWaterGeo, outerWaterMat);
  outerWaterMesh.position.y = 0.25;
  vistaRoot.add(outerWaterMesh);

  // 1e. Colossal Ø 8.6 km (R = 4,300m) Aincrad Perimeter Steel Ring Wall + Swirling Cloud Sea Below!
  // Seen through 4.3 km of sea haze: dense at the foot, fading into the sky so the horizon has no hard band.
  const wallGeo = perimeterGeometry();
  const wallAlpha = new Float32Array(wallGeo.attributes.position.count * 4).fill(1);
  for (let i = 0; i < wallGeo.attributes.position.count; i++) {
    const up = wallGeo.attributes.position.getY(i) / 900 + 0.5;
    wallAlpha[i * 4 + 3] = Math.pow(1 - up, 1.7) * 0.96;
  }
  wallGeo.setAttribute('color', new THREE.BufferAttribute(wallAlpha, 4));
  const wallMat = new THREE.MeshBasicMaterial({
    color: 0xb4c2cc,
    vertexColors: true,
    transparent: true,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false
  });
  const wallMesh = new THREE.Mesh(wallGeo, wallMat);
  wallMesh.position.y = 415;
  wallMesh.renderOrder = -2;
  vistaRoot.add(wallMesh);

  const cloudSeaGeo = new THREE.CircleGeometry(6500, 64);
  cloudSeaGeo.rotateX(-Math.PI / 2);
  const cloudSeaMat = new THREE.ShaderMaterial({
    uniforms: outerUniforms,
    fog: false,
    vertexShader: /* glsl */ `
      varying vec3 vWp;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWp = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uHorizon;
      uniform float uDusk, uTime;
      varying vec3 vWp;
      void main() {
        vec2 p = vWp.xz * 0.0012 + vec2(uTime * 0.004, uTime * 0.0015);
        float swirl = sin(p.x * 3.1 + sin(p.y * 2.2)) * 0.5 + cos(p.y * 4.0 - cos(p.x * 2.7)) * 0.5;
        vec3 base = mix(vec3(0.66, 0.75, 0.85), vec3(0.95, 0.96, 0.98), clamp(swirl * 0.5 + 0.5, 0.0, 1.0));
        base = mix(base, vec3(0.32, 0.24, 0.38), uDusk * 0.72);
        float edgeFade = smoothstep(1800.0, 5800.0, length(vWp.xz));
        base = mix(base, mix(uHorizon, vec3(0.24, 0.20, 0.34), uDusk * 0.75), edgeFade * 0.72);
        gl_FragColor = vec4(base, 1.0);
        #include <colorspace_fragment>
      }
    `
  });
  const cloudSea = new THREE.Mesh(cloudSeaGeo, cloudSeaMat);
  cloudSea.position.y = -138;
  vistaRoot.add(cloudSea);

  // 1f. 84 Distant Outer-Disc Landmark Silhouettes (strictly grounded on highland terrain, atmospheric slate tint!)
  const rng = seededRng(86015);
  const silGeo = new THREE.CylinderGeometry(2.6, 5.4, 28, 6);
  const silMat = new THREE.MeshBasicMaterial({ color: 0x6f8498, transparent: true, opacity: 0.58 });
  const silIm = new THREE.InstancedMesh(silGeo, silMat, 84);
  for (let i = 0; i < 84; i++) {
    const ang = rng() * Math.PI * 2;
    const r = 640 + rng() * 3100;
    let x = Math.cos(ang) * r;
    const z = Math.sin(ang) * r;
    const fjordX = Math.sin(z * 0.0028) * 180.0;
    if (Math.abs(x - fjordX) < 420) {
      x = fjordX + (x < fjordX ? -1 : 1) * (460 + rng() * 900);
    }
    const tr = Math.min(1, Math.max(0, (Math.hypot(x, z) - 335) / (4300 - 335)));
    const groundY = outerHeightAt(x, z, tr);
    const scY = 0.75 + rng() * 1.55;
    m.compose(
      new THREE.Vector3(x, groundY + 12.0 * scY, z),
      q.setFromAxisAngle(up, rng() * Math.PI),
      new THREE.Vector3(0.8 + rng() * 1.2, scY, 0.8 + rng() * 1.2)
    );
    silIm.setMatrixAt(i, m);
  }
  silIm.instanceMatrix.needsUpdate = true;
  silIm.frustumCulled = false;
  vistaRoot.add(silIm);

  return {
    root: vistaRoot,
    wallMesh,
    outerWaterMesh,
    outerUniforms,
    update(elapsed, waterY, fog = null) {
      outerUniforms.uTime.value = elapsed;
      outerWaterMesh.position.y = Math.max(0.18, waterY);
      if (fog) {
        if (fog.color) { outerUniforms.uFogColor.value.copy(fog.color); wallMat.color.copy(fog.color); }
        if (typeof fog.density === 'number') outerUniforms.uFogDensity.value = fog.density;
      }
    }
  };
}

/* ============================================================================
 * PART 2: EXHAUSTIVE SHARED-LIBRARY + 8 BLENDER PBR MODELS + DISTRICT CLUTTER
 * ============================================================================ */
export function buildExpandedWorldDistricts(scene, mats, {
  addCircleCollider,
  addBoxCollider,
  town,
  flora,
  flames,
  onAsyncUpdate
}) {
  const root = new THREE.Group();
  root.name = 'floor015_expanded_districts';
  scene.add(root);

  const detailGroups = []; // distance-culled every frame against min(playerDist, camDist)!
  const registerDetail = (obj, cx, cz, maxDist = 175, smallProp = false) => {
    if (!obj) return;
    detailGroups.push({ obj, cx, cz, maxDistSq: maxDist * maxDist, smallProp });
  };
  const detailBakedParts = [];
  const bakeColoredPart = (baseGeo, mat4, colorHex, disposeBase = true) => {
    const g = baseGeo.index ? baseGeo.toNonIndexed() : baseGeo.clone();
    g.applyMatrix4(mat4);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    const col = new THREE.Color(colorHex);
    const colArr = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < g.attributes.position.count; i++) {
      colArr[i * 3] = col.r;
      colArr[i * 3 + 1] = col.g;
      colArr[i * 3 + 2] = col.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
    for (const a of Object.keys(g.attributes)) {
      if (a !== 'position' && a !== 'normal' && a !== 'uv' && a !== 'color') g.deleteAttribute(a);
    }
    if (disposeBase) baseGeo.dispose();
    detailBakedParts.push(g);
  };
  const LOCAL_PROPS = './models/props/';
  /** Registers the parts-library version of a repeated model that has just been placed. */
  const swapGroup = (group, spots, part) => {
    if (group) coreSwap({ items: spots.map((s, i) => ({ x: s.x, y: s.y ?? getFloor15WalkableHeight(s.x, s.z), z: s.z, ry: s.ry, rx: s.rx, rz: s.rz, ...part(s, i) })), old: [group] });
  };

  const windmillRotors = [];
  const mooredBoats = [];
  let mooredBoatsIm = null;
  const _animDummy = new THREE.Object3D();
  const floatingCrystals = [];
  let crystalIm = null;
  const questBoardAnchors = [
    { id: 'board_brinehold', x: -102.5, z: 6.5, label: '布萊恩港・公會懸賞佈告欄' },
    { id: 'board_bazaar',    x: -186.0, z: -6.5, label: '海風市集・公會任務佈告欄' },
    { id: 'board_saltledge', x: 62.5,   z: 7.5, label: '索爾特崖・委託佈告欄' },
    { id: 'board_anchor',    x: 51.5,   z: -117.5, label: '錨石站・攻略組前線看板' }
  ];
  const closedChests = new Map();
  const openChests = new Map();
  let _lastOpenedMap = null;
  const SPAWN_X = -98, SPAWN_Z = 0;
  const deferredLoads = [];
  let deferredRemaining = 0;
  const deferLoad = (cx, cz, triggerDist, idleSec, fn) => {
    deferredLoads.push({ cx, cz, triggerSq: triggerDist * triggerDist, idleSec, fn, started: false });
    deferredRemaining++;
  };
  const hareSpots = [
    { name: 'f15_bud_hares_nw', x: -154.9, z: -116, yaw: 0.6, herd: null },
    { name: 'f15_bud_hares_se', x: 142, z: 118, yaw: 2.24, herd: null }
  ];

  const saltHousePalette = [0xe2ded6, 0xd4d0c8, 0xc9d1d8, 0xddd4c5, 0xd6d4ce];
  const coastalTint = (m) => {
    if (!m) return;
    if (typeof m.metalness === 'number') m.metalness = Math.min(m.metalness, 0.18);
    if (typeof m.roughness === 'number') m.roughness = Math.max(m.roughness, 0.72);
    ageForeign(m);
  };

  // --- A. UNIQUE HERO SHARED LANDMARKS (1 instance each MAX, castShadow: false, tightly distance-culled!) ---
  const heroSpecs = [
    { url: `${SHARED_LANDMARKS}landmark_teleport_gate_arch.glb`,     x: -108, z: 0,    ry: Math.PI * 0.5, th: 13.5, y: 31.72, col: null,      dist: 88, wx: 0.7 },
    { url: `${SHARED_LANDMARKS}landmark_boss_room_bronze_doors.glb`, x: 0,    z: -181, ry: 0,             th: 11.5, y: 4.1,   col: null,      dist: 95, wx: 0 },
    { url: `${SHARED_LANDMARKS}landmark_monument_of_life_chapel.glb`,x: -258, z: -36,  ry: Math.PI * 0.35,th: 14.5, y: null,    col: { r: 6.2 },dist: 105 },
    { url: `${SHARED_LANDMARKS}landmark_labyrinth_ruins_entrance.glb`,x:-115, z: -212, ry: 0.42,          th: 15.5, y: null,    col: { r: 6.5 },dist: 105 },
    { url: `${SHARED_LANDMARKS}landmark_f050_agil_antique_shop.glb`, x: -182, z: 26,   ry: 2.95,          th: 11.2, y: null,    col: { r: 5.0 },dist: 70 },
    { url: `${SHARED_LANDMARKS}landmark_f022_lakeside_cabin.glb`,    x: -108, z: 118,  ry: 0.4,           th: 8.2,  y: null,    col: { r: 4.0 },dist: 75 },
    { url: `${F001_ENV}env_fountain.glb`,                            x: -198, z: 0,    ry: 0,             th: 4.4,  y: null,    col: { r: 2.6 },dist: 70 },
    { url: `${F001_ENV}env_south_gatehouse.glb`,                     x: -144, z: 0,    ry: Math.PI * 0.5, th: 15.0, y: null,    col: null,      dist: 78 },
    { url: `${F001_ENV}env_south_gatehouse.glb`,                     x: 122,  z: 6,    ry: Math.PI * 0.5, th: 15.0, y: null,    col: null,      dist: 78 },
    { url: `${F001_ENV}env_clocktower.glb`,                          x: -232, z: -192, ry: 0.7,           th: 24.0, y: null,    col: { r: 4.2 },dist: 115 }
  ];
  // Solid flanking pillar colliders for Teleport Gate Arch (center archway stays open!)
  addCircleCollider(-108, -3.55, 2.05, 31, 48);
  addCircleCollider(-108,  3.55, 2.05, 31, 48);
  // Solid twin-tower colliders for West & East Gatehouses (center road arch stays open!)
  addCircleCollider(-144, -5.8, 3.45, -2, 60);
  addCircleCollider(-144,  5.8, 3.45, -2, 60);
  addCircleCollider( 122,  0.2, 3.45, -2, 60);
  addCircleCollider( 122, 11.8, 3.45, -2, 60);
  heroSpecs.forEach((h, idx) => {
    if (h.col) addCircleCollider(h.x, h.z, h.col.r, -2, 60);
    const startLoad = () => loadExternalModel(h.url, {
      targetHeight: h.th,
      sinkY: 0.14,
      envMapIntensity: 0.94,
      roughnessScale: 1.14,
      castShadow: false,
      receiveShadow: true,
      decorateMaterial: h.wx === 0 ? coastalTint : (m) => { coastalTint(m); weatherLandmark(m, h.wx); }
    }).then((res) => {
      if (!res?.group) return;
      const y = (h.y !== null && h.y !== undefined) ? h.y : getFloor15WalkableHeight(h.x, h.z);
      res.group.position.set(h.x, y, h.z);
      res.group.rotation.y = h.ry;
      root.add(res.group);
      registerDetail(res.group, h.x, h.z, h.dist || 170, false);
      if (h.url.includes('boss_room')) scene.getObjectByName('f015_boss_arch_standin')?.traverse((o) => { o.visible = false; });
      onAsyncUpdate?.();
    }).catch(() => {});
    if (Math.hypot(h.x - SPAWN_X, h.z - SPAWN_Z) <= 70) {
      startLoad();
    } else {
      deferLoad(h.x, h.z, Math.max((h.dist || 110) + 40, 120), 2.8 + idx * 0.25, startLoad);
    }
  });

  // --- B. BATCHED MULTI-ARCHETYPE BUILDINGS (1 Draw Call per kit, diverse across every town!) ---
  // Every building comes from the town kit (world-town.js): one BatchedMesh, colliders placed with the model.
  // 1) Longhouses
  const longhouseSpots = [
    { x: -198, z: -34, ry: 0.05 },   // West Bazaar North Hall
    { x: -228, z: 16,  ry: 1.35 },   // West Bazaar West Row
    { x: -172, z: -124, ry: 0.45 },  // NW Timber-Ridge Hamlet
    { x: -158, z: -150, ry: -0.95 }, // NW Timber-Ridge Hamlet
    { x: -212, z: 156, ry: 0.78 },   // SW Reef-Cove Hamlet
    { x: 236,  z: -24, ry: -1.45 },  // Windmill Town North
    { x: 186,  z: 36,  ry: 0.18 },   // Windmill Town South
    { x: 158,  z: 156, ry: 0.92 },   // SE Highland Pine Village
    { x: 184,  z: 132, ry: -0.58 },  // SE Highland Pine Village
    { x: 188,  z: -156, ry: 2.4 }    // NE Vanguard Camp Hall
  ];
  longhouseSpots.forEach((s) => town.place('longhouse', { ...s, s: 1.02 }));

  // 2) Stone cottages of the salt workers
  const brineHouseSpots = [
    { x: -168, z: 27,  ry: 2.8 },
    { x: -216, z: -22, ry: -0.6 },
    { x: -197, z: -150, ry: 1.7 },
    { x: -176, z: 174, ry: -0.4 },
    { x: 96,   z: 24,  ry: -1.6 },
    { x: 196,  z: -32, ry: 0.25 },
    { x: 146,  z: 132, ry: 1.1 },
    { x: 148,  z: -136, ry: -2.1 }
  ];
  brineHouseSpots.forEach((s) => town.place('cottage', s));

  // 3) Jettied townhouses
  const townhouseSpots = [
    { x: -182, z: -24,  ry: 0.1 },
    { x: -214, z: 26,   ry: -3.0 },
    { x: 204,  z: 40,   ry: 3.1 },
    { x: 102,  z: -18,  ry: -1.5 },
    { x: -206, z: 178,  ry: 0.8 },
    { x: 172,  z: 162,  ry: -1.1 },
    { x: 205,  z: -16,  ry: 0.25 },
    { x: 98,   z: -28,  ry: -1.55 },
    { x: -184, z: -142, ry: -0.5 }
  ];
  townhouseSpots.forEach((s) => town.place('townhouse', { ...s, s: 0.95 }));

  // 4) Guild halls and taverns
  const guildHallSpots = [
    { x: -188, z: 172,  ry: 0.5 },   // Reef-Cove Harbor Tavern
    { x: -222, z: -4,   ry: 1.55 },  // West Bazaar Great Tavern
    { x: -206, z: -26,  ry: -0.35 }, // West Bazaar Guild Workshop
    { x: 156,  z: 134,  ry: 2.2 },   // SE Highland Village Hall
    { x: 172,  z: -134, ry: 0.35 }   // NE Vanguard Command Hall
  ];
  guildHallSpots.forEach((s) => town.place('hall', s));

  // 5) Lean Local Salt-Miner Timber Shelters (merged with bench shelters -> 1 DC!)
  const shelterSpots = [
    { x: -158, z: -124, ry: 1.1 },
    { x: 186,  z: 158,  ry: -1.4 },
    { x: 156,  z: -162, ry: -2.1 },
    { x: -162, z: 136,  ry: -0.85 },
    { x: -128, z: -32,  ry: 0.2 }
  ];
  const shelterBenchSpots = [
    { x: -64,  z: -16, ry: 1.55, s: 0.548 },
    { x: 59.5, z: -22.5, ry: -1.55, s: 0.548 },
    { x: -182, z: 14,  ry: 0.0, s: 0.548 },
    { x: 202,  z: 30,  ry: 2.8, s: 0.548 }
  ];
  shelterSpots.forEach((s) => town.place('shelter', { ...s, s: 1.14 }));
  shelterBenchSpots.forEach((s) => town.place('shelter', { ...s, s: 0.84 }));

  // 10) Lighthouses marking the disc edge
  const lighthouseSpots = [
    { x: -285, z: 34,   ry: 1.55, s: 1.05 }, // West-Rim Lighthouse
    { x: -232, z: 220,  ry: 2.35, s: 1.00 }, // SW Cape Beacon
    { x: 228,  z: -204, ry: -2.4, s: 1.02 }, // NE Rim Fortress Watchtower
    { x: 225,  z: 212,  ry: -0.78, s: 1.22 } // SE Cape Grand Lighthouse (Quest: Twin Beacon!)
  ];
  lighthouseSpots.forEach((s) => town.place('lighthouse', s));
  {
    // Rotating warm beacon glow cores at top of each lighthouse (1 InstancedMesh DC!)
    const bGeo = new THREE.SphereGeometry(0.72, 10, 8);
    const bMat = new THREE.MeshBasicMaterial({ color: 0xffe49e });
    const bIm = new THREE.InstancedMesh(bGeo, bMat, lighthouseSpots.length);
    const bm4 = new THREE.Matrix4();
    lighthouseSpots.forEach((s, idx) => {
      const y = getFloor15WalkableHeight(s.x, s.z) + 18.0 * s.s;
      bm4.makeTranslation(s.x, y, s.z);
      bIm.setMatrixAt(idx, bm4);
    });
    bIm.instanceMatrix.needsUpdate = true;
    bIm.layers.enable(BLOOM_LAYER);
    bIm.computeBoundingSphere();
    root.add(bIm);
  }

  // 11) Windmills with turning sails (clear of the town square fountain at (216,10))
  const windmillSpots = [
    { x: 226, z: -8,  ry: -Math.PI * 0.5 },
    { x: 246, z: 36,  ry: -Math.PI * 0.45 },
    { x: 196, z: 48,  ry: -Math.PI * 0.55 },
    { x: 248, z: -26, ry: -Math.PI * 0.48 }
  ];
  windmillSpots.forEach((s, i) => {
    town.place('windmill', s);
    const y = getFloor15WalkableHeight(s.x, s.z) + 11.4;
    const spec = { x: s.x + Math.sin(s.ry) * 4.15, y, z: s.z + Math.cos(s.ry) * 4.15, ry: s.ry, speed: 0.30 + i * 0.05, phase: i * 1.1 };
    spec.part = town.place('rotor', { ...spec, solid: false });
    windmillRotors.push(spec);
  });

  // --- C. MARKETS, BAZAARS, HARBOR CRANES, BOATS & SHARED PROPS ---
  // 1) Market stalls (town kit)
  const marketSpots = [
    // Brinehold Harbor Market
    { x: -86,  z: -8,   ry: 0.0 },
    { x: -72,  z: -11,  ry: -0.25 },
    // West Sea-Breeze Bazaar (grand market square!)
    { x: -190, z: -11,  ry: 0.0 },
    { x: -206, z: -11,  ry: 0.1 },
    { x: -190, z: 11,   ry: Math.PI },
    { x: -206, z: 11,   ry: Math.PI - 0.08 },
    // East Saltledge Village Market (clear of the ferry tower)
    { x: 70.3, z: -3.5, ry: 0.0 },
    { x: 80,   z: 2,    ry: -1.55 },
    // SW Reef-Cove Fishing Wharf Market
    { x: -186, z: 158,  ry: 0.55 },
    { x: -198, z: 154,  ry: 0.25 },
    // East Windmill Town Square
    { x: 206,  z: 22,   ry: 3.14 },
    { x: 226,  z: 20,   ry: -2.9 },
    // NE Vanguard Supply Camp
    { x: 162,  z: -138, ry: 0.6 },
    { x: 174,  z: -148, ry: -0.9 },
    // Klaus Blacksmith Stall (replaces 95,810-tri env_blacksmith_stall.glb -> 0 extra DC!)
    { x: -89.5, z: -25.2, ry: 0.2, s: 0.88, tint: 0xd8c8bc }
  ];
  const extraStallSpots = [
    { x: -194, z: -18, ry: 0.1,  s: 0.945 }, { x: -182, z: 164, ry: -0.5, s: 0.945 }, { x: 214, z: -2,   ry: 1.4, s: 0.945 },
    { x: -202, z: -18, ry: 0.05, s: 0.945 }, { x: 66,   z: 21.5, ry: 2.1, s: 0.945 }, { x: 168, z: 142,  ry: 0.2, s: 0.945 },
    { x: -194, z: 18,  ry: 3.1,  s: 0.945 }, { x: -168, z: -136, ry: 2.4, s: 0.945 }, { x: 78,  z: -10,  ry: 0.9, s: 0.945 },
    { x: -202, z: 18,  ry: 3.0,  s: 0.945 }, { x: 158,  z: -148, ry: 1.8, s: 0.945 }, { x: 43.0, z: -110.5, ry: 0.7, s: 0.945 }
  ];
  const gazeboSpots = [
    { x: -248, z: -20, ry: 0.4,  s: 1.205 },
    { x: 174,  z: 146, ry: -0.8, s: 1.205 },
    { x: 266,  z: -24, ry: 1.2,  s: 1.205 },
    { x: -196, z: 184, ry: 2.1,  s: 1.205 }
  ];
  const STALL_TINTS = [0xffffff, 0xf0e2cc, 0xe0e2dc, 0xe8d2c4, 0xd6dce0];
  [...marketSpots, ...extraStallSpots, ...gazeboSpots].forEach((s, i) => town.place('stall', { ...s, s: 1.04 * (s.s ?? 1), tint: STALL_TINTS[i % 5] }));

  // 2b) Local Salt Handcart Cluster (6.4k tris, 1 DC) + 1 unique Hero Blacksmith Stall at Klaus (<65m culled!)
  const cartSpots = [
    { x: -91.5, z: 9.5, ry: 0.5 }, { x: -110, z: -15, ry: 1.2 }, { x: -178, z: 4, ry: -1.2 },
    { x: 78.5, z: 13.0, ry: 1.8 }, { x: 206, z: 4, ry: 1.5 }, { x: 166, z: -152, ry: 0.4 }
  ];
  cartSpots.forEach((s) => addCircleCollider(s.x, s.z, 1.15, -2, 60));
  deferLoad(-91.5, 9.5, 35, 1.2, () => extractExternalInstancedModel(`${LOCAL_PROPS}salt_handcart_cluster.glb`, {
    targetHeight: 2.4, sinkY: 0.06, envMapIntensity: 0.92, roughnessScale: 1.1, decorateMaterial: coastalTint
  }).then((asset) => {
    swapGroup(makeInstancedGroup(asset, cartSpots, { castShadow: false, receiveShadow: true, parent: root }), cartSpots, () => ({ n: 'cargo_cart', s: 0.86 }));
    onAsyncUpdate?.();
  }).catch(() => {}));


  // 3) Windmill Town Square modest procedural stone fountain basin (keeps unique env_fountain in West Bazaar!)
  addCircleCollider(216, 10, 2.5, -2, 60);
  {
    const fGrp = new THREE.Group();
    const fy = getFloor15WalkableHeight(216, 10);
    fGrp.position.set(216, fy, 10);
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.6, 0.72, 12), mats.basalt);
    basin.position.y = 0.36;
    const pool = new THREE.Mesh(new THREE.CylinderGeometry(2.05, 2.05, 0.14, 12), new THREE.MeshStandardMaterial({ color: 0x1b2c2e, roughness: 0.18, metalness: 0.15 }));
    pool.position.y = 0.68;
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.56, 2.8, 8), mats.basalt);
    spire.position.y = 1.6;
    fGrp.add(basin, pool, spire);
    root.add(fGrp);
    registerDetail(fGrp, 216, 10, 95, true);
    coreSwap({ items: [{ n: 'fountain', x: 216, y: fy, z: 10, s: 0.76 }], old: [fGrp] });
  }

  // 4) Blender salt_harbor_dock_crane.glb (6 gantry cranes on cliff quays & wharves!)
  const craneSpots = [
    { x: -58,  z: -20, ry: Math.PI * 0.5 },
    { x: -58,  z: 22,  ry: Math.PI * 0.5 },
    { x: 58.5, z: -18, ry: -Math.PI * 0.5 },
    { x: 58.5, z: 20.5, ry: -Math.PI * 0.5 },
    { x: -184, z: 146, ry: 0.6 },
    { x: 10,   z: 206, ry: 1.8 }
  ];
  craneSpots.forEach((s) => addCircleCollider(s.x, s.z, 2.0, -2, 60));
  deferLoad(-58, 0, 35, 1.4, () => extractExternalInstancedModel(`${LOCAL_MODELS}salt_harbor_dock_crane.glb`, {
    targetHeight: 7.4, sinkY: 0.10, envMapIntensity: 0.96, roughnessScale: 1.05
  }).then((asset) => {
    swapGroup(makeInstancedGroup(asset, craneSpots, { castShadow: true, receiveShadow: true, parent: root, name: 'inst_dock_cranes' }), craneSpots, (s, i) => ({ n: i % 2 ? 'crane_net' : 'crane', ry: s.ry - Math.PI / 2, s: 1.3 }));
    onAsyncUpdate?.();
  }).catch(() => {}));

  // 5) Blender fjord_fishing_boat.glb (10 bobbing fjord boats + beached fishing boats!)
  const boatWaterSpots = [
    { x: -24, z: -68,  ry: 0.25 },
    { x: 22,  z: 18,   ry: -0.4 },
    { x: -16, z: 142,  ry: 0.12 },
    { x: 20,  z: 162,  ry: -0.35 },
    { x: -18, z: 224,  ry: 0.6 },
    { x: 18,  z: -248, ry: -0.18 },
    { x: -22, z: -272, ry: 0.45 }
  ];
  const boatBeachedSpots = [
    { x: -172, z: 144, ry: 0.85, rx: 0.08, rz: -0.12 },
    { x: -102, z: 96,  ry: -1.1, rx: 0.06, rz: 0.15 },
    { x: 4,    z: 194, ry: 0.4,  rx: -0.05, rz: 0.10 }
  ];
  boatWaterSpots.forEach((b) => {
    for (const s of [-1.6, 0, 1.6]) addCircleCollider(b.x + Math.sin(b.ry) * s, b.z + Math.cos(b.ry) * s, 0.95, -4, 2.4);
  });
  deferLoad(0, 0, 45, 1.6, () => extractExternalInstancedModel(`${LOCAL_MODELS}fjord_fishing_boat.glb`, {
    targetHeight: 1.85, sinkY: 0.18, envMapIntensity: 0.96, roughnessScale: 1.05
  }).then((asset) => {
    if (!asset) return;
    swapGroup(makeInstancedGroup(asset, boatBeachedSpots, { castShadow: false, receiveShadow: true, parent: root }), boatBeachedSpots, (s, i) => ({ n: i % 2 ? 'boat_blue' : 'boat_row', ry: s.ry + Math.PI / 2, rx: s.rz, rz: s.rx }));
    mooredBoatsIm = new THREE.InstancedMesh(asset.geometry, asset.material, boatWaterSpots.length);
    mooredBoatsIm.receiveShadow = true;
    mooredBoatsIm.frustumCulled = false;
    boatWaterSpots.forEach((b, i) => {
      const spec = { x: b.x, z: b.z, baseRy: b.ry, phase: i * 1.37 };
      mooredBoats.push(spec);
      _animDummy.position.set(b.x, 0.25, b.z);
      _animDummy.rotation.set(0, b.ry, 0);
      _animDummy.scale.set(1, 1, 1);
      _animDummy.updateMatrix();
      mooredBoatsIm.setMatrixAt(i, _animDummy.matrix);
    });
    mooredBoatsIm.instanceMatrix.needsUpdate = true;
    root.add(mooredBoatsIm);
    const turn = new THREE.Matrix4().makeRotationY(Math.PI / 2);
    mooredBoats.forEach((b) => { b.m = new THREE.Matrix4().makeTranslation(b.x, 0.25, b.z); });
    coreSwap({
      items: mooredBoats.map((b, i) => ({ n: ['boat_row', 'boat_mast', 'boat_blue'][i % 3], live: (out) => { out.multiplyMatrices(b.m, turn); return true; } })),
      old: [mooredBoatsIm],
      done: () => { mooredBoatsIm = null; }
    });
    onAsyncUpdate?.();
  }).catch(() => {}));

  // 6) Guild quest boards (town kit)
  questBoardAnchors.forEach((b, i) => town.place('board', { x: b.x, z: b.z, ry: [0.3, 0.1, -1.2, 2.5][i], s: 0.92 }));

  // 7) Teleport/Bazaar Crystals: 1 InstancedMesh batch (replaces 95,000-tri crystal GLB -> saves 95k tris & 3 DC!)
  {
    const crystalSpecs = [
      { x: -108, z: 0,  dy: 2.65, col: 0x38bdf8, phase: 0,   scale: 1.15 },
      { x: -198, z: 0,  dy: 3.8,  col: 0x34e0a1, phase: 2.1, scale: 1.0  },
      { x: 216,  z: 10, dy: 3.6,  col: 0xfbbf24, phase: 4.2, scale: 1.0  }
    ];
    crystalIm = new THREE.InstancedMesh(
      new THREE.OctahedronGeometry(0.55, 0),
      new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x38bdf8, emissiveIntensity: 0.72, roughness: 0.18, metalness: 0.2 }),
      crystalSpecs.length
    );
    const _cCol = new THREE.Color();
    crystalSpecs.forEach((c, i) => {
      const baseY = getFloor15WalkableHeight(c.x, c.z) + c.dy;
      floatingCrystals.push({ x: c.x, baseY, z: c.z, phase: c.phase, scale: c.scale });
      _animDummy.position.set(c.x, baseY, c.z);
      _animDummy.rotation.set(0, c.phase, 0);
      _animDummy.scale.setScalar(c.scale);
      _animDummy.updateMatrix();
      crystalIm.setMatrixAt(i, _animDummy.matrix);
      _cCol.setHex(c.col);
      crystalIm.setColorAt(i, _cCol);
    });
    crystalIm.instanceMatrix.needsUpdate = true;
    if (crystalIm.instanceColor) crystalIm.instanceColor.needsUpdate = true;
    crystalIm.layers.enable(BLOOM_LAYER);
    crystalIm.frustumCulled = false;
    root.add(crystalIm);
  }

  // 8) Shared Weapon Display Racks (cleanly outside blacksmith tent canopy — ZERO roof clipping!)
  const weaponRack = [
    { file: 'weapon_elucidator_obsidian_sword.glb', x: -89.8, z: -22.2, th: 1.15, ry: 0.5 },
    { file: 'weapon_lambent_light_rapier.glb',      x: -88.9, z: -22.2, th: 1.15, ry: 0.5 },
    { file: 'weapon_agil_heavy_battleaxe.glb',      x: -90.6, z: -22.2, th: 1.25, ry: 0.5 },
    { file: 'weapon_liberator_paladin_shield.glb',  x: -206.6, z: -18.2, th: 1.25, ry: 0.2 },
    { file: 'weapon_klein_crimson_katana.glb',      x: -205.6, z: -18.2, th: 1.20, ry: 0.2 }
  ];
  weaponRack.forEach((w, idx) => {
    deferLoad(w.x, w.z, 45, 3.2 + idx * 0.2, () => loadExternalModel(`${SHARED_WEAPONS}${w.file}`, { targetHeight: w.th, sinkY: 0, castShadow: false }).then((res) => {
      if (!res?.group) return;
      const y = getFloor15WalkableHeight(w.x, w.z) + 0.08;
      res.group.position.set(w.x, y, w.z);
      res.group.rotation.set(0.14, w.ry, 0);
      root.add(res.group);
      registerDetail(res.group, w.x, w.z, 28, true);
    }).catch(() => {}));
  });

  // 9) Chests: 1 unique closed/open shared iron chest pair at Smuggler's Vault (<75m culled) + lean local salt_loot_chest!
  const sharedChestSpots = [
    { id: 'chest_smuggler_vault', x: -208, z: 162, ry: 0.6 },
    { id: 'chest_nw_ruins',       x: -115, z: -206, ry: 0.2 },
    { id: 'chest_windmill_cache', x: 244,  z: 30,   ry: -1.4 },
    { id: 'chest_se_cape',        x: 218,  z: 204,  ry: -0.9 }
  ];
  sharedChestSpots.forEach((ch) => addCircleCollider(ch.x, ch.z, 0.72, -2, 60));
  deferLoad(sharedChestSpots[0].x, sharedChestSpots[0].z, 110, 4.0, () => Promise.all([
    loadExternalModel(`${SHARED_PROPS}prop_labyrinth_iron_chest_closed.glb`, { targetHeight: 1.0, sinkY: 0.03, castShadow: false }),
    loadExternalModel(`${SHARED_PROPS}prop_labyrinth_iron_chest_open.glb`,   { targetHeight: 1.15, sinkY: 0.03, castShadow: false })
  ]).then(([cl, op]) => {
    const ch = sharedChestSpots[0];
    const y = getFloor15WalkableHeight(ch.x, ch.z);
    const holder = new THREE.Group();
    holder.position.set(ch.x, y, ch.z);
    holder.rotation.y = ch.ry;
    const isOpen = !!_lastOpenedMap?.[ch.id];
    if (cl?.group) { cl.group.visible = !isOpen; holder.add(cl.group); closedChests.set(ch.id, cl.group); }
    if (op?.group) { op.group.visible = isOpen; holder.add(op.group); openChests.set(ch.id, op.group); }
    root.add(holder);
    registerDetail(holder, ch.x, ch.z, 75, true);
    onAsyncUpdate?.();
  }).catch(() => {}));
  deferLoad(218, 30, 140, 4.2, () => loadExternalModel(`${LOCAL_PROPS}salt_loot_chest.glb`, { targetHeight: 0.95, sinkY: 0.03, castShadow: false }).then((res) => {
    if (!res?.group) return;
    sharedChestSpots.slice(1).forEach((ch) => {
      const g = res.group.clone(true);
      g.position.set(ch.x, getFloor15WalkableHeight(ch.x, ch.z), ch.z);
      g.rotation.y = ch.ry;
      if (_lastOpenedMap?.[ch.id]) g.visible = false;
      root.add(g);
      closedChests.set(ch.id, g);
      registerDetail(g, ch.x, ch.z, 90, true);
    });
    onAsyncUpdate?.();
  }).catch(() => {}));

  // 10) 100% Snow-Free Coastal Props & Solid Colliders (ALL winter-christmas-pack f090_* assets eliminated!)
  const detailLayer = new THREE.Group();
  detailLayer.name = 'f15_coastal_props_detail';
  root.add(detailLayer);

  const benchSpots = [
    { x: -194, z: 4, ry: 0.0 }, { x: -202, z: 4, ry: 0.0 }, { x: -198, z: -5, ry: 3.14 },
    { x: 212, z: 15, ry: 0.4 }, { x: 220, z: 5, ry: -2.4 },
    { x: 162, z: 146, ry: 1.2 }, { x: -166, z: -132, ry: -0.4 }, { x: -192, z: 168, ry: 0.9 }
  ];
  benchSpots.forEach((s) => town.place('bench', { ...s, s: 1.08 }));

  // Iron fire baskets on stone feet (town kit) with animated fires
  const brazierSpots = [
    { x: -140, z: -5 }, { x: -140, z: 5 }, { x: 118, z: 1 }, { x: 118, z: 11 },
    { x: -115, z: -202 }, { x: -108, z: -214 }, { x: 160, z: -142 }, { x: 172, z: -142 },
    { x: 220, z: 208 }, { x: -278, z: 32 },
    { x: -100.5, z: -5.5 }, { x: -100.5, z: 5.5 },
    { x: -250, z: -27 }, { x: -264, z: -27 },
    { x: -10, z: -175 }, { x: 10, z: -175 }
  ];
  brazierSpots.forEach((b, i) => {
    const y = getFloor15WalkableHeight(b.x, b.z);
    town.place('brazier', { x: b.x, y, z: b.z, ry: i * 1.1, s: 1.0 });
    flames.add(b.x, y + 1.27, b.z, 0.9);
  });

  // Snow-free harbor lantern posts along all outer roads (clear of East Windmill salt pans!)
  const lampRoadSpots = [
    // Ring road west bazaar -> brinehold
    { x: -152, z: -6, ry: 0 }, { x: -168, z: -6, ry: 0 }, { x: -182, z: 0, ry: 0 },
    { x: -152, z: 6, ry: 0 },  { x: -168, z: 6, ry: 0 },
    // Saltledge -> Windmill town (aligned cleanly along z=12 south of salt pans!)
    { x: 138, z: 12, ry: 0 }, { x: 162, z: 12, ry: 0 }, { x: 186, z: 12, ry: 0 }, { x: 200, z: 12, ry: 0 },
    // SE Highland pine road
    { x: 108, z: 68, ry: 0 }, { x: 136, z: 108, ry: 0 }, { x: 194, z: 178, ry: 0 },
    // NW & SW trails
    { x: -170, z: -68, ry: 0 }, { x: -170, z: -96, ry: 0 },
    { x: -192, z: 74, ry: 0 },  { x: -194, z: 114, ry: 0 }
  ];
  lampRoadSpots.forEach((s) => addCircleCollider(s.x, s.z, 0.45, -2, 60));
  deferLoad(-152, 0, 50, 1.8, () => extractExternalInstancedModel(`${LOCAL_MODELS}harbor_lantern_post.glb`, {
    targetHeight: 4.0, sinkY: 0.06, envMapIntensity: 1.04, roughnessScale: 1.0
  }).then((a) => {
    if (a?.material && a.material.emissiveIntensity !== undefined) a.material.emissiveIntensity = 1.9;
    swapGroup(makeInstancedGroup(a, lampRoadSpots, { castShadow: false, receiveShadow: true, parent: detailLayer }), lampRoadSpots, () => ({ n: 'quay_lamp' }));
  }).catch(() => {}));

  const signpostSpots = [
    { x: -136, z: 5, ry: 1.55 }, { x: -184, z: 18, ry: 0.2 }, { x: 102, z: 10, ry: -1.55 },
    { x: -162, z: 126, ry: -0.6 }, { x: 144, z: -130.5, ry: 2.2 }, { x: 149.6, z: 138.4, ry: 0.9 }
  ];
  signpostSpots.forEach((s) => addCircleCollider(s.x, s.z, 0.42, -2, 60));
  {
    const spPostGeo = new THREE.BoxGeometry(0.18, 2.75, 0.18);
    const spArmGeo = new THREE.BoxGeometry(1.15, 0.28, 0.10);
    const sm = new THREE.Matrix4();
    const sq = new THREE.Quaternion();
    const sup = new THREE.Vector3(0, 1, 0);
    const sv = new THREE.Vector3();
    const ss = new THREE.Vector3(1, 1, 1);
    signpostSpots.forEach((sp) => {
      const y = getFloor15WalkableHeight(sp.x, sp.z);
      sq.setFromAxisAngle(sup, sp.ry);
      sv.set(sp.x, y + 1.35, sp.z); sm.compose(sv, sq, ss); bakeColoredPart(spPostGeo, sm, 0x6b4f38, false);
      sv.set(sp.x + Math.cos(sp.ry) * 0.42, y + 2.38, sp.z - Math.sin(sp.ry) * 0.42); sm.compose(sv, sq, ss); bakeColoredPart(spArmGeo, sm, 0x7a5b40, false);
    });
    spPostGeo.dispose(); spArmGeo.dispose();
  }
  if (detailBakedParts.length) {
    const mergedDetailGeo = BufferGeometryUtils.mergeGeometries(detailBakedParts, false);
    detailBakedParts.forEach((g) => g.dispose());
    const detailStaticMesh = new THREE.Mesh(
      mergedDetailGeo,
      mats.prop
    );
    detailStaticMesh.name = 'detailStaticMesh';
    detailStaticMesh.receiveShadow = true;
    detailStaticMesh.castShadow = false;
    detailLayer.add(detailStaticMesh);
    coreSwap({ items: signpostSpots.map((s) => ({ n: 'signpost', x: s.x, y: getFloor15WalkableHeight(s.x, s.z), z: s.z, ry: s.ry })), old: [detailStaticMesh] });
  }

  const clutterSpots = [
    { x: -193, z: -8, ry: 0.5 }, { x: -203, z: 8, ry: 2.1 }, { x: -187, z: 162, ry: 0.2 },
    { x: 210, z: 18, ry: 1.4 },  { x: 222, z: 22, ry: 2.8 }, { x: 73.5, z: 3.5, ry: -0.4 },
    { x: 164, z: 152, ry: 0.9 }, { x: -163.5, z: -138, ry: 1.7 }
  ];
  clutterSpots.forEach((s) => addCircleCollider(s.x, s.z, 0.85, -2, 60));
  deferLoad(-193, 0, 70, 2.0, () => extractExternalInstancedModel(`${LOCAL_MODELS}harbor_salt_crates.glb`, {
    targetHeight: 1.05, sinkY: 0.03, envMapIntensity: 0.94, roughnessScale: 1.05
  }).then((a) => { swapGroup(makeInstancedGroup(a, clutterSpots, { castShadow: false, receiveShadow: true, parent: detailLayer }), clutterSpots, (s, i) => ({ n: ['cargo_c', 'cargo_a', 'cargo_b'][i % 3], s: 0.92 })); }).catch(() => {}));

  // Brand-new Blender snow-free oak barrel herb planters (replaced snowy Christmas holly barrels!)
  const planterSpots = [
    { x: -97.8, z: -9.2, ry: 0 }, { x: -97.8, z: 9.2, ry: 3.14 },
    { x: -198, z: -18, ry: 0 }, { x: -212, z: 0, ry: 1.57 },
    { x: 216, z: 26, ry: 0 }, { x: 78.5, z: 16.5, ry: -1.57 }
  ];
  planterSpots.forEach((s) => addCircleCollider(s.x, s.z, 0.78, -2, 60));
  deferLoad(-97.8, 0, 25, 1.3, () => extractExternalInstancedModel(`${LOCAL_MODELS}coastal_herb_planter.glb`, {
    targetHeight: 1.28, sinkY: 0.04, envMapIntensity: 0.95, roughnessScale: 1.0
  }).then((a) => {
    swapGroup(makeInstancedGroup(a, planterSpots, { castShadow: false, receiveShadow: true, parent: detailLayer }), planterSpots, () => ({ n: 'planter', s: 1.1 }));
    onAsyncUpdate?.();
  }).catch(() => {}));

  // --- D. DENSE 2ND-SPECIES WINDSWEPT PINE FOREST ACROSS ALL OUTER SECTORS (4-quadrant culled!) ---
  const rng = seededRng(150320);
  const pineKeepOut = [
    [-108, 0, 52], [-198, 0, 44], [-258, -36, 22], [-285, 34, 18],
    [-170, -135, 32], [-115, -212, 30], [-232, -192, 18],
    [-195, 165, 34], [-247, 160, 40], [-137, -221, 18], [-232, 220, 18], [-96, 102, 42],
    [68, 2, 46], [216, 10, 42], [166, -144, 34], [228, -204, 18],
    [166, 144, 34], [225, 212, 22], [266, -24, 7], [44, -124, 28], [0, -162, 36]
  ];
  let pineCount = 0;
  for (let i = 0; i < 480; i++) {
    const ang = rng() * Math.PI * 2;
    const r = 105 + Math.pow(rng(), 0.72) * 212;
    const x = Math.cos(ang) * r;
    const z = Math.sin(ang) * r;
    const fjordX = Math.sin(z * 0.017) * 5.0;
    if (Math.abs(x - fjordX) < 64) continue;
    const y = getFloor15Height(x, z);
    if (y < 14) continue;
    const h1 = getFloor15Height(x + 4.5, z);
    const h2 = getFloor15Height(x - 4.5, z);
    const h3 = getFloor15Height(x, z + 4.5);
    const h4 = getFloor15Height(x, z - 4.5);
    const minH = Math.min(y, h1, h2, h3, h4);
    const maxH = Math.max(y, h1, h2, h3, h4);
    if (minH < 14.0 || (maxH - minH) > 2.2) continue;
    let blocked = false;
    for (let k = 0; k < pineKeepOut.length; k++) {
      const [kx, kz, kr] = pineKeepOut[k];
      if (Math.hypot(x - kx, z - kz) < kr) { blocked = true; break; }
    }
    if (blocked) continue;
    const sc = 0.72 + rng() * 0.58;
    const ry = (rng() - 0.5) * 0.65; // mostly leaning eastward matching 8 m/s W wind!
    addCircleCollider(x, z, 0.56 * sc, y - 1, y + 12);
    flora.tree(x, y - 0.15, z, ry, sc * 0.95);
    if (++pineCount >= 196) break;
  }

  // --- E. CREATURE LIBRARY WILDLIFE: Reactive Cliffside Bud-Hares (dedicated culled groups <55m!) ---
  // The kit only mounts into a THREE.Scene and needs flat ground (±0.12 m) along each lane.
  // A nested Scene satisfies it while keeping hares and their contact shadows in one cullable node.
  for (const spot of hareSpots) {
    spot.layer = new THREE.Scene();
    spot.layer.name = spot.name;
    root.add(spot.layer);
    registerDetail(spot.layer, spot.x, spot.z, 55, true);
  }
  let _hareKitPromise = null;
  const loadHareSpot = (spot) => {
    if (spot._loading) return;
    spot._loading = true;
    (_hareKitPromise ??= import('../../creature-library/kit/install.mjs')).then(async ({ attach }) => {
      try {
        spot.herd = await attach({
          scene: spot.layer,
          x: spot.x,
          z: spot.z,
          yaw: spot.yaw,
          count: 3,
          respawn: 8,
          ground: getFloor15WalkableHeight,
          clear: (x, z, rad) => Math.hypot(x - spot.x, z - spot.z) + rad < 14
        });
      } catch (e) {
        console.warn(`[Floor015] Creature Library ${spot.name} mount skipped:`, e?.message || e);
      }
    }).catch(() => {});
  };
  hareSpots.forEach((spot, idx) => deferLoad(spot.x, spot.z, 95, 5.0 + idx * 0.5, () => loadHareSpot(spot)));

  // --- F. TERRACED SALT EVAPORATION PANS IN EAST WINDMILL DISTRICT (Blender salt_evaporation_pan.glb + solid colliders!) ---
  const panCoords = [
    [182, -12], [182, -25], [182, 22], [166, -12],
    [236, 6], [236, 20], [252, 6], [252, 20]
  ];
  panCoords.forEach(([px, pz]) => {
    const py = getFloor15WalkableHeight(px, pz);
    addBoxCollider(px, pz, 5.75, 4.75, 0, py - 1, py + 2.5);
  });
  deferLoad(212, 6, 220, 4.5, () => extractExternalInstancedModel(`${LOCAL_MODELS}salt_evaporation_pan.glb`, {
    targetHeight: null,
    sinkY: 0.04,
    envMapIntensity: 1.02,
    roughnessScale: 1.0
  }).then((asset) => {
    if (!asset) return;
    const panItems = panCoords.map(([px, pz], i) => ({
      x: px,
      y: getFloor15WalkableHeight(px, pz) - 0.04,
      z: pz,
      ry: i % 2 === 0 ? 0 : Math.PI
    }));
    const im = makeInstancedGroup(asset, panItems, {
      castShadow: false,
      receiveShadow: true,
      parent: root,
      name: 'inst_salt_evaporation_pans'
    });
    registerDetail(im, 212, 6, 195, false);
    swapGroup(im, panItems, (s) => ({ n: 'pan_low', y: s.y + 0.12, s: [1.19, 1.1, 1.23] }));
    onAsyncUpdate?.();
  }).catch(() => {}));

  return {
    root,
    detailLayer,
    questBoardAnchors,
    sharedChestSpots,
    syncChests(openedMap) {
      if (!openedMap) return;
      _lastOpenedMap = openedMap;
      sharedChestSpots.forEach((ch) => {
        const isOpen = !!openedMap[ch.id];
        const cl = closedChests.get(ch.id);
        const op = openChests.get(ch.id);
        if (cl) cl.visible = !isOpen;
        if (op) op.visible = isOpen;
      });
    },
    update(dt, elapsed, waterY, playerPos, camPos) {
      // Trigger deferred off-spawn GLBs on player/camera proximity or post-boot idle (O(1) once drained)
      if (deferredRemaining > 0) {
        for (let i = 0; i < deferredLoads.length; i++) {
          const job = deferredLoads[i];
          if (job.started) continue;
          let ready = elapsed >= job.idleSec;
          if (!ready && playerPos) {
            const dx = playerPos.x - job.cx, dz = playerPos.z - job.cz;
            if (dx * dx + dz * dz <= job.triggerSq) ready = true;
          }
          if (!ready && camPos) {
            const dx = camPos.x - job.cx, dz = camPos.z - job.cz;
            if (dx * dx + dz * dz <= job.triggerSq) ready = true;
          }
          if (ready) {
            job.started = true;
            deferredRemaining--;
            job.fn();
          }
        }
      }
      // Distance-cull heavy hero landmarks, weapon racks, quest boards, chests & bud-hares every frame!
      const isHighOrbit = !!camPos && camPos.y > 160;
      detailLayer.visible = !isHighOrbit;
      for (let i = 0; i < detailGroups.length; i++) {
        const g = detailGroups[i];
        if (isHighOrbit && g.smallProp) {
          g.obj.visible = false;
          continue;
        }
        let dSq = Infinity;
        if (camPos) {
          const dx = camPos.x - g.cx;
          const dz = camPos.z - g.cz;
          dSq = dx * dx + dz * dz;
        }
        if (playerPos && !isHighOrbit) {
          const px = playerPos.x - g.cx;
          const pz = playerPos.z - g.cz;
          const pSq = px * px + pz * pz;
          if (pSq < dSq) dSq = pSq;
        }
        g.obj.visible = dSq <= g.maxDistSq;
      }
      // Spin all 4 Blender windmill rotors smoothly (1 InstancedMesh DC!)
      for (let i = 0; i < windmillRotors.length; i++) {
        const w = windmillRotors[i];
        _animDummy.position.set(w.x, w.y, w.z);
        _animDummy.rotation.set(0, w.ry, -(elapsed * w.speed + w.phase), 'YXZ');
        _animDummy.scale.set(1, 1, 1);
        _animDummy.updateMatrix();
        w.part.setMatrix(_animDummy.matrix);
      }
      // Gently bob moored fjord boats on active tide level (1 InstancedMesh DC!)
      if (mooredBoats.length) {
        for (let i = 0; i < mooredBoats.length; i++) {
          const b = mooredBoats[i];
          _animDummy.position.set(b.x, waterY - 0.14 + Math.sin(elapsed * 1.45 + b.phase) * 0.10, b.z);
          _animDummy.rotation.set(Math.cos(elapsed * 0.85 + b.phase) * 0.025, b.baseRy, Math.sin(elapsed * 1.1 + b.phase) * 0.04);
          _animDummy.scale.set(1, 1, 1);
          _animDummy.updateMatrix();
          b.m?.copy(_animDummy.matrix);
          mooredBoatsIm?.setMatrixAt(i, _animDummy.matrix);
        }
        if (mooredBoatsIm) mooredBoatsIm.instanceMatrix.needsUpdate = true;
      }
      // Gently float & spin faceted crystals (1 InstancedMesh DC!)
      if (crystalIm && floatingCrystals.length) {
        for (let i = 0; i < floatingCrystals.length; i++) {
          const fc = floatingCrystals[i];
          _animDummy.position.set(fc.x, fc.baseY + Math.sin(elapsed * 1.9 + fc.phase) * 0.28, fc.z);
          _animDummy.rotation.set(0, elapsed * 0.85 + fc.phase, 0);
          _animDummy.scale.setScalar(fc.scale || 1.0);
          _animDummy.updateMatrix();
          crystalIm.setMatrixAt(i, _animDummy.matrix);
        }
        crystalIm.instanceMatrix.needsUpdate = true;
      }
      // Creature Library Bud-Hares (only tick when player is within 48m!)
      if (playerPos) {
        for (const spot of hareSpots) {
          if (spot.herd && spot.layer.visible && Math.hypot(playerPos.x - spot.x, playerPos.z - spot.z) < 48) {
            spot.herd.update(Math.min(dt, 0.25), playerPos);
          }
        }
      }
    }
  };
}
