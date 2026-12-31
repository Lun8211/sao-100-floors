/**
 * Floor 27 「龍眠溪谷與隆貝爾」 — snow-night wet cobblestone PBR, roof snow,
 * deep-orange warm windows, twilight atmosphere, Aincrad upper-floor steel-truss
 * canopy, fixed warm PointLight pool and protagonist rim/fill light.
 *
 * Standalone ES module. Three.js is injected (THREE argument / ctx.THREE) so the
 * module follows floor-027's importmap bare specifier 'three'
 * (-> ../floor-041/three.module.min.js) without importing it itself.
 *
 * Benchmark alignment (VISUAL_BENCHMARK_SPEC.md):
 * - §2 / §9.2 守燈廊 terrain: MeshStandardMaterial + onBeforeCompile (no clearcoat),
 *   base roughness 0.86, metalness 0.04, envMapIntensity 0.82; dark charcoal blue-grey
 *   stone mix(vec3(0.145,0.168,0.214), vec3(0.222,0.242,0.288)), crevice vec3(0.068,0.082,0.112);
 *   height-blended crevice snow (f090HeightLerpSnow), wet rim vec3(0.76,0.80,0.88);
 *   thin-ice glaze roughness mix(0.27, 0.15, clamp(warmLamp*1.45, 0, 1)) on bare stone tops;
 *   crevice/patch snow roughness >= 0.88 (snow 0.82–0.93); glaze metalness +0.075;
 *   zero-extra-draw-call warm lamp pool + crown specular + anisotropic streak;
 *   snow SSS vec3(0.048,0.062,0.088), snow sparkle (hash > 0.90, pow 42, 14–26 m fade).
 * - §3.2 deep orange window glow mix(vec3(0.86,0.14,0.008), vec3(1.10,0.27,0.022)).
 * - §3.3 fixed PointLight pool: 4 × PointLight(0xff8424, 0, 24, 1.58), always visible.
 * - §9.4 hero rim: material emissive 0x2b5588 × .38 + PointLight(0xaaddff, 1.5, 5) at (0,1.7,-1.4).
 * - All textures are procedural canvases generated at runtime (512², no image files).
 */

export const F027_PALETTE = Object.freeze({
  starfireAmber: 0xf0a854,
  stratosphereIndigo: 0x16233b,
  coldSteelDark: 0x2d3542,
  coldSteelSilver: 0xc8d4e0,
  frostIceBlue: 0xa8cce0,
  poolLight: 0xffb060,
  windowDeepOrange: 0xdb2402,
  rimCool: 0xaaddff,
  rimEmissive: 0x2b5588,
  heroFill: 0xffe2b8,
});

/** 守燈廊 evening (暮色) phase, world-data.js TIME_PHASES.evening. */
export const F027_EVENING = Object.freeze({
  sunDir: [-0.64, 0.34, 0.69], sunColor: 0xb2ccff, sunIntensity: 1.28,
  hemiSky: 0x335596, hemiGround: 0x3c2922, hemiIntensity: 0.76,
  skyZenith: 0x070e22, skyHorizon: 0x1d315c, skyGlow: 0x744c58,
  fogColor: 0x162647, lanternGlow: 1.92, environmentIntensity: 0.52,
});

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a || 1e-6), 0, 1); return t * t * (3 - 2 * t); };

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash2(ix, iy, seed) {
  let h = Math.imul(ix | 0, 374761393) ^ Math.imul(iy | 0, 668265263) ^ Math.imul(seed | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const wrapi = (i, p) => ((i % p) + p) % p;

/** Tileable value noise, period p lattice cells. */
export function tileNoise(x, y, p, seed = 1) {
  const ix = Math.floor(x), iy = Math.floor(y);
  let fx = x - ix, fy = y - iy;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const x0 = wrapi(ix, p), x1 = wrapi(ix + 1, p), y0 = wrapi(iy, p), y1 = wrapi(iy + 1, p);
  const a = hash2(x0, y0, seed), b = hash2(x1, y0, seed), c = hash2(x0, y1, seed), d = hash2(x1, y1, seed);
  return lerp(lerp(a, b, fx), lerp(c, d, fx), fy);
}
export function tileFbm(x, y, p, octaves = 4, seed = 1) {
  let sum = 0, amp = 0.5, norm = 0, pp = p, xx = x, yy = y;
  for (let o = 0; o < octaves; o++) {
    sum += tileNoise(xx, yy, pp, seed + o * 17) * amp;
    norm += amp; amp *= 0.5; pp *= 2; xx *= 2; yy *= 2;
  }
  return sum / norm;
}

/** JS mirror of the GLSL height blend used for crevice snow (spec §2.2). */
export function heightLerpSnow(stoneH, snowDepth, contrast) {
  const h = clamp(stoneH, 0, 1);
  const d = snowDepth * (1 + contrast * 2) - contrast;
  return clamp((d - h) / Math.max(contrast, 0.001) + 0.5, 0, 1);
}

/* Running-bond rounded cobble courses (錯縫圓角石塊). */
function cobbleField(u, v, seed) {
  const rows = 8, cols = 8;
  const warp = (tileFbm(u * 3, v * 3, 3, 3, seed + 2) - 0.5) * 0.035;
  const vv = v + warp, uu = u + (tileFbm(u * 4 + 5, v * 4, 4, 2, seed + 4) - 0.5) * 0.03;
  const ry = vv * rows;
  const row = Math.floor(ry);
  const fy = ry - row;
  const offset = (wrapi(row, rows) % 2) * 0.5;
  const rx = uu * cols + offset;
  const col = Math.floor(rx);
  const fx = rx - col;
  const hsh = hash2(wrapi(col, cols), wrapi(row, rows), seed);
  const hx = 0.5 - 0.11, hy = 0.5 - 0.13, rad = 0.2;
  const qx = Math.abs(fx - 0.5) - hx + rad, qy = Math.abs(fy - 0.5) - hy + rad;
  const sdf = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rad;
  const stone = 1 - smooth(-0.07, 0.015, sdf);
  const crown = smooth(-0.30, -0.08, -sdf);
  const bevel = smooth(-0.16, -0.02, sdf);
  const grain = tileFbm(u * 48, v * 48, 48, 3, seed + 5) - 0.5;
  const height = clamp(0.12 + stone * (0.62 + 0.12 * crown) - bevel * 0.08 + grain * 0.06 * stone + (hsh - 0.5) * 0.06 * stone, 0, 1);
  return { stone, crown, height, hsh };
}

/** Generate the wet snow cobblestone PBR set (procedural canvases). */
export function generateSnowCobbleCanvases({ size = 512, seed = 27027, snowAmount = 1 } = {}) {
  if (typeof document === 'undefined') throw new Error('snow-cobble-pbr: procedural textures need a DOM canvas');
  size = clamp(size | 0, 64, 1024);
  const n = size * size;
  const height = new Float32Array(n), stoneM = new Float32Array(n), crownM = new Float32Array(n);
  const tone = new Float32Array(n), snow = new Float32Array(n);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size, i = y * size + x;
      const c = cobbleField(u, v, seed);
      height[i] = c.height; stoneM[i] = c.stone; crownM[i] = c.crown; tone[i] = c.hsh;
    }
  }
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size, i = y * size + x;
      const drift = tileFbm(u * 3, v * 3, 3, 4, seed + 21);
      const snowPatch = smooth(0.52, 0.70, drift);
      const grooveFill = (1 - stoneM[i]) * snowPatch * 0.34;
      const creviceDepth = 0.08 + snowPatch * 0.16 + grooveFill + (1 - stoneM[i]) * 0.10;
      snow[i] = clamp(heightLerpSnow(height[i], creviceDepth * snowAmount + snowPatch * 0.35 * snowAmount, 0.18), 0, 1);
    }
  }
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = size; return c; };
  const albedo = mk(), hCanvas = mk(), normal = mk(), rough = mk(), ao = mk();
  const ia = albedo.getContext('2d').createImageData(size, size);
  const ih = hCanvas.getContext('2d').createImageData(size, size);
  const inn = normal.getContext('2d').createImageData(size, size);
  const ir = rough.getContext('2d').createImageData(size, size);
  const io = ao.getContext('2d').createImageData(size, size);
  const H = (x, y) => height[wrapi(y, size) * size + wrapi(x, size)];
  const nStrength = (size / 512) * 4.6;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size, i = y * size + x, o = i * 4;
      const s = snow[i], st = stoneM[i], t = tone[i];
      const fine = tileFbm(u * 64, v * 64, 64, 2, seed + 41);
      let r = lerp(0.145, 0.222, t), g = lerp(0.168, 0.242, t), b = lerp(0.214, 0.288, t);
      const lj = 1 + (t - 0.5) * 0.28 + (fine - 0.5) * 0.08;
      r *= lj; g *= lj; b *= lj;
      const cr = 1 - st;
      r = lerp(r, 0.068, cr); g = lerp(g, 0.082, cr); b = lerp(b, 0.112, cr);
      const ridge = tileFbm(u * 9, v * 9, 9, 3, seed + 27);
      r = lerp(r, lerp(0.68, 0.95, ridge), s); g = lerp(g, lerp(0.76, 0.97, ridge), s); b = lerp(b, lerp(0.88, 1.0, ridge), s);
      const rim = smooth(0.05, 0.35, s) * (1 - smooth(0.55, 0.9, s));
      r *= lerp(1, 0.76, rim * 0.36); g *= lerp(1, 0.80, rim * 0.36); b *= lerp(1, 0.88, rim * 0.36);
      ia.data[o] = clamp(r, 0, 1) * 255; ia.data[o + 1] = clamp(g, 0, 1) * 255; ia.data[o + 2] = clamp(b, 0, 1) * 255; ia.data[o + 3] = 255;

      const hv = clamp(height[i], 0, 1) * 255;
      ih.data[o] = ih.data[o + 1] = ih.data[o + 2] = hv; ih.data[o + 3] = 255;

      const dx = (H(x + 1, y - 1) + 2 * H(x + 1, y) + H(x + 1, y + 1)) - (H(x - 1, y - 1) + 2 * H(x - 1, y) + H(x - 1, y + 1));
      const dy = (H(x - 1, y + 1) + 2 * H(x, y + 1) + H(x + 1, y + 1)) - (H(x - 1, y - 1) + 2 * H(x, y - 1) + H(x + 1, y - 1));
      let nx = -dx * nStrength * (1 - s * 0.65), ny = -dy * nStrength * (1 - s * 0.65), nz = 1;
      const len = Math.hypot(nx, ny, nz); nx /= len; ny /= len; nz /= len;
      inn.data[o] = (nx * 0.5 + 0.5) * 255; inn.data[o + 1] = (ny * 0.5 + 0.5) * 255; inn.data[o + 2] = (nz * 0.5 + 0.5) * 255; inn.data[o + 3] = 255;

      const stoneRough = 0.46 + fine * 0.22;
      const glaze = smooth(0.32, 0.72, st * (0.65 + 0.35 * crownM[i])) * (1 - smooth(0.08, 0.38, s));
      let rv = lerp(stoneRough, 0.27, glaze);
      rv = lerp(rv, Math.max(0.78 + fine * 0.088, 0.88), smooth(0.08, 0.38, s));
      rv = clamp(rv, 0.14, 0.94) * 255;
      ir.data[o] = ir.data[o + 1] = ir.data[o + 2] = rv; ir.data[o + 3] = 255;

      const av = clamp(lerp(1 - cr * 0.5, 0.84, s * 0.5), 0.6, 1) * 255;
      io.data[o] = io.data[o + 1] = io.data[o + 2] = av; io.data[o + 3] = 255;
    }
  }
  albedo.getContext('2d').putImageData(ia, 0, 0);
  hCanvas.getContext('2d').putImageData(ih, 0, 0);
  normal.getContext('2d').putImageData(inn, 0, 0);
  rough.getContext('2d').putImageData(ir, 0, 0);
  ao.getContext('2d').putImageData(io, 0, 0);
  return { albedo, height: hCanvas, normal, roughness: rough, ao, snowMask: snow, size };
}

function canvasTexture(THREE, canvas, { srgb = false, repeat = 1, anisotropy = 8 } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = anisotropy;
  t.needsUpdate = true;
  return t;
}

export const MAX_LAMP_UNIFORMS = 8;

const COBBLE_PARS = [
  'varying vec3 vF027WP;',
  'varying vec3 vF027WN;',
  'uniform sampler2D uF027Height;',
  'uniform float uF027TexScale;',
  'uniform float uF027SnowAmount;',
  'uniform float uF027Time;',
  'uniform vec4 uF027Lamps[' + MAX_LAMP_UNIFORMS + '];',
  'uniform float uF027LampGain;',
  'float f027HeightLerpSnow(float stoneH, float snowDepth, float contrast) {',
  '  float h = clamp(stoneH, 0.0, 1.0);',
  '  float d = snowDepth * (1.0 + contrast * 2.0) - contrast;',
  '  return clamp((d - h) / max(contrast, 0.001) + 0.5, 0.0, 1.0);',
  '}',
  'float f027Hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
  'float f027Noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);',
  '  return mix(mix(f027Hash(i), f027Hash(i + vec2(1.0, 0.0)), f.x), mix(f027Hash(i + vec2(0.0, 1.0)), f027Hash(i + vec2(1.0, 1.0)), f.x), f.y); }',
  'uniform float uF027HeightInvert;',
  'float f027StoneH() {',
  '  vec2 w = vF027WP.xz;',
  '  vec2 warp = vec2(f027Noise(w * 0.055 + 1.3), f027Noise(w * 0.055 + 9.7)) - 0.5;',
  '  vec2 warp2 = vec2(f027Noise(w * 0.16 + 4.1), f027Noise(w * 0.16 + 15.3)) - 0.5;',
  '  vec2 uv1 = (w + warp * 2.1 + warp2 * 0.65) * uF027TexScale;',
  '  vec2 uv2 = (mat2(0.76, -0.65, 0.65, 0.76) * (w * 0.64) + warp * 1.4) * uF027TexScale;',
  '  float blend = smoothstep(0.22, 0.78, f027Noise(w * 0.09 + 4.2));',
  '  float h1 = texture2D(uF027Height, uv1).r;',
  '  float h2 = texture2D(uF027Height, uv2).r;',
  '  float h = mix(0.42, mix(h1, h2, blend * 0.55), 0.72);',
  '  return mix(h, 1.0 - h, uF027HeightInvert);',
  '}',
  'float f027SnowPatch() { return smoothstep(0.42, 0.72, f027Noise(vF027WP.xz * 0.14 + 3.0) * 0.65 + f027Noise(vF027WP.xz * 0.42 + 11.7) * 0.35); }',
  'float f027Fbm2(vec2 p) { return f027Noise(p) * 0.58 + f027Noise(p * 2.17 + 7.3) * 0.28 + f027Noise(p * 4.43 + 19.1) * 0.14; }',
  'float f027SegDist(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-4), 0.0, 1.0); return length(pa - ba * h); }',
  'float f027TownMask() {',
  '  vec2 p = vF027WP.xz;',
  '  float m = 0.0;',
  '  m = max(m, 1.0 - smoothstep(10.5, 19.5, length(p - vec2(0.0, 20.0))));',
  '  m = max(m, 1.0 - smoothstep(6.5, 13.5, length(p - vec2(34.0, 30.0))));',
  '  m = max(m, 1.0 - smoothstep(6.5, 13.0, length(p - vec2(50.0, -26.0))));',
  '  m = max(m, 1.0 - smoothstep(7.5, 14.5, length(p - vec2(14.0, -30.0))));',
  '  m = max(m, 1.0 - smoothstep(2.6, 5.2, f027SegDist(p, vec2(0.0, 20.0), vec2(34.0, 30.0))));',
  '  m = max(m, 1.0 - smoothstep(2.4, 5.0, f027SegDist(p, vec2(0.0, 20.0), vec2(6.0, 1.0))));',
  '  m = max(m, 1.0 - smoothstep(2.4, 5.0, f027SegDist(p, vec2(6.0, 1.0), vec2(14.0, -30.0))));',
  '  m = max(m, 1.0 - smoothstep(2.4, 5.0, f027SegDist(p, vec2(14.0, -30.0), vec2(50.0, -26.0))));',
  '  m = max(m, 1.0 - smoothstep(2.4, 4.8, f027SegDist(p, vec2(34.0, 30.0), vec2(74.0, 22.0))));',
  '  float corr = (1.0 - smoothstep(5.4, 7.6, abs(p.y))) * smoothstep(113.0, 118.0, p.x) * (1.0 - smoothstep(145.0, 150.0, p.x));',
  '  m = max(m, corr * 0.85);',
  '  m = max(m, (1.0 - smoothstep(17.0, 23.0, length(p - vec2(174.0, 0.0)))) * 0.72);',
  '  return clamp(m, 0.0, 1.0);',
  '}',
  'float f027SnowMask() {',
  '  float h = f027StoneH();',
  '  float snowPatch = f027SnowPatch();',
  '  float crevice = 1.0 - smoothstep(0.30, 0.62, h);',
  '  float depth = (0.08 + snowPatch * 0.16 + crevice * snowPatch * 0.34 + crevice * 0.10 + snowPatch * 0.35) * uF027SnowAmount;',
  '  return f027HeightLerpSnow(h, depth, 0.18);',
  '}',
  'float f027WarmLamp(out vec2 lampDir, out float gradConf) {',
  '  float sum = 0.0; vec2 grad = vec2(0.0);',
  '  for (int i = 0; i < ' + MAX_LAMP_UNIFORMS + '; i++) {',
  '    vec4 L = uF027Lamps[i];',
  '    vec2 d = L.xy - vF027WP.xz;',
  '    float dist = length(d);',
  '    float r = max(L.w, 0.01);',
  '    float t = clamp(1.0 - dist / r, 0.0, 1.0);',
  '    float att = t * t * (3.0 - 2.0 * t);',
  '    float k = L.z * att * step(0.001, L.w);',
  '    sum += k;',
  '    grad += (d / max(dist, 0.001)) * k * smoothstep(0.0, 1.8, dist);',
  '  }',
  '  gradConf = clamp(length(grad) * 1.15, 0.0, 1.0);',
  '  lampDir = grad / max(length(grad), 1e-4);',
  '  return clamp(sum, 0.0, 1.25);',
  '}',
  'float f027GlazeMask() {',
  '  float h = f027StoneH();',
  '  float stMask = smoothstep(0.32, 0.66, h);',
  '  float snowDry = smoothstep(0.10, 0.42, f027SnowMask());',
  '  float topPolish = smoothstep(0.34, 0.74, stMask * (0.65 + 0.35 * h)) * (1.0 - snowDry);',
  '  return topPolish * 0.72 * f027TownMask();',
  '}',
].join('\n');

/**
 * Wet snow cobblestone material — 守燈廊 terrain technique on MeshStandardMaterial.
 * lamps: [{ x, z, intensity (0..1), radius }] drive the zero-draw-call warm reflection.
 */
export function createSnowCobbleMaterial(THREE, opts = {}) {
  const {
    repeat = 1, size = 512, seed = 27027, snowAmount = 1, texScale = 0.25,
    lamps = [], lampGain = 1, canvases = null,
  } = opts;
  const cv = canvases || generateSnowCobbleCanvases({ size, seed, snowAmount });
  const map = canvasTexture(THREE, cv.albedo, { srgb: true, repeat });
  const normalMap = canvasTexture(THREE, cv.normal, { repeat });
  const roughnessMap = canvasTexture(THREE, cv.roughness, { repeat });
  const aoMap = canvasTexture(THREE, cv.ao, { repeat });
  const heightMap = canvasTexture(THREE, cv.height, { repeat });
  const mat = new THREE.MeshStandardMaterial({
    map, normalMap, roughnessMap, aoMap,
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughness: 0.86,
    metalness: 0.04,
    envMapIntensity: 0.82,
    aoMapIntensity: 0.85,
  });
  mat.name = 'f027_snow_wet_cobble';
  const lampArr = [];
  for (let i = 0; i < MAX_LAMP_UNIFORMS; i++) lampArr.push(new THREE.Vector4(0, 0, 0, 0));
  const uniforms = {
    uF027Height: { value: heightMap },
    uF027TexScale: { value: texScale * repeat },
    uF027SnowAmount: { value: snowAmount },
    uF027Time: { value: 0 },
    uF027Lamps: { value: lampArr },
    uF027LampGain: { value: lampGain },
    uF027HeightInvert: { value: 0 },
  };
  mat.userData.f027Uniforms = uniforms;
  mat.userData.f027Textures = { map, normalMap, roughnessMap, aoMap, heightMap };
  mat.userData.f027Canvases = cv;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vF027WP;\nvarying vec3 vF027WN;')
      .replace('#include <project_vertex>', [
        '#include <project_vertex>',
        '{ vec4 f027P = vec4(transformed, 1.0); vec3 f027N = objectNormal;',
        '#ifdef USE_INSTANCING',
        '  f027P = instanceMatrix * f027P; f027N = mat3(instanceMatrix) * f027N;',
        '#endif',
        '  vF027WP = (modelMatrix * f027P).xyz;',
        '  vF027WN = normalize(mat3(modelMatrix) * f027N); }',
      ].join('\n'));
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + COBBLE_PARS)
      .replace('#include <map_fragment>', [
        '#include <map_fragment>',
        'float f027Town = f027TownMask();',
        'float f027Snow = f027SnowMask();',
        'float f027SnowAmt = clamp(uF027SnowAmount, 0.0, 1.0);',
        'vec3 f027Wn = normalize(vF027WN);',
        'float f027Slope = 1.0 - clamp(f027Wn.y, 0.0, 1.0);',
        'float f027Macro = f027Fbm2(vF027WP.xz * 0.045 + 2.1);',
        'float f027Drift = f027Fbm2(vF027WP.xz * 0.19 + vec2(f027Macro * 2.2, -f027Macro * 1.4));',
        'float f027Fine = f027Noise(vF027WP.xz * 1.7 + 9.4);',
        // Break up plaza/street tile repetition with warped dual-scale stone tint, weathering & radial plaza rings
        'vec2 f027PlazaRel = vF027WP.xz - vec2(0.0, 20.0);',
        'float f027PlazaR = length(f027PlazaRel);',
        'float f027Weather = f027Fbm2(vF027WP.xz * 0.08 + 5.7);',
        'float f027Warp = (f027Fbm2(vF027WP.xz * 0.22 + 13.1) - 0.5) * 1.15;',
        'float f027DualMap = f027Noise(vF027WP.xz * 0.38 + f027Warp);',
        'vec3 f027SlateVar = mix(vec3(0.27, 0.31, 0.37), vec3(0.42, 0.44, 0.48), f027Weather * 0.68 + f027DualMap * 0.32);',
        'vec3 f027CobbleTone = mix(f027SlateVar, diffuseColor.rgb, 0.22);',
        // Concentric stone paving rings inside Ronbaru Plaza curb (r < 9.6 m)
        'float f027InPlaza = 1.0 - smoothstep(9.0, 9.8, f027PlazaR);',
        'float f027RingSeam = smoothstep(0.90, 0.98, abs(sin(f027PlazaR * 2.15 + f027Warp * 0.12)));',
        'float f027Ang = atan(f027PlazaRel.y, f027PlazaRel.x);',
        'float f027RadSeam = smoothstep(0.94, 0.99, abs(sin(f027Ang * 12.0 + floor(f027PlazaR * 0.68) * 1.1)));',
        'float f027PlazaStone = mix(0.96, 0.78, max(f027RingSeam, f027RadSeam * 0.6));',
        'f027CobbleTone = mix(f027CobbleTone, f027CobbleTone * f027PlazaStone * vec3(1.06, 1.04, 1.0), f027InPlaza * 0.65);',
        // Soft irregular wind-blown snow drifts across plaza curb, foreground apron & street borders
        'float f027CurbDrift = smoothstep(7.0, 9.6, f027PlazaR) * (1.0 - smoothstep(9.6, 12.2, f027PlazaR)) * smoothstep(0.24, 0.64, f027Macro);',
        'float f027FgDrift = smoothstep(0.38, 0.70, f027Fbm2(vF027WP.xz * 0.12 + vec2(f027Warp * 1.8, 3.8))) * smoothstep(9.5, 24.0, f027PlazaR);',
        'float f027EdgeDrift = (1.0 - smoothstep(0.18, 0.78, f027Town)) * smoothstep(0.28, 0.64, f027Drift);',
        'float f027WetRim = smoothstep(0.05, 0.35, f027Snow) * (1.0 - smoothstep(0.55, 0.90, f027Snow));',
        'float f027CobbleSnowMix = clamp((f027Snow * 0.50 + f027CurbDrift * 0.84 + f027FgDrift * 0.82 + f027EdgeDrift * 0.72) * f027SnowAmt, 0.0, 0.94);',
        'f027CobbleTone = mix(f027CobbleTone, vec3(0.75, 0.82, 0.89), f027CobbleSnowMix);',
        'f027CobbleTone *= mix(vec3(1.0), vec3(0.88, 0.92, 0.96), f027WetRim * 0.18);',
        // Wilderness alpine snowfield & stratified cool slate rock on slopes / clear-mode meadow rock
        'vec3 f027AlpineSnow = mix(vec3(0.64, 0.73, 0.83), vec3(0.82, 0.87, 0.93), f027Drift * 0.68 + f027Fine * 0.32);',
        'float f027Strata = 0.5 + 0.5 * sin(vF027WP.y * 2.6 + f027Macro * 6.0);',
        'vec3 f027RockCol = mix(vec3(0.20, 0.25, 0.31), vec3(0.34, 0.40, 0.47), f027Strata * 0.55 + f027Drift * 0.45);',
        'vec3 f027ClearMeadow = mix(vec3(0.20, 0.29, 0.24), vec3(0.34, 0.41, 0.33), f027Drift * 0.75 + f027Fine * 0.25);',
        'vec3 f027WildBase = mix(f027ClearMeadow, f027AlpineSnow, f027SnowAmt);',
        'float f027RockMask = smoothstep(0.16, 0.42, f027Slope + (f027Macro - 0.5) * 0.14);',
        'vec3 f027WildCol = mix(f027WildBase, f027RockCol, f027RockMask * (0.82 - f027SnowAmt * 0.22));',
        // Damp darkened riverbank pebbles along the creek
        'float f027CreekZ = sin(vF027WP.x * 0.032) * 5.2 + cos(vF027WP.x * 0.015) * 2.1;',
        'float f027Bank = (1.0 - smoothstep(2.8, 6.2, abs(vF027WP.z - f027CreekZ))) * step(-42.0, vF027WP.x) * step(vF027WP.x, 114.0);',
        'f027WildCol = mix(f027WildCol, vec3(0.20, 0.26, 0.31), f027Bank * 0.62);',
        'float f027SnowDry = mix(f027SnowAmt * (1.0 - f027RockMask * 0.75), smoothstep(0.10, 0.40, f027Snow) * f027SnowAmt, f027Town);',
        'diffuseColor.rgb = mix(f027WildCol, f027CobbleTone, f027Town);',
        // Noise-warped feathering of terrain outer rim into outer-snow-skirt (eliminates rectangular border)
        'float f027EdgeJit = (f027Fbm2(vF027WP.xz * 0.04 + 2.7) - 0.5) * 16.0;',
        'float f027OuterEdge = max(smoothstep(176.0, 206.0, vF027WP.x + f027EdgeJit), smoothstep(-20.0, -46.0, vF027WP.x + f027EdgeJit));',
        'f027OuterEdge = max(f027OuterEdge, smoothstep(40.0, 66.0, abs(vF027WP.z) + f027EdgeJit * 0.85));',
        'vec3 f027SkirtMatch = mix(vec3(0.30, 0.39, 0.33), vec3(0.73, 0.80, 0.88), f027SnowAmt);',
        'diffuseColor.rgb = mix(diffuseColor.rgb, f027SkirtMatch, f027OuterEdge);',
      ].join('\n'))
      // Suppress tiled cobble normalMap outside town streets/plaza and under heavy snow drifts!
      .replace('#include <normal_fragment_maps>', [
        'vec3 f027BaseN = normal;',
        '#include <normal_fragment_maps>',
        '{',
        '  float f027TownN = f027TownMask();',
        '  float f027SnowN = clamp(uF027SnowAmount, 0.0, 1.0);',
        '  float f027PlazaRN = length(vF027WP.xz - vec2(0.0, 20.0));',
        '  float f027FgDriftN = smoothstep(0.38, 0.70, f027Fbm2(vF027WP.xz * 0.12 + vec2((f027Fbm2(vF027WP.xz * 0.22 + 13.1) - 0.5) * 2.07, 3.8))) * smoothstep(9.5, 24.0, f027PlazaRN);',
        '  float f027CobbleNormVis = f027TownN * (1.0 - f027SnowN * 0.52) * (1.0 - f027FgDriftN * f027SnowN * 0.85);',
        '  normal = normalize(mix(f027BaseN, normal, f027CobbleNormVis * 0.72));',
        '}',
      ].join('\n'))
      // Suppress tiled cobble aoMap crevices outside town streets/plaza so alpine snowfields are silky smooth!
      .replace('#include <aomap_fragment>', [
        'vec3 f027PreAo = reflectedLight.indirectDiffuse;',
        '#include <aomap_fragment>',
        '{',
        '  float f027AoMask = f027TownMask() * (1.0 - clamp(uF027SnowAmount, 0.0, 1.0) * 0.45);',
        '  reflectedLight.indirectDiffuse = mix(f027PreAo, reflectedLight.indirectDiffuse, f027AoMask);',
        '}',
      ].join('\n'))
      .replace('#include <roughnessmap_fragment>', [
        '#include <roughnessmap_fragment>',
        '{',
        '  vec2 f027LD; float f027GC;',
        '  float f027Town = f027TownMask();',
        '  float f027Lamp = f027WarmLamp(f027LD, f027GC) * f027Town;',
        '  float f027Glaze = f027GlazeMask();',
        '  float f027IceRough = mix(0.36, 0.24, clamp(f027Lamp * 0.9, 0.0, 1.0));',
        '  float f027WetBare = mix(0.42, 0.28, clamp(f027Lamp * 0.85, 0.0, 1.0));',
        '  float f027StoneRough = mix(f027WetBare, f027IceRough, f027Glaze);',
        '  float f027WildRough = mix(0.86, 0.76, smoothstep(0.15, 0.5, 1.0 - normalize(vF027WN).y));',
        '  float f027SnowBlend = mix(uF027SnowAmount * 0.8, smoothstep(0.08, 0.38, f027SnowMask()) * uF027SnowAmount, f027Town);',
        '  roughnessFactor = mix(mix(f027WildRough, f027StoneRough, f027Town), 0.90, clamp(f027SnowBlend, 0.0, 1.0));',
        '  roughnessFactor = clamp(roughnessFactor, 0.22, 0.96);',
        '}',
      ].join('\n'))
      .replace('#include <metalnessmap_fragment>', [
        '#include <metalnessmap_fragment>',
        'float f027SnowAmtM = clamp(uF027SnowAmount, 0.0, 1.0);',
        'metalnessFactor = mix(0.02, max(metalnessFactor, f027GlazeMask() * 0.06), f027TownMask());',
        'metalnessFactor = mix(metalnessFactor, 0.02, f027SnowAmtM * 0.65);',
      ].join('\n'))
      .replace('#include <emissivemap_fragment>', [
        '#include <emissivemap_fragment>',
        '{',
        '  vec2 f027LD; float f027GC;',
        '  float f027Town = f027TownMask();',
        '  float f027Lamp = f027WarmLamp(f027LD, f027GC) * uF027LampGain;',
        '  float f027Glaze = f027GlazeMask();',
        '  float f027SnowAmtE = clamp(uF027SnowAmount, 0.0, 1.0);',
        '  float f027SnowDry = mix(f027SnowAmtE * (1.0 - smoothstep(0.16, 0.42, 1.0 - normalize(vF027WN).y)), smoothstep(0.08, 0.38, f027SnowMask()) * f027SnowAmtE, f027Town);',
        '  vec3 f027Nw = normalize(vF027WN);',
        '  vec3 f027Vw = normalize(cameraPosition - vF027WP);',
        '  float f027CamDist = length(cameraPosition - vF027WP);',
        '  if (f027Lamp > 0.01) {',
        '    float lampComp = clamp(f027Lamp / (1.05 + f027Lamp * 0.72), 0.0, 1.0);',
        '    float lampSoft = pow(lampComp, 1.85);',
        '    vec3 warmAmberCol = mix(vec3(1.0, 0.56, 0.22), vec3(1.0, 0.78, 0.46), lampSoft * 0.55);',
        '    vec3 Lw = normalize(vec3(f027LD.x, 0.65, f027LD.y));',
        '    vec3 Hw = normalize(Lw + f027Vw);',
        '    float crownLambert = max(dot(f027Nw, Lw), 0.0);',
        '    float crownSpec = pow(max(dot(f027Nw, Hw), 0.0), 18.0);',
        '    float cobbleSheen = f027Glaze * pow(lampComp, 1.3) * (0.14 * crownLambert + 0.34 * crownSpec);',
        '    totalEmissiveRadiance += warmAmberCol * (lampSoft * 0.14 + cobbleSheen);',
        '  }',
        '  float snowSssVis = clamp(f027SnowDry, 0.0, 1.0) * clamp(dot(f027Nw, normalize(vec3(-0.64, 0.38, 0.66))) * 0.5 + 0.5, 0.0, 1.0);',
        '  totalEmissiveRadiance += vec3(0.055, 0.075, 0.115) * snowSssVis;',
        '  vec2 cell = floor(vF027WP.xz * 18.0);',
        '  float sh = f027Hash(cell);',
        '  vec3 Rs = reflect(-f027Vw, f027Nw);',
        '  float sparkDir = pow(max(dot(Rs, normalize(vec3(0.3, 0.8, 0.5))), 0.0), 38.0);',
        '  float sparkFade = 1.0 - smoothstep(14.0, 28.0, f027CamDist);',
        '  float twinkle = 0.6 + 0.4 * sin(uF027Time * 2.8 + sh * 50.0);',
        '  totalEmissiveRadiance += vec3(0.82, 0.92, 1.0) * 0.52 * step(0.92, sh) * sparkDir * sparkFade * clamp(f027SnowDry, 0.0, 1.0) * twinkle;',
        '}',
      ].join('\n'));
  };
  mat.customProgramCacheKey = () => 'f027-snow-wet-cobble-biome-v7';
  setCobbleLamps(mat, lamps);
  return mat;
}

/** Update warm lamp anchors used by the cobble reflection (max 8). */
export function setCobbleLamps(mat, lamps = []) {
  const u = mat && mat.userData && mat.userData.f027Uniforms;
  if (!u) return;
  const arr = u.uF027Lamps.value;
  for (let i = 0; i < MAX_LAMP_UNIFORMS; i++) {
    const l = lamps[i];
    if (!l) { arr[i].set(0, 0, 0, 0); continue; }
    const x = l.x ?? (Array.isArray(l) ? l[0] : 0);
    const z = l.z ?? (Array.isArray(l) ? l[2] ?? l[1] : 0);
    const intensity = l.intensity ?? 0.8;
    const radius = l.radius ?? l.r ?? 12.6;
    arr[i].set(x, z, intensity, radius);
  }
}

/** aoMap reads uv1 in three.js; copy uv -> uv1 when missing. */
export function ensureAoUv1(geometry) {
  if (geometry && geometry.attributes && geometry.attributes.uv && !geometry.attributes.uv1) {
    geometry.setAttribute('uv1', geometry.attributes.uv);
  }
  return geometry;
}

/* ---------------- Roof snow accumulation ---------------- */
export function generateRoofSnowCanvas({ size = 256, seed = 9027 } = {}) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size, i = (y * size + x) * 4;
    const wind = tileFbm(u * 5, v * 5, 5, 4, seed);
    const grain = tileFbm(u * 48, v * 48, 48, 2, seed + 7);
    const k = wind * 0.7 + grain * 0.3;
    img.data[i] = lerp(0.68, 0.95, k) * 255;
    img.data[i + 1] = lerp(0.76, 0.97, k) * 255;
    img.data[i + 2] = lerp(0.88, 1.0, k) * 255;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}

/**
 * Roof snow material: 守燈廊 top-normal frost accumulation. Snow colour
 * vec3(0.885,0.915,0.955), snow roughness -> 0.80, metalness -> 0.03.
 */
export function createRoofSnowMaterial(THREE, { base = null, coverage = 0.82, repeat = 3, threshold = 0.35 } = {}) {
  const snowTex = canvasTexture(THREE, generateRoofSnowCanvas(), { srgb: true, repeat });
  const mat = base && typeof base.clone === 'function'
    ? base.clone()
    : new THREE.MeshStandardMaterial({ color: 0x454e5d, roughness: 0.64, metalness: 0.10, envMapIntensity: 0.92 });
  mat.name = 'f027_roof_snow';
  const prev = mat.onBeforeCompile;
  const uniforms = { uF027RoofSnow: { value: snowTex }, uF027SnowCov: { value: coverage }, uF027SnowThr: { value: threshold } };
  mat.userData.f027RoofSnowUniforms = uniforms;
  mat.userData.f027Textures = { snowTex };
  mat.onBeforeCompile = function (shader, renderer) {
    if (typeof prev === 'function') prev.call(mat, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vF027RoofN;\nvarying vec3 vF027RoofP;')
      .replace('#include <project_vertex>', [
        '#include <project_vertex>',
        'vF027RoofN = normalize(mat3(modelMatrix) * objectNormal);',
        'vF027RoofP = (modelMatrix * vec4(transformed, 1.0)).xyz;',
      ].join('\n'));
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', [
        '#include <common>',
        'varying vec3 vF027RoofN;',
        'varying vec3 vF027RoofP;',
        'uniform sampler2D uF027RoofSnow;',
        'uniform float uF027SnowCov;',
        'uniform float uF027SnowThr;',
        'float f027RoofMask() {',
        '  vec3 wn = normalize(vF027RoofN);',
        '  float n = texture2D(uF027RoofSnow, vF027RoofP.xz * 0.11).r;',
        '  float patchNoise = (n - 0.85) * 1.2;',
        '  float up = smoothstep(uF027SnowThr, min(1.0, uF027SnowThr + 0.40), wn.y + patchNoise * 0.38);',
        '  return clamp(up * uF027SnowCov, 0.0, 0.90);',
        '}',
      ].join('\n'))
      .replace('#include <map_fragment>', [
        '#include <map_fragment>',
        'float f027Snow = f027RoofMask();',
        'vec3 f027SnowTex = texture2D(uF027RoofSnow, vF027RoofP.xz * 0.35).rgb;',
        'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.885, 0.915, 0.955) * f027SnowTex * 1.06, f027Snow);',
      ].join('\n'))
      .replace('#include <roughnessmap_fragment>', [
        '#include <roughnessmap_fragment>',
        'roughnessFactor = mix(roughnessFactor, 0.80, f027RoofMask());',
      ].join('\n'))
      .replace('#include <metalnessmap_fragment>', [
        '#include <metalnessmap_fragment>',
        'metalnessFactor = mix(metalnessFactor, 0.03, f027RoofMask() * 0.92);',
      ].join('\n'));
  };
  mat.customProgramCacheKey = () => 'f027-roof-snow-' + (base ? base.uuid : 'plain');
  mat.needsUpdate = true;
  return mat;
}

/** Optional geometric snow cap: copy of a roof mesh lifted by thickness. */
export function createRoofSnowCap(THREE, roofMesh, { thickness = 0.08, material = null } = {}) {
  if (!roofMesh || !roofMesh.geometry) return null;
  const cap = new THREE.Mesh(roofMesh.geometry, material || createRoofSnowMaterial(THREE, { coverage: 1 }));
  cap.name = (roofMesh.name || 'roof') + '_snowcap';
  cap.position.copy(roofMesh.position);
  cap.quaternion.copy(roofMesh.quaternion);
  cap.scale.copy(roofMesh.scale);
  cap.position.y += thickness;
  cap.castShadow = false; cap.receiveShadow = true;
  if (roofMesh.parent) roofMesh.parent.add(cap);
  return cap;
}

/* ---------------- Warm glowing windows (deep orange, not washed out) ---------------- */
export function generateWindowCanvas({ size = 128, panes = 2 } = {}) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(size * 0.5, size * 0.55, size * 0.05, size * 0.5, size * 0.5, size * 0.72);
  grd.addColorStop(0, '#ff8a1f'); grd.addColorStop(0.5, '#e04a08'); grd.addColorStop(1, '#a82a04');
  g.fillStyle = grd; g.fillRect(0, 0, size, size);
  const top = g.createLinearGradient(0, 0, 0, size * 0.35);
  top.addColorStop(0, 'rgba(70,20,4,.55)'); top.addColorStop(1, 'rgba(70,20,4,0)');
  g.fillStyle = top; g.fillRect(0, 0, size, size * 0.35);
  g.fillStyle = '#1e120b';
  const bar = Math.max(2, size * 0.045);
  g.fillRect(0, 0, size, bar); g.fillRect(0, size - bar, size, bar);
  g.fillRect(0, 0, bar, size); g.fillRect(size - bar, 0, bar, size);
  for (let q = 1; q < panes; q++) {
    g.fillRect((size * q) / panes - bar / 2, 0, bar, size);
    g.fillRect(0, (size * q) / panes - bar / 2, size, bar);
  }
  return c;
}

/**
 * Warm window material. Emissive is deep hearth orange (spec §3.2:
 * mix(vec3(0.86,0.14,0.008), vec3(1.10,0.27,0.022))) so ACES + Bloom do not wash it to white.
 * Intensity follows 守燈廊 time multiplier: 0.42 + lanternGlow * 1.48.
 */
export function createWarmWindowMaterial(THREE, { lanternGlow = F027_EVENING.lanternGlow, base = 1.0, flicker = false, panes = 2 } = {}) {
  const map = canvasTexture(THREE, generateWindowCanvas({ panes }), { srgb: true });
  map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
  const mult = 0.42 + lanternGlow * 1.48;
  const mat = new THREE.MeshStandardMaterial({
    map, emissiveMap: map,
    color: 0x6a2a10,
    emissive: new THREE.Color(1.0, 0.22, 0.016),
    emissiveIntensity: base * mult,
    roughness: 0.32,
    metalness: 0,
  });
  mat.name = 'f027_warm_window';
  mat.userData.f027Flicker = !!flicker;
  mat.userData.f027BaseIntensity = base * mult;
  mat.userData.f027Textures = { map };
  return mat;
}

/** Retint an existing window material in place to the deep-orange benchmark glow. Returns restore(). */
export function applyDeepOrangeWindowGlow(THREE, material, { lanternGlow = F027_EVENING.lanternGlow } = {}) {
  if (!material || !material.emissive) return () => {};
  const prev = { color: material.emissive.clone(), intensity: material.emissiveIntensity };
  material.emissive.setRGB(1.0, 0.22, 0.016);
  material.emissiveIntensity = Math.min(prev.intensity || 1, 1.35) * (0.42 + lanternGlow * 1.48) / 1.9;
  material.needsUpdate = true;
  return () => { material.emissive.copy(prev.color); material.emissiveIntensity = prev.intensity; };
}

/** Soft warm light-pool decal (floor-027 keeps additive discs, no extra PointLights). */
export function createWarmGlowDecal(THREE, { radius = 3.7, color = 0xff9a3c, opacity = 0.5 } = {}) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 2, 64, 64, 62);
  const col = new THREE.Color(color);
  const rgb = Math.round(col.r * 255) + ',' + Math.round(col.g * 255) + ',' + Math.round(col.b * 255);
  grd.addColorStop(0, 'rgba(' + rgb + ',1)'); grd.addColorStop(0.4, 'rgba(' + rgb + ',.45)'); grd.addColorStop(1, 'rgba(' + rgb + ',0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = 2;
  mesh.name = 'f027_warm_glow_decal';
  return mesh;
}

/* ---------------- Fixed warm PointLight pool (守燈廊 §3.3) ---------------- */
export const POINT_LIGHT_POOL_SIZE = 4;

export function createWarmLightPool(THREE, scene, { size = POINT_LIGHT_POOL_SIZE, lanternStrength = F027_EVENING.lanternGlow, range = 30 } = {}) {
  const lights = [];
  const slots = [];
  for (let i = 0; i < size; i++) {
    const l = new THREE.PointLight(0xffb86a, 0, 24, 1.58);
    l.name = 'f027_warm_pool_' + i;
    l.visible = true; // never toggled: keeps the light count fixed, no shader recompile
    l.castShadow = false;
    if (scene) scene.add(l);
    lights.push(l);
    slots.push({ anchor: null, fade: 0, phase: 'idle', pending: null });
  }
  let anchors = [];
  let strength = lanternStrength;
  let time = 0;
  const lastCam = { x: Infinity, z: Infinity };

  function setAnchors(list) { anchors = Array.isArray(list) ? list.slice() : []; lastCam.x = Infinity; }

  function targetIntensity(a, cam, weight) {
    if (!a) return 0;
    const d = Math.hypot((a.x || 0) - cam.x, (a.z || 0) - cam.z);
    const distEnv = 1 - smooth(15, 25, d);
    const flickAmp = a.flicker ?? 0.05;
    const flicker = 1 + flickAmp * Math.sin(time * 9.1 + (a.x || 0) * 1.7) * Math.sin(time * 3.7 + (a.z || 0));
    // anchors may carry a 0..1 glow (shader lamp mask) or a light intensity (~12)
    const raw = a.intensity ?? 12;
    const base = a.lightIntensity ?? (raw <= 1.5 ? raw * 15 : raw);
    return base * (0.32 + strength * 1.05) * 0.62 * weight * distEnv * flicker;
  }

  function reassign(cam) {
    const cand = anchors
      .map((a) => ({ a, d: Math.hypot((a.x || 0) - cam.x, (a.z || 0) - cam.z) }))
      .filter((c) => c.d <= range)
      .map((c) => {
        const bound = slots.some((s) => s.anchor === c.a);
        return { a: c.a, score: c.d - (bound ? 2.8 : 0) - (c.a.priorityBoost || 0) * 0.05 };
      })
      .sort((q, w) => q.score - w.score)
      .slice(0, lights.length)
      .map((c) => c.a);
    const keep = new Set(cand);
    const free = cand.filter((a) => !slots.some((s) => s.anchor === a));
    for (const s of slots) {
      if (s.anchor && keep.has(s.anchor)) continue;
      const want = free.shift() || null;
      if (!s.anchor && !want) continue;
      s.pending = want;
      s.phase = 'out';
    }
  }

  function update(dt, cameraOrPos) {
    time += dt || 0;
    const cam = { x: 0, z: 0 };
    if (cameraOrPos) {
      if (cameraOrPos.isCamera) { cam.x = cameraOrPos.position.x; cam.z = cameraOrPos.position.z; }
      else if (Array.isArray(cameraOrPos)) { cam.x = cameraOrPos[0]; cam.z = cameraOrPos[2] ?? cameraOrPos[1]; }
      else { cam.x = cameraOrPos.x || 0; cam.z = cameraOrPos.z || 0; }
    }
    if (Math.hypot(cam.x - lastCam.x, cam.z - lastCam.z) >= 3 || lastCam.x === Infinity) {
      reassign(cam); lastCam.x = cam.x; lastCam.z = cam.z;
    }
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i], l = lights[i];
      if (s.phase === 'out') {
        s.fade = Math.max(0, s.fade - dt * 3.6);
        if (s.fade <= 0) {
          s.anchor = s.pending; s.pending = null;
          if (s.anchor) {
            l.position.set(s.anchor.x || 0, s.anchor.y ?? 2.6, s.anchor.z || 0);
            l.distance = Math.min(26, s.anchor.distance || 22);
            l.decay = s.anchor.decay || 1.55;
            if (s.anchor.color != null) l.color.set(s.anchor.color); else l.color.set(F027_PALETTE.poolLight);
            s.phase = 'in';
          } else s.phase = 'idle';
        }
      } else if (s.phase === 'in') {
        s.fade = Math.min(1, s.fade + dt * 3.0);
        if (s.fade >= 1) s.phase = 'hold';
      }
      l.intensity = targetIntensity(s.anchor, cam, s.fade);
      l.visible = true;
    }
  }

  function dispose() { for (const l of lights) { if (l.parent) l.parent.remove(l); l.dispose?.(); } }
  return {
    lights, setAnchors, update, dispose,
    setLanternStrength(v) { strength = v; },
    get anchorsInUse() { return slots.map((s) => s.anchor).filter(Boolean); },
  };
}

/* ---------------- Twilight sky dome ---------------- */
export function createTwilightSkyDome(THREE, { radius = 420, center = [80, 0, 0] } = {}) {
  const uniforms = {
    uZenith: { value: new THREE.Color(F027_EVENING.skyZenith) },
    uMid: { value: new THREE.Color(F027_EVENING.skyHorizon) },
    uHorizon: { value: new THREE.Color(F027_EVENING.skyGlow) },
    uGlow: { value: new THREE.Color(0x8a5a6e) },
    uTime: { value: 0 },
    uStars: { value: 1 },
  };
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms,
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: [
      'uniform vec3 uZenith, uMid, uHorizon, uGlow; uniform float uTime, uStars;',
      'varying vec3 vDir;',
      'float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
      'void main(){',
      '  vec3 d = normalize(vDir);',
      '  float h = d.y;',
      '  vec3 col = mix(uMid, uZenith, smoothstep(0.08, 0.75, h));',
      '  float band = exp(-pow((h - 0.02) / 0.11, 2.0));',
      '  float lowGlow = exp(-pow(h / 0.05, 2.0));',
      '  col = mix(col, uHorizon, band * 0.62);',
      '  col = mix(col, uGlow, lowGlow * 0.22);',
      '  col = mix(col, uMid * 0.8, smoothstep(0.0, -0.25, h));',
      '  vec2 sp = vec2(atan(d.z, d.x) * 60.0, h * 120.0);',
      '  vec2 cell = floor(sp);',
      '  float s = h21(cell);',
      '  float star = step(0.985, s) * smoothstep(0.45, 0.0, length(fract(sp) - 0.5));',
      '  float tw = 0.7 + 0.3 * sin(uTime * 1.7 + s * 40.0);',
      '  col += vec3(0.8, 0.86, 1.0) * star * tw * smoothstep(0.08, 0.4, h) * uStars;',
      '  gl_FragColor = vec4(col, 1.0);',
      '  #include <tonemapping_fragment>',
      '  #include <colorspace_fragment>',
      '}',
    ].join('\n'),
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 18), mat);
  dome.position.set(center[0], center[1], center[2]);
  dome.name = 'f027_twilight_sky';
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  dome.userData.uniforms = uniforms;
  return dome;
}

/* ---------------- Aincrad upper-floor steel-truss canopy ---------------- */
export function createAincradCanopy(THREE, {
  center = [80, 0, 0], radius = 300, height = 150, rings = 5, spokes = 36,
  opacity = 0.55, underside = 0x16233b, shell = true,
} = {}) {
  const group = new THREE.Group();
  group.name = 'f027_aincrad_canopy';
  const positions = [];
  const push = (a, b) => { positions.push(a[0], a[1], a[2], b[0], b[1], b[2]); };
  const yAt = (r) => height - (r * r) / (radius * radius) * height * 0.42;
  const ringR = [];
  for (let i = 0; i <= rings; i++) ringR.push((radius * i) / rings);
  for (let i = 1; i <= rings; i++) {
    const r = ringR[i], y = yAt(r), seg = Math.max(24, spokes * 2);
    for (let s = 0; s < seg; s++) {
      const a0 = (s / seg) * Math.PI * 2, a1 = ((s + 1) / seg) * Math.PI * 2;
      push([Math.cos(a0) * r, y, Math.sin(a0) * r], [Math.cos(a1) * r, y, Math.sin(a1) * r]);
      push([Math.cos(a0) * r, y - 3.2, Math.sin(a0) * r], [Math.cos(a1) * r, y - 3.2, Math.sin(a1) * r]);
      if (s % 2 === 0) push([Math.cos(a0) * r, y, Math.sin(a0) * r], [Math.cos(a0) * r, y - 3.2, Math.sin(a0) * r]);
    }
  }
  for (let s = 0; s < spokes; s++) {
    const a = (s / spokes) * Math.PI * 2;
    for (let i = 0; i < rings; i++) {
      const r0 = ringR[i], r1 = ringR[i + 1];
      push([Math.cos(a) * r0, yAt(r0), Math.sin(a) * r0], [Math.cos(a) * r1, yAt(r1), Math.sin(a) * r1]);
      const am = ((s + 0.5) / spokes) * Math.PI * 2;
      const rm = (r0 + r1) / 2;
      push([Math.cos(a) * r0, yAt(r0) - 3.2, Math.sin(a) * r0], [Math.cos(am) * rm, yAt(rm), Math.sin(am) * rm]);
      push([Math.cos(am) * rm, yAt(rm), Math.sin(am) * rm], [Math.cos(a) * r1, yAt(r1) - 3.2, Math.sin(a) * r1]);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const lineMat = new THREE.LineBasicMaterial({ color: F027_PALETTE.coldSteelSilver, transparent: true, opacity: opacity * 0.7, fog: true, depthWrite: false });
  const lines = new THREE.LineSegments(geo, lineMat);
  lines.name = 'f027_canopy_truss';
  lines.frustumCulled = false;
  group.add(lines);

  if (shell) {
    const shellGeo = new THREE.SphereGeometry(radius * 1.02, 48, 12, 0, Math.PI * 2, 0, Math.PI * 0.5);
    const shellMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, transparent: true, depthWrite: false, fog: false,
      uniforms: { uColor: { value: new THREE.Color(underside) }, uSeam: { value: new THREE.Color(F027_PALETTE.coldSteelDark) }, uOpacity: { value: 0.42 } },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: [
        'uniform vec3 uColor, uSeam; uniform float uOpacity; varying vec3 vP;',
        'void main(){',
        '  vec3 d = normalize(vP);',
        '  float ang = atan(d.z, d.x);',
        '  float radial = length(d.xz);',
        '  float seamA = smoothstep(0.965, 1.0, abs(sin(ang * 18.0)));',
        '  float seamR = smoothstep(0.965, 1.0, abs(sin(radial * 28.0)));',
        '  vec3 col = mix(uColor, uSeam, max(seamA, seamR) * 0.5);',
        '  float a = uOpacity * smoothstep(0.0, 0.35, d.y);',
        '  gl_FragColor = vec4(col, a);',
        '}',
      ].join('\n'),
    });
    const shellMesh = new THREE.Mesh(shellGeo, shellMat);
    shellMesh.scale.y = 0.6;
    shellMesh.position.y = height - radius * 1.02 * 0.6 + 4;
    shellMesh.name = 'f027_canopy_shell';
    shellMesh.renderOrder = -9;
    group.add(shellMesh);
  }

  const lp = [];
  const rnd = mulberry32(2700);
  for (let i = 1; i <= rings; i++) for (let s = 0; s < spokes; s++) {
    if (rnd() > 0.35) continue;
    const a = ((s + 0.5) / spokes) * Math.PI * 2, r = ringR[i];
    lp.push(Math.cos(a) * r, yAt(r) - 4.2, Math.sin(a) * r);
  }
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
  const lights = new THREE.Points(lg, new THREE.PointsMaterial({ color: 0xffa050, size: 2.2, sizeAttenuation: true, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  lights.name = 'f027_canopy_lights';
  group.add(lights);

  group.position.set(center[0], center[1], center[2]);
  return group;
}

/* ---------------- Protagonist rim / fill light (spec §9.4, floor-010 method) ---------------- */
export function createHeroRimLight(THREE, { rimColor = F027_PALETTE.rimCool, rimIntensity = 1.85, rimDistance = 5.4, fillColor = F027_PALETTE.heroFill, fillIntensity = 0.62 } = {}) {
  const group = new THREE.Group();
  group.name = 'f027_hero_rim_rig';
  const rim = new THREE.PointLight(rimColor, rimIntensity, rimDistance, 2);
  rim.name = 'f027_hero_rim';
  rim.castShadow = false;
  // warm fill is optional (intensity 0 by default) — the fixed warm pool already lights the hero
  const fill = new THREE.PointLight(fillColor, fillIntensity, 9, 1.8);
  fill.name = 'f027_hero_fill';
  group.add(rim, fill);
  group.userData = { rim, fill };
  return group;
}

/** Apply floor-010 rim emissive (0x2b5588 × .38) to hero materials; returns restore(). */
export function applyHeroRimEmissive(THREE, heroRoot, { color = F027_PALETTE.rimEmissive, intensity = 0.38 } = {}) {
  const saved = [];
  if (!heroRoot || !heroRoot.traverse) return () => {};
  heroRoot.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (!m.emissive) continue;
      saved.push({ m, e: m.emissive.clone(), i: m.emissiveIntensity });
      m.emissive.set(color);
      m.emissiveIntensity = intensity;
    }
  });
  return () => { for (const s of saved) { s.m.emissive.copy(s.e); s.m.emissiveIntensity = s.i; } };
}

function readPos(q, out) {
  if (!q) return false;
  if (Array.isArray(q)) { out.set(q[0] || 0, q[1] || 0, q[2] || 0); return true; }
  if (q.isObject3D) { q.getWorldPosition(out); return true; }
  if (typeof q.x === 'number') { out.set(q.x, q.y || 0, q.z || 0); return true; }
  if (q.position && typeof q.position.x === 'number') { out.copy(q.position); return true; }
  if (q.pos && typeof q.pos.x === 'number') { out.copy(q.pos); return true; }
  return false;
}
function readYaw(q) {
  if (!q) return 0;
  if (typeof q.yaw === 'number') return q.yaw;
  if (typeof q.facing === 'number') return q.facing;
  if (q.rotation && typeof q.rotation.y === 'number') return q.rotation.y;
  if (q.object && q.object.rotation) return q.object.rotation.y;
  return 0;
}


/* ---------------- Seamless authored PBR texture sets (textures/*.webp, 1024²) ---------------- */
export const F027_TEXTURE_BASE = new URL('../../textures/', import.meta.url);
/** World metres covered by one texture tile (UVs are written in world metres / tile). */
export const F027_TILE_METRES = Object.freeze({ cobble: 4.0, frost: 5.0 });

function configureSeamless(THREE, tex, srgb) {
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 1);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/** Load the seamless snow-cobble and frost-rock PBR sets. Rejects (loudly) if any file fails. */
export async function loadSeamlessPbrSets(THREE) {
  const loader = new THREE.TextureLoader();
  const load = async (file, srgb) => {
    const tex = await loader.loadAsync(new URL(file, F027_TEXTURE_BASE).href);
    return configureSeamless(THREE, tex, srgb);
  };
  const names = [
    ['cobbleBase', 'f027_snow_cobble_basecolor.webp', true],
    ['cobbleNormal', 'f027_snow_cobble_normal.webp', false],
    ['cobbleRough', 'f027_snow_cobble_roughness.webp', false],
    ['frostBase', 'f027_frost_rock_basecolor.webp', true],
    ['frostNormal', 'f027_frost_rock_normal.webp', false],
    ['frostRough', 'f027_frost_rock_roughness.webp', false],
  ];
  const loaded = await Promise.all(names.map(([, file, srgb]) => load(file, srgb)));
  const out = {};
  names.forEach(([key], i) => { out[key] = loaded[i]; });
  return out;
}

/**
 * Swap the procedural cobble canvases for the authored seamless snow-cobble set.
 * The roughness map doubles as the height source (snow-packed seams are rough and low,
 * wet cobble faces are smooth and high), so it is inverted for the height-blend snow mask.
 */
export function applySeamlessSnowCobble(mat, sets) {
  if (!mat || !sets) return mat;
  mat.map = sets.cobbleBase;
  mat.normalMap = sets.cobbleNormal;
  mat.roughnessMap = sets.cobbleRough;
  mat.normalScale.set(0.9, 0.9);
  // roughnessMap already encodes wet faces 0.15-0.28 and snow seams >= 0.88; keep multiplier at 1.
  mat.roughness = 1.0;
  const u = mat.userData.f027Uniforms;
  if (u) {
    u.uF027Height.value = sets.cobbleRough;
    u.uF027HeightInvert.value = 1;
    u.uF027TexScale.value = 1 / F027_TILE_METRES.cobble;
  }
  mat.userData.f027Textures = Object.assign({}, mat.userData.f027Textures, {
    seamlessBase: sets.cobbleBase, seamlessNormal: sets.cobbleNormal, seamlessRough: sets.cobbleRough,
  });
  mat.userData.f027Seamless = 'f027_snow_cobble';
  mat.needsUpdate = true;
  return mat;
}

export function createFrostRockMaterial(THREE, sets) {
  const uniforms = { uF027FrostSnow: { value: 1.0 } };
  const mat = new THREE.MeshStandardMaterial({
    map: sets.frostBase,
    normalMap: sets.frostNormal,
    roughnessMap: sets.frostRough,
    color: new THREE.Color(0x9fb0c2),
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.92,
    metalness: 0.04,
    envMapIntensity: 0.85,
  });
  mat.name = 'f027_frost_rock';
  mat.userData.f027FrostUniforms = uniforms;
  mat.userData.f027Textures = { base: sets.frostBase, normal: sets.frostNormal, rough: sets.frostRough };
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vF027FrWP;\nvarying vec3 vF027FrWN;')
      .replace('#include <project_vertex>', [
        '#include <project_vertex>',
        '{ vec4 p = vec4(transformed, 1.0); vec3 n = objectNormal;',
        '#ifdef USE_INSTANCING',
        '  p = instanceMatrix * p; n = mat3(instanceMatrix) * n;',
        '#endif',
        '  vF027FrWP = (modelMatrix * p).xyz;',
        '  vF027FrWN = normalize(mat3(modelMatrix) * n); }',
      ].join('\n'));
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', [
        '#include <common>',
        'varying vec3 vF027FrWP;',
        'varying vec3 vF027FrWN;',
        'uniform float uF027FrostSnow;',
        'float frHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
        'float frNoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);',
        '  return mix(mix(frHash(i),frHash(i+vec2(1,0)),f.x), mix(frHash(i+vec2(0,1)),frHash(i+vec2(1,1)),f.x), f.y); }',
      ].join('\n'))
      .replace('#include <map_fragment>', [
        '#include <map_fragment>',
        '{',
        '  vec3 wn = normalize(vF027FrWN);',
        '  float macro = frNoise(vF027FrWP.xz * 0.12 + vF027FrWP.y * 0.18);',
        '  float courses = 0.5 + 0.5 * sin(vF027FrWP.y * 3.8 + macro * 1.4);',
        '  float fine = frNoise(vF027FrWP.xz * 1.1 + vF027FrWP.y * 1.4);',
        // Calm Nordic blue-slate carved stone replacing harsh black/white shattered marble
        '  vec3 slate = mix(vec3(0.24, 0.29, 0.36), vec3(0.39, 0.45, 0.53), macro * 0.55 + courses * 0.28 + fine * 0.17);',
        '  float mortar = smoothstep(0.92, 0.99, abs(sin(vF027FrWP.y * 2.1)));',
        '  slate = mix(slate, vec3(0.16, 0.20, 0.26), mortar * 0.32);',
        '  diffuseColor.rgb = mix(slate, diffuseColor.rgb * 0.72, 0.18);',
        '  float up = smoothstep(0.46, 0.85, wn.y + (macro - 0.5) * 0.24);',
        '  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.76, 0.83, 0.91), up * 0.68 * clamp(uF027FrostSnow, 0.0, 1.0));',
        '}',
      ].join('\n'));
  };
  mat.customProgramCacheKey = () => 'f027-nordic-slate-frost-v2';
  return mat;
}

const FROST_MESH_NAMES = new Set(['static-wallStone', 'static-stone', 'rocks-instanced']);

/** Apply frost-rock PBR to corridor / arena stone, stone bases and scattered frost rocks. */
export function applyFrostRockTo(THREE, scene, sets) {
  if (!scene || !sets) return [];
  const mat = createFrostRockMaterial(THREE, sets);
  const changed = [];
  scene.traverse((o) => {
    if (!o.isMesh || !FROST_MESH_NAMES.has(o.name)) return;
    o.userData.f027PrevMaterial = o.material;
    o.material = mat;
    o.receiveShadow = true;
    changed.push(o.name);
  });
  return changed;
}

/* ---------------- Rig ---------------- */
export function createSnowPbrRig(THREE, ctx = {}) {
  const scene = ctx.scene || null;
  const opts = ctx.pbr || {};
  const textures = [];
  const restores = [];
  const group = new THREE.Group();
  group.name = 'f027_visuals_pbr_rig';

  const materials = {};
  const hasDom = typeof document !== 'undefined';
  if (hasDom && opts.materials !== false) {
    materials.snowCobble = createSnowCobbleMaterial(THREE, Object.assign({ lamps: opts.lamps || ctx.lamps || [] }, opts.cobble || {}));
    materials.roofSnow = createRoofSnowMaterial(THREE, opts.roof || {});
    materials.warmWindow = createWarmWindowMaterial(THREE, opts.window || {});
    for (const m of Object.values(materials)) {
      const tx = m.userData.f027Textures;
      if (tx) textures.push(...Object.values(tx));
    }
  }

  let sky = null, canopy = null, heroRig = null, pool = null, snowFar = null, snowNear = null;
  // Sky dome is opt-in so the default floor-027 snow-night sky and snowfall stay as they are.
  if (opts.sky === true) { sky = createTwilightSkyDome(THREE, opts.skyOptions || {}); group.add(sky); }
  if (opts.canopy !== false) { canopy = createAincradCanopy(THREE, opts.canopyOptions || {}); group.add(canopy); }
  if (opts.heroLight !== false) { heroRig = createHeroRimLight(THREE, opts.heroLightOptions || {}); group.add(heroRig); }
  if (scene) scene.add(group);
  if (opts.lightPool !== false && scene) {
    pool = createWarmLightPool(THREE, scene, opts.lightPoolOptions || {});
    pool.setAnchors(opts.lamps || ctx.lamps || []);
  }
  const makeSoftFlakeTex = (size = 64, soft = 0.4) => {
    const c = document.createElement('canvas'); c.width = c.height = size;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(soft, 'rgba(232,242,255,0.68)');
    grd.addColorStop(1, 'rgba(220,235,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, size, size);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    textures.push(t);
    return t;
  };
  const softFlakeTex = hasDom ? makeSoftFlakeTex(64, 0.35) : null;
  const softMistTex = hasDom ? makeSoftFlakeTex(128, 0.22) : null;
  let mistPts = null;
  const snowLayersOn = opts.snowLayers !== false && ctx.snow !== false;
  if (hasDom) {
    const makeFlakes = (count, size, opacity, name, tex) => {
      const pos = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        pos[i * 3] = (Math.random() - 0.5) * 54;
        pos[i * 3 + 1] = Math.random() * 20;
        pos[i * 3 + 2] = (Math.random() - 0.5) * 54;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const mat = new THREE.PointsMaterial({ color: 0xeaf3ff, map: tex, size, transparent: true, opacity, depthWrite: false, sizeAttenuation: true });
      const pts = new THREE.Points(geo, mat);
      pts.name = name;
      pts.frustumCulled = false;
      pts.visible = snowLayersOn;
      group.add(pts);
      return pts;
    };
    snowFar = makeFlakes(opts.mobile ? 110 : 220, 0.42, 0.42, 'f027_snow_far_mist', softMistTex);
    snowNear = makeFlakes(opts.mobile ? 90 : 180, 0.16, 0.85, 'f027_snow_near_fine', softFlakeTex);

    // Subtle drifting valley mist wisps hugging the creek & ravine (1 draw call)
    const mCount = opts.mobile ? 22 : 44;
    const mPos = new Float32Array(mCount * 3);
    for (let i = 0; i < mCount; i++) {
      const x = -28 + (i / mCount) * 145 + (Math.random() - 0.5) * 12;
      const cz = Math.sin(x * 0.032) * 5.2 + Math.cos(x * 0.015) * 2.1;
      mPos[i * 3] = x;
      mPos[i * 3 + 1] = 1.4 + Math.random() * 2.8;
      mPos[i * 3 + 2] = cz + (Math.random() - 0.5) * 18;
    }
    const mGeo = new THREE.BufferGeometry();
    mGeo.setAttribute('position', new THREE.BufferAttribute(mPos, 3));
    const mMat = new THREE.PointsMaterial({ color: 0xbdd6ee, map: softMistTex, size: 11.5, transparent: true, opacity: 0.16, depthWrite: false, sizeAttenuation: true });
    mistPts = new THREE.Points(mGeo, mMat);
    mistPts.name = 'f027_valley_mist_wisps';
    mistPts.frustumCulled = false;
    group.add(mistPts);
  }
  const heroObj = ctx.playerObject || (ctx.player && ctx.player.isObject3D ? ctx.player : null);
  if (heroRig && heroObj && opts.heroEmissive !== false) restores.push(applyHeroRimEmissive(THREE, heroObj, { intensity: 0.22 }));

  const saved = { fog: null, applied: false };
  if (scene && opts.applyAtmosphere === true && scene.fog) {
    saved.fog = scene.fog; saved.applied = true;
    scene.fog = scene.fog.clone();
    scene.fog.color.lerp(new THREE.Color(opts.fogColor ?? F027_EVENING.fogColor), opts.fogLerp ?? 0.35);
  }

  const tmp = new THREE.Vector3();
  let time = 0;
  const flickerMats = new Set();
  if (materials.warmWindow && materials.warmWindow.userData.f027Flicker) flickerMats.add(materials.warmWindow);

  function update(dt, state = {}) {
    time += dt || 0;
    if (materials.snowCobble) materials.snowCobble.userData.f027Uniforms.uF027Time.value = time;
    if (sky) sky.userData.uniforms.uTime.value = time;
    const pl = state.player || state.hero || ctx.player;
    const hasP = readPos(pl, tmp);
    if (heroRig && hasP) {
      const { rim, fill } = heroRig.userData;
      const yaw = typeof state.playerYaw === 'number' ? state.playerYaw : readYaw(pl);
      // local offset (0, 1.7, -1.4): behind the hero (facing 0 -> +z)
      const s = Math.sin(yaw), c = Math.cos(yaw);
      rim.position.set(tmp.x - 1.45 * s, tmp.y + 1.72, tmp.z - 1.45 * c);
      fill.position.set(tmp.x + 1.15 * s, tmp.y + 1.38, tmp.z + 1.15 * c);
      rim.intensity = 1.85;
      fill.intensity = 0.95;
    }
    if (pool) pool.update(dt || 0, hasP ? { x: tmp.x, z: tmp.z } : ctx.camera);
    const cam = ctx.camera;
    const driftSnow = (pts, fall, sway) => {
      if (!pts || !pts.visible || !cam) return;
      pts.position.set(cam.position.x, 0, cam.position.z);
      const arr = pts.geometry.attributes.position;
      for (let i = 0; i < arr.count; i++) {
        let y = arr.getY(i) - fall * (dt || 0);
        let x = arr.getX(i) + Math.sin(time * 0.7 + i) * sway * (dt || 0);
        if (y < 0) y += 20;
        if (x > 27) x -= 54; if (x < -27) x += 54;
        arr.setXYZ(i, x, y, arr.getZ(i));
      }
      arr.needsUpdate = true;
    };
    driftSnow(snowFar, 0.55, 0.35);
    driftSnow(snowNear, 1.15, 0.18);
    if (mistPts) {
      const mArr = mistPts.geometry.attributes.position;
      for (let i = 0; i < mArr.count; i++) {
        let x = mArr.getX(i) + (0.45 + 0.15 * (i % 3)) * (dt || 0);
        if (x > 125) x = -35;
        mArr.setX(i, x);
      }
      mArr.needsUpdate = true;
    }
    for (const m of flickerMats) {
      m.emissiveIntensity = m.userData.f027BaseIntensity * (0.95 + 0.05 * Math.sin(time * 7.3) * Math.sin(time * 2.1));
    }
  }

  function applyCobbleTo(mesh) {
    if (!mesh || !materials.snowCobble) return null;
    ensureAoUv1(mesh.geometry);
    mesh.userData.f027PrevMaterial = mesh.material;
    mesh.material = materials.snowCobble;
    mesh.receiveShadow = true;
    return materials.snowCobble;
  }

  function setLamps(lamps) {
    if (materials.snowCobble) setCobbleLamps(materials.snowCobble, lamps);
    if (pool) pool.setAnchors(lamps);
  }

  function dispose() {
    if (scene) {
      scene.remove(group);
      if (saved.applied) scene.fog = saved.fog;
    }
    for (const r of restores) r();
    if (pool) pool.dispose();
    group.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose()); });
    for (const m of Object.values(materials)) m.dispose();
    for (const t of new Set(textures)) if (t && t.dispose) t.dispose();
  }

  function setSnowMode(on) {
    const v = on ? 1.0 : 0.0;
    if (snowFar) snowFar.visible = !!on;
    if (snowNear) snowNear.visible = !!on;
    if (mistPts) mistPts.material.opacity = on ? 0.16 : 0.08;
    if (materials.snowCobble?.userData?.f027Uniforms) {
      materials.snowCobble.userData.f027Uniforms.uF027SnowAmount.value = v;
    }
    if (materials.roofSnow?.userData?.f027RoofSnowUniforms) {
      materials.roofSnow.userData.f027RoofSnowUniforms.uF027SnowCov.value = on ? 0.85 : 0.0;
    }
    if (scene) {
      scene.traverse((o) => {
        if (o.isMesh && o.material?.userData?.f027FrostUniforms) {
          o.material.userData.f027FrostUniforms.uF027FrostSnow.value = v;
        }
      });
    }
  }

  return {
    group, materials, sky, canopy, heroRig, lightPool: pool,
    update, dispose, applyCobbleTo, setLamps, setSnowMode,
    registerFlickerWindow(mat) { if (mat) { mat.userData.f027BaseIntensity ??= mat.emissiveIntensity; flickerMats.add(mat); } },
    createSnowCobbleMaterial: (o) => createSnowCobbleMaterial(THREE, o),
    createRoofSnowMaterial: (o) => createRoofSnowMaterial(THREE, o),
    createWarmWindowMaterial: (o) => createWarmWindowMaterial(THREE, o),
    createWarmGlowDecal: (o) => createWarmGlowDecal(THREE, o),
    createRoofSnowCap: (mesh, o) => createRoofSnowCap(THREE, mesh, o),
  };
}
