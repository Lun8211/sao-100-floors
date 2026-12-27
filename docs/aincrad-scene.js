/**
 * SAO 100 Floors — Hybrid Theatrical Cinema WebGL Engine
 * Combines:
 *   1. Physical Rayleigh + Mie atmospheric sky scattering & animated crepuscular god-rays (GLSL)
 *   2. Real-time 4-phase Day/Night Cycle (Dawn / Day / Dusk / Night + Visitor Live Local Clock)
 *   3. Tileable 256² DataTexture-backed volumetric drifting cloud ocean & foreground mist veil (GLSL)
 *   4. Seamless feathered theatrical Aincrad citadel with analytical depth parallax,
 *      physical time-of-day relighting, nocturnal window/spire bloom, and animated waterfall shimmer
 *   5. GPU vertex-shader animated 3D drifting golden embers + dirty-checked translate3d floor pins
 *   6. ACES Filmic tone mapping + 35mm film grain + optical lens vignette
 */

import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.169.0/build/three.module.min.js';

const TIME_MODES = {
  dawn: {
    sunPos: [0.58, 0.44],
    skyTop: [0.06, 0.08, 0.16],
    skyMid: [0.18, 0.17, 0.26],
    skyHor: [0.72, 0.46, 0.42],
    sunCol: [1.0, 0.80, 0.58],
    cloudLit: [0.96, 0.78, 0.66],
    cloudShd: [0.16, 0.17, 0.25],
    castleTint: [1.02, 0.90, 0.86],
    castleShadow: [0.10, 0.11, 0.18],
    nightFactor: 0.22,
    godRayStrength: 0.28,
    exposure: 1.05
  },
  day: {
    sunPos: [0.76, 0.72],
    skyTop: [0.07, 0.19, 0.38],
    skyMid: [0.22, 0.42, 0.66],
    skyHor: [0.76, 0.84, 0.90],
    sunCol: [1.0, 0.97, 0.88],
    cloudLit: [0.98, 0.97, 0.94],
    cloudShd: [0.36, 0.44, 0.56],
    castleTint: [1.04, 1.03, 1.02],
    castleShadow: [0.16, 0.22, 0.30],
    nightFactor: 0.0,
    godRayStrength: 0.22,
    exposure: 1.08
  },
  dusk: {
    sunPos: [0.54, 0.40],
    skyTop: [0.05, 0.055, 0.11],
    skyMid: [0.20, 0.13, 0.19],
    skyHor: [0.82, 0.42, 0.24],
    sunCol: [1.0, 0.72, 0.38],
    cloudLit: [1.0, 0.68, 0.42],
    cloudShd: [0.14, 0.10, 0.16],
    castleTint: [1.14, 0.88, 0.72],
    castleShadow: [0.10, 0.07, 0.12],
    nightFactor: 0.32,
    godRayStrength: 0.36,
    exposure: 1.06
  },
  night: {
    sunPos: [0.72, 0.76],
    skyTop: [0.014, 0.019, 0.042],
    skyMid: [0.032, 0.048, 0.095],
    skyHor: [0.075, 0.105, 0.175],
    sunCol: [0.72, 0.82, 1.0],
    cloudLit: [0.24, 0.31, 0.46],
    cloudShd: [0.03, 0.04, 0.075],
    castleTint: [0.46, 0.54, 0.72],
    castleShadow: [0.025, 0.035, 0.068],
    nightFactor: 1.0,
    godRayStrength: 0.12,
    exposure: 1.04
  }
};

function getLivePhaseFromClock() {
  const h = new Date().getHours() + new Date().getMinutes() / 60;
  if (h >= 5 && h < 8.5) return 'dawn';
  if (h >= 8.5 && h < 16.5) return 'day';
  if (h >= 16.5 && h < 19.8) return 'dusk';
  return 'night';
}

function makeMoteTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255, 246, 224, 1.0)');
  g.addColorStop(0.35, 'rgba(229, 205, 155, 0.48)');
  g.addColorStop(1, 'rgba(201, 169, 110, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/**
 * Generate a seamlessly tileable 256×256 RGBA FBM noise texture once on CPU.
 * Replaces 25 octaves of per-pixel trig-hash FBM in the fragment shader with 2–3 bilinear taps.
 */
function makeTileableNoiseTexture() {
  const size = 256;
  const data = new Uint8Array(size * size * 4);

  function hash2D(ix, iy, seed) {
    let n = (ix * 374761393 + iy * 668265263 + seed * 1442695041) | 0;
    n = (n ^ (n >>> 13)) * 1274126177;
    n = n ^ (n >>> 16);
    return (n >>> 0) / 4294967295;
  }

  function tileValueNoise(u, v, period, seed) {
    const x = u * period;
    const y = v * period;
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = x - x0;
    const fy = y - y0;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const ix0 = ((x0 % period) + period) % period;
    const iy0 = ((y0 % period) + period) % period;
    const ix1 = (ix0 + 1) % period;
    const iy1 = (iy0 + 1) % period;
    const a = hash2D(ix0, iy0, seed);
    const b = hash2D(ix1, iy0, seed);
    const c = hash2D(ix0, iy1, seed);
    const d = hash2D(ix1, iy1, seed);
    return (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
  }

  function tileFbm(u, v, basePeriod, seed) {
    let sum = 0;
    let amp = 0.52;
    let norm = 0;
    let p = basePeriod;
    for (let o = 0; o < 4; o++) {
      sum += amp * tileValueNoise(u, v, p, seed + o * 31);
      norm += amp;
      p *= 2;
      amp *= 0.5;
    }
    return sum / norm;
  }

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const r = tileFbm(u, v, 4, 11);
      const g = tileFbm(u, v, 8, 73);
      const b = tileFbm(u, v, 16, 151);
      const idx = (y * size + x) * 4;
      data[idx] = Math.round(r * 255);
      data[idx + 1] = Math.round(g * 255);
      data[idx + 2] = Math.round(b * 255);
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

const CINEMA_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const CINEMA_FRAG = `
  precision highp float;

  varying vec2 vUv;

  uniform sampler2D uCitadel;
  uniform sampler2D uNoiseTex;
  uniform float uHasTex;
  uniform float uTime;
  uniform vec2 uRes;
  uniform vec2 uMouse;
  uniform vec2 uCastleCenter;
  uniform vec2 uCastleScale;

  uniform vec2 uSunPos;
  uniform vec3 uSkyTop;
  uniform vec3 uSkyMid;
  uniform vec3 uSkyHor;
  uniform vec3 uSunCol;
  uniform vec3 uCloudLit;
  uniform vec3 uCloudShd;
  uniform vec3 uCastleTint;
  uniform vec3 uCastleShadow;
  uniform float uNightFactor;
  uniform float uGodRayStrength;
  uniform float uExposure;

  // Lightweight hash retained solely for crisp pinpoint stars and 35mm film grain
  float hash21(vec2 p) {
    p = fract(p * vec2(234.34, 435.345));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  // Fast 2-tap tileable DataTexture FBM (replaces 5-octave procedural trig-hash loop)
  float fbmTex(vec2 p) {
    vec2 uv0 = p * 0.24;
    vec2 uv1 = mat2(0.80, 0.60, -0.60, 0.80) * p * 0.43 + vec2(0.37, 0.19);
    vec3 s0 = texture2D(uNoiseTex, uv0).rgb;
    vec3 s1 = texture2D(uNoiseTex, uv1).rgb;
    return s0.r * 0.56 + s1.g * 0.30 + s0.b * 0.14;
  }

  // ACES Filmic Tone Mapping
  vec3 aces(vec3 x) {
    const float a = 2.51;
    const float b = 0.03;
    const float c = 2.43;
    const float d = 0.59;
    const float e = 0.14;
    return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
  }

  void main() {
    vec2 uv = vUv;
    float aspect = uRes.x / max(uRes.y, 1.0);

    // Subtle multi-plane parallax offsets
    vec2 skyUv = uv + uMouse * vec2(-0.008, -0.005);
    vec2 cloudUv = uv + uMouse * vec2(-0.022, -0.012);

    /* ======================================================
     * 1. PHYSICAL RAYLEIGH + MIE ATMOSPHERIC SKY
     * ====================================================== */
    float h = clamp(skyUv.y, 0.0, 1.0);
    vec3 sky = mix(uSkyHor, uSkyMid, smoothstep(0.18, 0.56, h));
    sky = mix(sky, uSkyTop, smoothstep(0.50, 0.98, h));

    // Aspect-corrected sun / moon scattering halo (Mie forward scatter)
    vec2 dSun = (skyUv - uSunPos) * vec2(aspect, 1.0);
    float sunDist = length(dSun);
    float mieBroad = exp(-sunDist * 2.4);
    float mieTight = exp(-sunDist * 10.5);
    sky += uSunCol * mieBroad * (0.48 - 0.25 * uNightFactor);
    sky += uSunCol * mieTight * (0.72 - 0.35 * uNightFactor);

    // Subtle animated crepuscular volumetric god-rays
    float rayAngle = atan(dSun.y, dSun.x);
    float rays = sin(rayAngle * 14.0 + uTime * 0.12) * 0.5 + 0.5;
    rays *= sin(rayAngle * 23.0 - uTime * 0.08) * 0.5 + 0.5;
    float rayMask = exp(-sunDist * 1.9) * smoothstep(0.12, 0.45, h);
    sky += uSunCol * rays * rayMask * uGodRayStrength;

    // Multi-layer crisp pinpoint astronomical starfield & faint Milky Way band at Dusk/Night
    if (uNightFactor > 0.08) {
      vec2 starCoord = skyUv * vec2(aspect * 96.0, 96.0);
      vec2 sGrid = floor(starCoord);
      vec2 sLocal = fract(starCoord) - 0.5;
      float r = hash21(sGrid);
      vec2 jitter = (vec2(hash21(sGrid + 17.1), hash21(sGrid + 43.7)) - 0.5) * 0.55;
      float dStar = length(sLocal - jitter);
      float pinpoint = smoothstep(0.14, 0.0, dStar) * step(0.985, r) * smoothstep(0.32, 0.85, h);
      float twinkle = 0.55 + 0.45 * sin(uTime * 2.1 + r * 90.0);
      vec3 starCol = mix(vec3(0.84, 0.90, 1.0), vec3(1.0, 0.92, 0.78), fract(r * 31.7));
      sky += starCol * pinpoint * twinkle * uNightFactor * 1.35;

      // Delicate Milky Way stardust veil (single texture lookup)
      float mwBand = exp(-pow((skyUv.y - 0.65 + (skyUv.x - 0.5) * 0.32) * 4.5, 2.0));
      float mwNoise = fbmTex(skyUv * vec2(aspect * 3.8, 3.8) + vec2(1.4, -0.8));
      sky += vec3(0.16, 0.20, 0.34) * mwBand * mwNoise * uNightFactor * 0.48;
    }

    /* ======================================================
     * 2. REAL-TIME TEXTURE-FBM VOLUMETRIC CLOUD SEA (Horizon & Below)
     * ====================================================== */
    float cloudBand = smoothstep(0.62, 0.12, cloudUv.y);
    if (cloudBand > 0.001) {
      float persp = 1.0 / max(0.28, 0.74 - cloudUv.y);
      vec2 cCoord = vec2((cloudUv.x - 0.5) * aspect * persp * 1.35 + uTime * 0.022, persp * 1.25 - uTime * 0.012);
      float c1 = fbmTex(cCoord);
      float c2 = texture2D(uNoiseTex, cCoord * 0.45 + vec2(uTime * 0.008, 0.42)).g;
      float density = smoothstep(0.34, 0.72, c1 * 0.72 + c2 * 0.32) * cloudBand;

      // Directional sunlight silver-lining on cloud crests (1 extra lookup)
      float lightSample = texture2D(uNoiseTex, (cCoord + normalize(uSunPos - vec2(0.5, 0.4)) * 0.22) * 0.24).r;
      float silverLining = clamp((c1 - lightSample) * 2.6 + 0.52, 0.0, 1.0);
      vec3 cloudCol = mix(uCloudShd, uCloudLit, silverLining);
      cloudCol += uSunCol * mieBroad * 0.32;

      sky = mix(sky, cloudCol, density * 0.88);
    }

    vec3 color = sky;

    /* ======================================================
     * 3. SEAMLESS THEATRICAL AINCRAD CITADEL + 3D DEPTH PARALLAX + RELIGHTING
     * ====================================================== */
    if (uHasTex > 0.5) {
      vec2 p = (uv - uCastleCenter) / uCastleScale;

      vec2 cDist = (p - vec2(0.0, -0.02)) * vec2(1.08, 0.94);
      float rEllip = length(cDist);
      float depthMask = smoothstep(0.62, 0.12, rEllip);

      float floatY = sin(uTime * 0.72) * 0.0065;
      vec2 parallaxUv = p + vec2(0.5, 0.5)
        + uMouse * (-0.018 - 0.030 * depthMask)
        + vec2(0.0, floatY * (0.4 + 0.6 * depthMask));

      if (parallaxUv.x > 0.0 && parallaxUv.x < 1.0 && parallaxUv.y > 0.0 && parallaxUv.y < 1.0) {
        vec3 tex = texture2D(uCitadel, parallaxUv).rgb;

        float edgeX = smoothstep(0.0, 0.22, parallaxUv.x) * smoothstep(1.0, 0.82, parallaxUv.x);
        float edgeY = smoothstep(0.0, 0.18, parallaxUv.y) * smoothstep(1.0, 0.84, parallaxUv.y);
        float radialKeep = smoothstep(0.76, 0.32, length((parallaxUv - vec2(0.50, 0.48)) * vec2(1.06, 0.96)));
        float feather = clamp(edgeX * edgeY * mix(0.25, 1.0, radialKeep), 0.0, 1.0);

        float luma = dot(tex, vec3(0.299, 0.587, 0.114));
        float warmGlow = max(0.0, tex.r - tex.b * 0.85) * smoothstep(0.35, 0.85, luma);

        vec3 relit = tex * uCastleTint;
        relit = mix(uCastleShadow + relit * 0.62, relit, smoothstep(0.05, 0.65, luma));

        float rimSide = clamp(dot(normalize(parallaxUv - vec2(0.5, 0.48)), normalize(uSunPos - uCastleCenter)), 0.0, 1.0);
        relit += uSunCol * rimSide * smoothstep(0.35, 0.88, luma) * (0.24 - 0.12 * uNightFactor);

        float spireDist = length((parallaxUv - vec2(0.492, 0.885)) * vec2(1.0, 1.1));
        float spireBeacon = exp(-spireDist * 18.0);
        float pulse = 0.82 + 0.18 * sin(uTime * 2.2);
        vec3 rubyBeaconCol = mix(vec3(1.0, 0.82, 0.52), vec3(0.95, 0.28, 0.38), 0.45 + 0.45 * uNightFactor);
        relit += rubyBeaconCol * spireBeacon * (0.45 + 0.95 * uNightFactor) * pulse;

        float townBand = smoothstep(0.26, 0.38, parallaxUv.y) * smoothstep(0.78, 0.52, parallaxUv.y)
                       * smoothstep(0.38, 0.16, abs(parallaxUv.x - 0.49));
        relit += vec3(1.0, 0.78, 0.42) * warmGlow * townBand * (0.22 + 0.95 * uNightFactor);

        float wf1 = exp(-pow((parallaxUv.x - 0.262) * 34.0, 2.0)) * smoothstep(0.34, 0.28, parallaxUv.y) * smoothstep(0.08, 0.18, parallaxUv.y);
        float wf2 = exp(-pow((parallaxUv.x - 0.715) * 34.0, 2.0)) * smoothstep(0.34, 0.28, parallaxUv.y) * smoothstep(0.08, 0.18, parallaxUv.y);
        float wfFlow = 0.5 + 0.5 * sin(parallaxUv.y * 55.0 + uTime * 6.0);
        relit += mix(vec3(0.95, 0.93, 0.88), uSunCol, 0.35) * (wf1 + wf2) * wfFlow * 0.22;

        color = mix(color, relit, feather);
      }
    }

    /* ======================================================
     * 4. FOREGROUND DRIFTING MIST VEIL (Locks Castle in 3D Space)
     * ====================================================== */
    float fgBand = smoothstep(0.38, 0.0, uv.y);
    if (fgBand > 0.001) {
      vec2 fgCoord = vec2(uv.x * aspect * 1.85 - uTime * 0.036 + uMouse.x * 0.06, uv.y * 3.1 + 1.7);
      float fgNoise = fbmTex(fgCoord);
      float fgDensity = smoothstep(0.42, 0.78, fgNoise) * fgBand * 0.34;
      vec3 fgCol = mix(uCloudShd, uCloudLit, 0.65);
      color = mix(color, fgCol, fgDensity);
    }

    /* ======================================================
     * 5. ACES FILMIC TONE MAPPING + OPTICAL VIGNETTE + 35MM FILM GRAIN
     * ====================================================== */
    color *= uExposure;
    color = aces(color);

    float vig = 1.0 - smoothstep(0.48, 1.25, length((uv - 0.5) * vec2(1.15, 1.0)));
    color *= mix(0.68, 1.0, vig);

    float grain = (hash21(gl_FragCoord.xy + fract(uTime) * 100.0) - 0.5) * 0.022;
    color += grain;

    gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
  }
`;

// GPU Vertex-Shader Embers (0 per-frame CPU loop, 0 VBO re-upload)
const EMBER_VERT = `
  attribute float aSpeed;
  attribute float aPhase;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uBaseSize;
  varying float vAlpha;

  void main() {
    vec3 pos = position;
    float span = 8.7;
    pos.y = mod(pos.y + uTime * aSpeed + 4.2, span) - 4.2;
    pos.x += sin(uTime * 0.55 + aPhase) * 0.16;

    // Soft fade near top & bottom wrap boundaries
    float edgeFade = smoothstep(-4.2, -3.1, pos.y) * smoothstep(4.5, 3.2, pos.y);
    vAlpha = edgeFade * (0.72 + 0.28 * sin(uTime * 1.6 + aPhase * 2.0));

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;
    gl_PointSize = clamp((uBaseSize * uPixelRatio * 240.0) / max(-mvPos.z, 1.0), 2.0, 48.0);
  }
`;

const EMBER_FRAG = `
  precision mediump float;
  uniform sampler2D uMap;
  uniform float uOpacity;
  varying float vAlpha;

  void main() {
    vec4 tex = texture2D(uMap, gl_PointCoord);
    float a = tex.a * uOpacity * vAlpha;
    if (a < 0.01) discard;
    gl_FragColor = vec4(tex.rgb, a);
  }
`;

export function mountAincradScene({ canvas, basePath = '.', floorsData, onHoverFloor, onSelectFloor, onTimeChange }) {
  if (!canvas) return () => {};
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance'
    });
  } catch {
    return () => {};
  }

  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  renderer.setPixelRatio(dpr);

  // Scene 1: Full-screen Cinema GLSL Background + Relit Theatrical Aincrad + Texture-FBM Clouds
  const bgScene = new THREE.Scene();
  const bgCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const initialMode = 'dusk';
  const startP = TIME_MODES[initialMode];
  const noiseTex = makeTileableNoiseTexture();

  const uniforms = {
    uCitadel: { value: null },
    uNoiseTex: { value: noiseTex },
    uHasTex: { value: 0.0 },
    uTime: { value: 0.0 },
    uRes: { value: new THREE.Vector2(1280, 720) },
    uMouse: { value: new THREE.Vector2(0, 0) },
    uCastleCenter: { value: new THREE.Vector2(0.71, 0.50) },
    uCastleScale: { value: new THREE.Vector2(0.56, 0.96) },
    uSunPos: { value: new THREE.Vector2(...startP.sunPos) },
    uSkyTop: { value: new THREE.Vector3(...startP.skyTop) },
    uSkyMid: { value: new THREE.Vector3(...startP.skyMid) },
    uSkyHor: { value: new THREE.Vector3(...startP.skyHor) },
    uSunCol: { value: new THREE.Vector3(...startP.sunCol) },
    uCloudLit: { value: new THREE.Vector3(...startP.cloudLit) },
    uCloudShd: { value: new THREE.Vector3(...startP.cloudShd) },
    uCastleTint: { value: new THREE.Vector3(...startP.castleTint) },
    uCastleShadow: { value: new THREE.Vector3(...startP.castleShadow) },
    uNightFactor: { value: startP.nightFactor },
    uGodRayStrength: { value: startP.godRayStrength },
    uExposure: { value: startP.exposure }
  };

  let targetPreset = TIME_MODES[initialMode];

  const bgQuad = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      vertexShader: CINEMA_VERT,
      fragmentShader: CINEMA_FRAG,
      uniforms,
      depthWrite: false,
      depthTest: false
    })
  );
  bgScene.add(bgQuad);

  // Load our clean cropped theatrical Aincrad matte painting
  const loader = new THREE.TextureLoader();
  loader.load(`${basePath}/aincrad-citadel.jpg`, (tex) => {
    tex.colorSpace = THREE.LinearSRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    uniforms.uCitadel.value = tex;
    uniforms.uHasTex.value = 1.0;
  });

  // Scene 2: GPU-Animated True-3D Atmospheric Foreground Embers (0 per-frame CPU updates)
  const fgScene = new THREE.Scene();
  const fgCamera = new THREE.PerspectiveCamera(42, 1, 0.1, 50);
  fgCamera.position.set(0, 0, 8);

  const emberCount = 130;
  const emberPos = new Float32Array(emberCount * 3);
  const emberSpd = new Float32Array(emberCount);
  const emberPhase = new Float32Array(emberCount);
  for (let i = 0; i < emberCount; i++) {
    emberPos[i * 3] = (Math.random() - 0.35) * 14.0;
    emberPos[i * 3 + 1] = (Math.random() - 0.5) * 8.5;
    emberPos[i * 3 + 2] = (Math.random() - 0.5) * 5.0;
    emberSpd[i] = 0.08 + Math.random() * 0.18;
    emberPhase[i] = Math.random() * Math.PI * 2;
  }
  const emberGeo = new THREE.BufferGeometry();
  emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
  emberGeo.setAttribute('aSpeed', new THREE.BufferAttribute(emberSpd, 1));
  emberGeo.setAttribute('aPhase', new THREE.BufferAttribute(emberPhase, 1));

  const emberUniforms = {
    uTime: { value: 0.0 },
    uPixelRatio: { value: dpr },
    uBaseSize: { value: 0.22 },
    uMap: { value: makeMoteTexture() },
    uOpacity: { value: 0.54 }
  };
  const emberMat = new THREE.ShaderMaterial({
    vertexShader: EMBER_VERT,
    fragmentShader: EMBER_FRAG,
    uniforms: emberUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const embers = new THREE.Points(emberGeo, emberMat);
  fgScene.add(embers);

  let viewW = 1280;
  let viewH = 720;

  // Layout sizing & accurate screen-space castle mapping
  function updateLayout() {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    viewW = w;
    viewH = h;
    const nextDpr = Math.min(window.devicePixelRatio || 1, 1.5);
    renderer.setPixelRatio(nextDpr);
    emberUniforms.uPixelRatio.value = nextDpr;
    renderer.setSize(w, h, false);
    uniforms.uRes.value.set(w, h);
    fgCamera.aspect = w / h;
    fgCamera.updateProjectionMatrix();

    // Citadel texture aspect = 688 / 756 ≈ 0.91
    const texAspect = 688 / 756;
    const viewAspect = w / h;
    if (w > 960) {
      const scaleY = 0.92;
      const scaleX = (scaleY * texAspect) / viewAspect;
      uniforms.uCastleCenter.value.set(0.70, 0.545);
      uniforms.uCastleScale.value.set(scaleX, scaleY);
    } else {
      const scaleY = 0.70;
      const scaleX = (scaleY * texAspect) / viewAspect;
      uniforms.uCastleCenter.value.set(0.50, 0.57);
      uniforms.uCastleScale.value.set(scaleX, scaleY);
    }
  }
  updateLayout();
  window.addEventListener('resize', updateLayout);

  /* =========================================================
   * INTERACTIVE LANDMARK HOTSPOTS (DIRTY-CHECKED translate3d)
   * ========================================================= */
  const floorMap = new Map(floorsData.map(f => [f.floor, f]));
  const landmarks = [
    { floor: 100, u: 0.492, v: 0.885, ruby: true },
    { floor: 75,  u: 0.395, v: 0.715, ruby: false },
    { floor: 50,  u: 0.655, v: 0.565, ruby: false },
    { floor: 22,  u: 0.315, v: 0.465, ruby: false },
    { floor: 1,   u: 0.255, v: 0.355, ruby: false }
  ];

  const hotspotLayer = document.getElementById('castle-hotspots');
  const hotspotEls = [];
  if (hotspotLayer) {
    hotspotLayer.innerHTML = '';
    for (const lm of landmarks) {
      const info = floorMap.get(lm.floor);
      if (!info) continue;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `castle-pin ${lm.ruby ? 'ruby' : ''}`;
      btn.dataset.floor = lm.floor;
      btn.style.left = '0px';
      btn.style.top = '0px';
      btn.style.willChange = 'transform';
      btn.setAttribute('aria-label', `Floor ${lm.floor} — ${info.name}`);
      btn.innerHTML = `<span class="pin-dot"></span><span class="pin-label">F${String(lm.floor).padStart(3, '0')}</span>`;
      btn.addEventListener('mouseenter', () => { if (onHoverFloor) onHoverFloor(info); });
      btn.addEventListener('click', () => { if (onSelectFloor) onSelectFloor(info); });
      hotspotLayer.appendChild(btn);
      hotspotEls.push({ el: btn, lm, lastX: NaN, lastY: NaN });
    }
  }

  /* =========================================================
   * TIME-OF-DAY HOROLOGY CONTROLS (Dawn / Day / Dusk / Night / Live)
   * ========================================================= */
  function setTimeMode(mode) {
    const resolved = mode === 'live' ? getLivePhaseFromClock() : mode;
    if (TIME_MODES[resolved]) {
      targetPreset = TIME_MODES[resolved];
      if (onTimeChange) onTimeChange(mode, resolved);
    }
  }

  document.querySelectorAll('.time-btn[data-time]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.time-btn[data-time]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      setTimeMode(btn.dataset.time);
    });
  });

  // Mouse parallax tracking
  const targetMouse = new THREE.Vector2(0, 0);
  const currentMouse = new THREE.Vector2(0, 0);
  window.addEventListener('pointermove', (e) => {
    targetMouse.x = (e.clientX / window.innerWidth - 0.5) * 2.0;
    targetMouse.y = (0.5 - e.clientY / window.innerHeight) * 2.0;
  }, { passive: true });

  // Pause RAF completely when Hero scrolls off-screen or tab is hidden (0% idle CPU/GPU)
  let heroInView = true;
  let tabHidden = document.hidden;
  let rafId = 0;

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clock = new THREE.Clock();
  const tmpV2 = new THREE.Vector2();
  const tmpV3 = new THREE.Vector3();

  renderer.autoClear = false;

  function animate() {
    rafId = 0;
    if (!heroInView || tabHidden) return;
    rafId = requestAnimationFrame(animate);

    const dt = Math.min(clock.getDelta(), 0.05);
    const elapsed = clock.getElapsedTime();
    const animTime = reducedMotion ? 0 : elapsed;
    uniforms.uTime.value = animTime;
    emberUniforms.uTime.value = animTime;

    // Smooth inertia mouse parallax
    currentMouse.lerp(reducedMotion ? tmpV2.set(0, 0) : targetMouse, 0.045);
    uniforms.uMouse.value.copy(currentMouse);

    // Smooth 1.8s physical atmosphere interpolation between Dawn / Day / Dusk / Night
    const k = Math.min(1.0, dt * 2.4);
    uniforms.uSunPos.value.lerp(tmpV2.set(...targetPreset.sunPos), k);
    uniforms.uSkyTop.value.lerp(tmpV3.set(...targetPreset.skyTop), k);
    uniforms.uSkyMid.value.lerp(tmpV3.set(...targetPreset.skyMid), k);
    uniforms.uSkyHor.value.lerp(tmpV3.set(...targetPreset.skyHor), k);
    uniforms.uSunCol.value.lerp(tmpV3.set(...targetPreset.sunCol), k);
    uniforms.uCloudLit.value.lerp(tmpV3.set(...targetPreset.cloudLit), k);
    uniforms.uCloudShd.value.lerp(tmpV3.set(...targetPreset.cloudShd), k);
    uniforms.uCastleTint.value.lerp(tmpV3.set(...targetPreset.castleTint), k);
    uniforms.uCastleShadow.value.lerp(tmpV3.set(...targetPreset.castleShadow), k);
    uniforms.uNightFactor.value += (targetPreset.nightFactor - uniforms.uNightFactor.value) * k;
    uniforms.uGodRayStrength.value += (targetPreset.godRayStrength - uniforms.uGodRayStrength.value) * k;
    uniforms.uExposure.value += (targetPreset.exposure - uniforms.uExposure.value) * k;

    // Smooth foreground camera inertia (ember motion runs 100% on GPU!)
    if (!reducedMotion) {
      fgCamera.position.x += (currentMouse.x * 0.45 - fgCamera.position.x) * 0.05;
      fgCamera.position.y += (currentMouse.y * 0.25 - fgCamera.position.y) * 0.05;
      fgCamera.lookAt(0, 0, 0);
    }

    // Dirty-checked compositor-only translate3d updates for interactive landmark pins (0 layout!)
    if (hotspotEls.length > 0 && viewW > 960) {
      const cCenter = uniforms.uCastleCenter.value;
      const cScale = uniforms.uCastleScale.value;
      const floatY = reducedMotion ? 0 : Math.sin(elapsed * 0.72) * 0.0065;
      for (let i = 0; i < hotspotEls.length; i++) {
        const item = hotspotEls[i];
        const px = cCenter.x + (item.lm.u - 0.5 + currentMouse.x * 0.042) * cScale.x;
        const py = cCenter.y + (item.lm.v - 0.5 + currentMouse.y * 0.042 - floatY) * cScale.y;
        const rx = Math.round(px * viewW * 2) * 0.5;
        const ry = Math.round((1 - py) * viewH * 2) * 0.5;
        if (rx !== item.lastX || ry !== item.lastY) {
          item.lastX = rx;
          item.lastY = ry;
          item.el.style.transform = `translate3d(${rx}px, ${ry}px, 0) translate(-50%, -50%)`;
        }
      }
    }

    renderer.clear();
    renderer.render(bgScene, bgCamera);
    renderer.clearDepth();
    renderer.render(fgScene, fgCamera);
  }

  function syncLoopState() {
    if (heroInView && !tabHidden) {
      if (!rafId) {
        clock.getDelta();
        rafId = requestAnimationFrame(animate);
      }
    } else if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  const heroEl = document.querySelector('.hero');
  if (heroEl) {
    new IntersectionObserver((entries) => {
      heroInView = entries[0].isIntersecting;
      syncLoopState();
    }, { threshold: 0.02 }).observe(heroEl);
  }
  document.addEventListener('visibilitychange', () => {
    tabHidden = document.hidden;
    syncLoopState();
  });

  syncLoopState();

  return (floorNum) => {
    for (const item of hotspotEls) {
      item.el.classList.toggle('active', item.lm.floor === floorNum);
    }
  };
}
