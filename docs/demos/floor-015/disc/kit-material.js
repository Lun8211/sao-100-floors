// 圓盤新增內容的共用材質：一張 texture array 涵蓋木、石、布、金屬，靜態建築與道具可整批繪製。
// 頂點屬性：aTint（色調／2、AO）、aKit（層、鹽霜、燈光烘焙、自發光）。uv 為 u16 正規化，範圍 ±32 tile。
// ai_assisted: true · human_reviewed: true
import * as THREE from 'three';
import { rockSurface } from './rock-surface.js';
import { KIT_LAYERS, KIT_INDEX, KIT_CLASS, KIT_SCAN } from './kit-layers.js';
import { applyAir } from './air.js';
import { SKYLIGHT_GLSL, skylight } from '../world-skylight.js';
import { NOISE_GLSL, noiseUniform } from './noise-texture.js';
import { LITE } from '../phone-lite.js';
import { SHELTER_GLSL, shelterUniforms } from './shelter.js';
export const KIT_UV_RANGE = 64;
export function createKitUniforms() {
  return {
    uKitA: { value: null }, uKitN: { value: null }, uTide: { value: 0.25 }, uLampPower: { value: 0.35 }, uPool: { value: 0.12 }, uLampColor: { value: new THREE.Color(1.0, 0.56, 0.24) }, uGlow: { value: 1.0 }, uWindowGlow: { value: 0.25 }, uWet: { value: 0 }, uTime: { value: 0 }, uLampP: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) }, uCaveP: { value: new THREE.Vector4(0, -1e4, 0, 1) },
    uKitS: { value: KIT_SCAN.map((l) => new THREE.Vector3(...l)) }, uRelief: { value: 0 }, uShade: { value: 1 },
    uKitP: { value: KIT_LAYERS.map((l, i) => new THREE.Vector4(l[2], l[3], l[4], KIT_CLASS[i])) },
  };
}
const VERT_PARS = /* glsl */`
attribute vec4 aTint; attribute vec4 aKit;
flat varying vec3 vKDye; varying vec2 vKUv; varying vec4 vKTint; varying vec3 vKMix; flat varying float vKLayer; varying vec3 vKPos; varying vec3 vKNrm;
`;
const VERT_MAIN = /* glsl */`
vKDye = vec3(0.);
#ifdef USE_BATCHING_COLOR
  vKDye = mod(floor(vColor.b / vec3(65536.,256.,1.)),256.) / 255.;
#endif
vKUv = uv * ${KIT_UV_RANGE.toFixed(1)} - ${(KIT_UV_RANGE / 2).toFixed(1)}; vKTint = vec4(aTint.rgb * 2.0, aTint.a); vKMix = aKit.yzw / 255.0; vKLayer = aKit.x;
{ vec4 kp = vec4(transformed, 1.0); vec3 kn = objectNormal;
#ifdef USE_BATCHING
  kp = batchingMatrix * kp; kn = mat3(batchingMatrix) * kn;
#endif
#ifdef USE_INSTANCING
  kp = instanceMatrix * kp; kn = mat3(instanceMatrix) * kn;
#endif
  kp = modelMatrix * kp; vKPos = kp.xyz; vKNrm = mat3(modelMatrix) * kn; }
`;
const FRAG_PARS = /* glsl */`
precision highp sampler2DArray;
uniform sampler2DArray uKitA; uniform sampler2DArray uKitN; uniform vec4 uKitP[${KIT_LAYERS.length}]; uniform vec3 uKitS[${KIT_LAYERS.length}]; uniform float uRelief; uniform vec3 uLampColor; uniform float uTide, uLampPower, uGlow, uWindowGlow, uWet, uTime; uniform vec4 uLampP[6], uCaveP;
flat varying vec3 vKDye; varying vec2 vKUv; varying vec4 vKTint; varying vec3 vKMix; flat varying float vKLayer; varying vec3 vKPos; varying vec3 vKNrm;
${rockSurface}
float kHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
${NOISE_GLSL}#define kNoise valueNoise
float kFar = 0.0; float kFine(vec2 p) { return kFar > 0.5 ? 0.5 : valueNoise(p); } // finer than a pixel at that range
vec3 kPerturb(vec3 eye, vec3 n, vec2 st, vec3 t) {
  vec3 q0 = dFdx(eye), q1 = dFdy(eye); vec2 s0 = dFdx(st), s1 = dFdy(st); vec3 a = cross(q1, n), b = cross(n, q0); vec3 T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y; float d = max(dot(T, T), dot(B, B)); float k = d == 0.0 ? 0.0 : inversesqrt(d);
  return normalize(T * (t.x * k) + B * (t.y * k) + n * t.z);
}
float kDew = 0.0, kSun = 1.0, kCav = 1.0, kBack = 1.0;
${SKYLIGHT_GLSL}
vec3 kSky = vec3(1.0, 0.5, 9.0);
${SHELTER_GLSL}float kRain = 0.0, kCover = 0.0, kNook = 0.0, kDay = 0.0;
uniform float uShade, uPool; vec4 kAlb; vec3 kTn; float kDamp = 0.0, kPave = 0.0, kPool = 0.0, kNap = 0.0, kSalt, kWet, kThin = 0.0, kOxide = 0.0; vec3 kGlowC = vec3(0.0), kCliffN = vec3(0.0); float kCliff = 0.0; vec3 kFace = vec3(0.0), kWall = vec3(0.0); vec2 kInst = vec2(1.0, 0.0); // 逐實例：環境遮蔽、燈光
`;
const RELIEF = /* glsl */`
// Relief of the scanned surfaces: follow the eye ray into the height field, then look back along the sun.
// The offset comes from the surface gradient of the uv, so any mesh works without tangents.
vec3 gemSky(vec3 d, vec3 sun) { vec3 up = mix(vec3(0.95, 0.94, 0.90), vec3(0.20, 0.40, 0.78), smoothstep(0.0, 0.75, d.y)); return mix(vec3(0.075, 0.072, 0.070), up, smoothstep(-0.14, 0.08, d.y)) + vec3(3.0, 2.6, 2.0) * pow(max(dot(d, sun), 0.0), 48.0); }
vec2 kRelief(vec2 uv, float layer, float depth, vec2 gx, vec2 gy, float range) {
  float fade = uRelief * (1.0 - smoothstep(10.0, 18.0, range));
  if (fade <= 0.0) return uv;
  vec3 n = normalize(vKNrm), v = (cameraPosition - vKPos) / range, q0 = dFdx(vKPos), q1 = dFdy(vKPos), a = cross(q1, n), b = cross(n, q0);
  float det = dot(q0, a), nv = dot(n, v); if (abs(det) < 1e-14 || nv <= 0.02) return uv;
  vec3 gu = (a * gx.x + b * gy.x) / det, gv = (a * gx.y + b * gy.y) / det;
  vec3 slide = (n * nv - v) / max(nv, 0.24) * depth * fade; vec2 d = vec2(dot(gu, slide), dot(gv, slide));
  // Heights need no slanted filtering: one plain level for the whole walk costs a fraction of it.
  float lod = max(0.0, 0.5 * log2(max(min(dot(gx, gx), dot(gy, gy)) * 4.0, 1e-12)) + log2(float(textureSize(uKitA, 0).x)));
  float count = ceil(mix(8.0, 4.0, nv)), dt = 1.0 / count, t = 0.0, h = textureLod(uKitA, vec3(uv, layer), lod).a, was = 1.0 - h, now = was;
  for (int i = 0; i < 8; i++) { if (now <= t || t >= 1.0) break; was = now - t; t += dt; now = 1.0 - textureLod(uKitA, vec3(uv + d * t, layer), lod).a; }
  float over = t - now; t = clamp(t - dt * over / max(over + was, 1e-4), 0.0, 1.0); uv += d * t;
#if NUM_DIR_LIGHTS > 0
  vec3 sun = directionalLights[0].direction * mat3(viewMatrix); float nl = dot(n, sun);
  if (nl > 0.02) {
    slide = (sun - n * nl) / max(nl, 0.16) * depth; d = vec2(dot(gu, slide), dot(gv, slide));
    float base = textureLod(uKitA, vec3(uv, layer), lod).a, up = 1.0 - base, block = 0.0;
    for (int i = 1; i <= 4; i++) { float s = float(i) / 4.0; s *= s; block = max(block, (textureLod(uKitA, vec3(uv + d * up * s, layer), lod).a - base - up * s) * (1.0 - 0.5 * s)); }
    kSun = 1.0 - smoothstep(0.03, 0.20, block) * 0.85 * fade;
  }
#endif
  return uv;
}
`;
const FRAG_MAP = /* glsl */`
{
  kCover = roofed(vKPos);
  kRain = uWet * (1. - kCover); // 屋頂下的石板與木板不被雨打濕
  float kl = floor(vKLayer + 0.5), kd = distance(cameraPosition, vKPos); kFar = step(70.0, kd); vec3 ks = uKitS[int(kl)]; bool scan = ks.z > 0.5;
  vec2 kUv = vKUv * ks.x, kdx = dFdx(kUv), kdy = dFdy(kUv); if (ks.y > 0.0 && uRelief > 0.0 && kd < 18.0) kUv = kRelief(kUv, kl, ks.y, kdx, kdy, kd);
#ifdef DOUBLE_SIDED
  // Cracks between a pane and its arch look into the hollow house: show the dark inside of the far wall, not the sky
  // behind it. Under a roof, or close by, inner sides stay open so the camera never gets stuck behind them.
  if (!gl_FrontFacing) { if (uSkyBox.w < 0.5 || kd < 5.0 || abs(vKNrm.y) > 0.5 * length(vKNrm) || textureLod(uSkyH, (cameraPosition.xz - uSkyBox.xy) / uSkyBox.z + 0.5, 0.0).r > cameraPosition.y) discard; kBack = 0.10; }
#endif
  kdx *= 0.78; kdy *= 0.78; // a little sharper than the driver's choice; multisampling and the last pass keep it still
  kAlb = textureGrad(uKitA, vec3(kUv, kl), kdx, kdy); vec2 nxy = textureGrad(uKitN, vec3(kUv, kl), kdx, kdy).rg * 2.0 - 1.0;
  if (ks.y > 0.0 && kd < 110.0) kCav = clamp(1.0 - (textureGrad(uKitA, vec3(kUv, kl), kdx * 14.0 + 0.012, kdy * 14.0 + 0.012).a - kAlb.a) * 1.5, 0.30, 1.0); kTn = vec3(nxy.x, -nxy.y, sqrt(max(0.04, 1.0 - dot(nxy, nxy))));
  vec4 kp = uKitP[int(kl)]; float kr = mix(kp.x, kp.y, kAlb.a); vec3 c = kAlb.rgb * vKTint.rgb; bool paved = kl == ${KIT_INDEX.flagstone}.0 || kl == ${KIT_INDEX.paving_blocks}.0 || kl == ${KIT_INDEX.cobble_rough}.0;
  if (paved && scan) c = kAlb.rgb * mix(vKTint.rgb, vec3(0.80, 0.72, 0.61), 0.82); // colour belongs to whole stones, not to the plan's tiles
  float kcl = kp.w; if (scan) kr = clamp(kr + (0.22 - dot(c, vec3(0.3, 0.59, 0.11))) * 0.35, 0.4, 1.0); vec3 kN = normalize(vKNrm); vec2 kws = abs(kN.y) > 0.6 ? vKPos.xz : vec2(vKPos.x + vKPos.z, vKPos.y);
  // The scans carry their own large stains, and those repeat with the tile: take them out and let the place decide where dirt lies.
  if (scan && kd < 90.0 && abs(vKNrm.y) < 0.6 * length(vKNrm) && kp.w < 2.5) { vec3 lo = textureLod(uKitA, vec3(kUv, kl), 6.0).rgb, all_ = textureLod(uKitA, vec3(kUv, kl), 10.0).rgb; { vec3 L3 = vec3(0.3, 0.55, 0.15); kAlb.rgb *= 1.0 + 0.45 * smoothstep(0.85, 0.35, dot(kAlb.rgb, L3) / max(dot(lo, L3), 0.01)); } kAlb.rgb *= mix(vec3(1.0), clamp(all_ / max(lo, vec3(0.01)), 0.6, 1.7), 0.75 * (1.0 - smoothstep(60.0, 90.0, kd))); c = kAlb.rgb * vKTint.rgb; }
  float patina = 0.0;
  // Arrises: where the surface turns within a few centimetres it is rubbed, chipped and catches the light.
  float kEdge = kd < 34.0 ? smoothstep(9.0, 26.0, length(fwidth(kN)) / max(length(fwidth(vKPos)), 1e-4)) * (1.0 - smoothstep(16.0, 34.0, kd)) : 0.0;
  // 風化：大尺度明暗、縫隙積垢、石牆雨痕與苔；近看時疊一層細部法線
  if (kcl > 0.5 && kcl < 2.5) {
    patina = kNoise(kws * 0.11 + 3.7) * 0.6 + kNoise(kws * 0.47 + 11.0) * 0.4 - 0.5; float big = patina; c *= 1.0 + big * (scan ? 0.20 : kcl < 1.5 ? 0.62 : 0.42); kr = clamp(kr - big * 0.16, 0.05, 1.0); c *= mix(vec3(0.60, 0.57, 0.53), vec3(1.0), smoothstep(0.10, 0.75, vKTint.a));
    if (kcl < 1.5) {
      float side = 1.0 - smoothstep(0.25, 0.65, abs(kN.y)), run = kNoise(vec2((vKPos.x + vKPos.z) * 1.7, vKPos.y * 0.085)) * 0.6 + kFine(vec2((vKPos.x + vKPos.z) * 4.9, vKPos.y * 0.21)) * 0.4; float rivulet = side * smoothstep(.48,.76,run + .13*patina);
      c *= 1. - rivulet*(.17+.31*kRain);
      kr = mix(kr,.33,rivulet*kRain*.82);
      float mn = kNoise(kws * 1.15 + 7.0) * 0.5 + kFine(kws * 4.7) * 0.3 + kFine(kws * 17.0) * 0.2, ms = smoothstep(0.50, 0.74, mn + (1.0 - vKTint.a) * 0.22 + (kN.y - 0.55) * 0.12) * smoothstep(0.15, 0.85, kN.y) * smoothstep(17.8, 20.0, vKPos.y); c = mix(c, vec3(0.062, 0.070, 0.030) * (0.55 + 0.9 * mn), ms * (scan ? 0.24 : 0.62)); kr = mix(kr, 0.95, ms * 0.7); c = mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))), c, 0.86);
    }
  }
  kSky = skyOpen(vKPos, normalize(vKNrm));
  // Under an arch or a jetty the sky map shows a roof right in front of the wall: light only comes in low, from the front.
  if (abs(kN.y) < 0.7 && kd < 140.0) { float a1 = textureLod(uSkyH, (vKPos.xz + kN.xz * 2.6 - uSkyBox.xy) / uSkyBox.z + 0.5, 0.0).r; kNook = uSkyBox.w * (smoothstep(0.6, 2.2, -kSky.z) * 0.6 + smoothstep(0.6, 2.2, a1 - vKPos.y) * 0.4); kSky.x *= 1.0 - 0.62 * kNook; kSky.y *= 1.0 - 0.6 * kNook; skyWall *= 1.0 - 0.9 * kNook; skyLamp = skyLamp * (1.0 - 0.35 * kNook) + 0.09 * kNook * uSkyBox.w; }
  // Wall feet: splashed earth and damp, higher where the stone is hollow. Follows the ground, never the texture.
  if (scan && abs(kN.y) < 0.6 && kSky.z < 2.4) {
    float splash = 1.0 - smoothstep(0.05, 0.55 + 1.5 * kNoise(kws * vec2(0.9, 0.4) + 2.0), max(kSky.z, 0.0) + kAlb.a * 0.25);
    c = mix(c, c * vec3(0.40, 0.375, 0.31) + vec3(0.004, 0.006, 0.001), splash * 0.86); c = mix(c, vec3(0.055, 0.070, 0.028) * (0.6 + 0.9 * kFine(kws * 13.0)), splash * smoothstep(0.46, 0.66, kNoise(kws * vec2(0.7, 1.3) + 17.0) + 0.10 - 0.16 * kAlb.a) * smoothstep(-0.6, -0.1, kSky.z) * 0.55); kr = mix(kr, 0.93, splash * 0.5);
  }
  if (paved && scan) { kPave = 1.0; { vec3 mean = textureLod(uKitA, vec3(kUv, kl), 7.0).rgb * mix(vKTint.rgb, vec3(0.80, 0.72, 0.61), 0.82); float l0 = dot(c, vec3(0.3, 0.55, 0.15)), l1 = dot(mean, vec3(0.3, 0.55, 0.15)); c *= 1.0 + 0.75 * smoothstep(0.90, 0.30, l0 / max(l1, 0.01)); }
    // No two setts are cut from the same block, and the bed under them has sunk unevenly.
    bool fine = kd < 60.0; float sett = fine ? kFine(vKPos.xz * 3.3 + 40.0) * 0.6 + kFine(vKPos.xz * 7.7) * 0.4 : 0.5; c *= vec3(1.17, 1.05, 0.88) * mix(vec3(0.90, 0.91, 0.93), vec3(1.10, 1.07, 1.03), smoothstep(0.25, 0.75, sett));
    if (fine) { float e = 0.35, b0 = kNoise(vKPos.xz * 0.8), bx = kNoise((vKPos.xz + vec2(e, 0.0)) * 0.8), bz = kNoise((vKPos.xz + vec2(0.0, e)) * 0.8); kTn.xy += vec2(b0 - bx, bz - b0) * 0.28; }
    // Feet polish the lanes and leave earth in the joints; damp lies where nobody walks.
    float lane = kNoise(vKPos.xz * 0.09 + 4.0) * 0.6 + kNoise(vKPos.xz * 0.31) * 0.4, joint = 1.0 - smoothstep(0.12, 0.50, kAlb.a), worn = smoothstep(0.42, 0.66, lane);
    c = mix(c, vec3(0.150, 0.135, 0.112), joint * (0.18 + 0.16 * (1.0 - worn)));
    // Earth carried in from the streets lies across the borders of the patterns; grass and moss keep to joints nobody treads.
    float silt = smoothstep(0.50, 0.78, kNoise(vKPos.xz * 0.23 + 31.0) * 0.55 + (fine ? kNoise(vKPos.xz * 1.3) * 0.25 + kFine(vKPos.xz * 6.0) * 0.12 : 0.185) + joint * 0.22);
    c = mix(c, vec3(0.135, 0.112, 0.084) * (fine ? 0.75 + 0.5 * kFine(vKPos.xz * 9.0) : 1.0), silt * 0.12 * (1.0 - 0.6 * worn));
    c = mix(c, vec3(0.052, 0.070, 0.026), joint * (1.0 - worn) * smoothstep(0.48, 0.68, kNoise(vKPos.xz * 0.52 + 13.0)) * 0.14); c *= mix(vec3(0.92, 0.93, 0.94), vec3(1.05, 1.03, 0.99), worn);
    kr = mix(kr, 0.40, worn * (1.0 - joint) * 0.85);
    // Under a low sun every grain of a strong normal map turns half gold, half blue, and the slab looks brushed. Tops stay calm; joints keep their edge.
    kTn.xy *= mix(kl == ${KIT_INDEX.cobble_rough}.0 ? 0.72 : 0.40, 1.0, smoothstep(0.15, 0.8, joint)) * mix(1.0, 0.8, worn); kSun = mix(1.0, kSun, kl == ${KIT_INDEX.cobble_rough}.0 ? 0.75 : 0.40);
    // Along a wall foot the broom never reaches: earth, moss and the drip line of the eaves.
    if (kd < 45.0 && uSkyBox.w > 0.5) { float foot = smoothstep(0.7, 2.6, textureLod(uSkyH, (vKPos.xz - uSkyBox.xy) / uSkyBox.z + 0.5, 1.5).r - vKPos.y);
      foot *= smoothstep(0.30, 0.62, kNoise(vKPos.xz * 0.9 + 3.0) * 0.6 + kFine(vKPos.xz * 5.0) * 0.25 + joint * 0.25) * (1.0 - smoothstep(28.0, 45.0, kd));
      c = mix(c, mix(vec3(0.098, 0.082, 0.060), vec3(0.062, 0.068, 0.036), smoothstep(0.42, 0.62, kNoise(vKPos.xz * 0.6 + 21.0))) * (0.7 + 0.6 * kFine(vKPos.xz * 11.0)), foot * 0.20); kr = mix(kr, 0.95, foot * 0.4); }
    float damp = smoothstep(0.30, 0.16, lane + (kAlb.a - 0.5) * 0.12); damp *= 0.25 + 0.75 * kRain; c *= mix(vec3(1.0), vec3(0.62, 0.65, 0.68), damp); kDamp = damp; kr = mix(kr, 0.34, damp);
    // Swept every morning: the setts read as one worn floor, a shade darker than the walls, with soft joints.
    c = mix(vec3(dot(c, vec3(0.3, 0.55, 0.15))) * vec3(1.10, 1.0, 0.84), c, 0.35) * vec3(0.86, 0.80, 0.71); kTn.xy *= 0.95;
  } else if (scan && kcl > 0.5 && kcl < 1.5 && abs(kN.y) < 0.6) {
    // Each house comes from its own cart of stone; courses differ a little, and rain draws streaks below the eaves.
    float upright = 1.0 - smoothstep(0.14, 0.24, abs(kN.y)); // blocks and joints belong to walls: on a steep roof they lay across the slates
    float cart = kNoise(floor(vKPos.xz / 14.0) * 3.7 + 1.0), course = kNoise(vec2(floor(vKPos.y / 0.42) * 7.3, (vKPos.x + vKPos.z) * 0.9));
    c = mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))), c, 0.74); c *= mix(vec3(0.92, 0.96, 1.02), vec3(1.06, 1.0, 0.92), smoothstep(0.28, 0.72, kNoise(vKPos.xz * 0.045 + 9.0))) * (0.93 + 0.10 * cart) * (0.95 + 0.10 * course); { vec2 bw = vec2((vKPos.x + vKPos.z) / 0.74, vKPos.y / 0.42); bw.x += 0.5 * mod(floor(bw.y), 2.0); float one = fract(sin(dot(floor(bw), vec2(12.99, 78.23))) * 437.5); c *= mix(vec3(1.0), mix(vec3(0.94, 0.94, 0.95), vec3(1.05, 1.04, 1.02), one), upright); }
    c *= mix(vec3(1.0), vec3(1.10, 1.07, 1.0), smoothstep(0.62, 0.9, kAlb.a)); c *= 1.0 + kEdge * (0.24 * kFine(kws * 6.0) - 0.06);
    c *= mix(0.80, 1.0, smoothstep(0.05, 0.42, kAlb.a)); kCav = max(kCav, 0.62);
    if (kl == ${KIT_INDEX.dressed_stone}.0) {
      c = mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))), c, 0.62) * vec3(1.20, 1.18, 1.15);
      // Mouldings are cut from single stones: a thin joint every half metre, every block a shade of its own.
      float along = vKUv.x / 0.71 + 0.37, blk = floor(along), px = fwidth(along), jd = abs(fract(along + 0.5) - 0.5), near = (1.0 - smoothstep(0.05, 0.22, px)) * upright;
      c *= 1.0 + near * (0.20 * (fract(sin(blk * 12.99 + floor(vKPos.y * 0.2) * 3.1) * 437.5) - 0.5)); c = mix(c, c * vec3(0.60, 0.57, 0.53), near * (1.0 - smoothstep(0.004, 0.014 + px * 0.7, jd)) * (0.55 + 0.45 * kNoise(kws * 5.0)));
      float soot = smoothstep(0.40, 0.75, kNoise(kws * vec2(1.3, 0.5) + 6.0)); c *= mix(vec3(1.0), vec3(0.70, 0.69, 0.68), soot * 0.6);
    }
  } else if (scan && (kl == ${KIT_INDEX.roof_slate}.0 || kl == ${KIT_INDEX.roof_shingle}.0)) {
    // Old roofs: tiles from many batches, pale lichen in rounds, moss gathering low on the slope and in the shade.
    float batch = kNoise(vKUv * vec2(9.0, 7.0)) * 0.6 + kFine(vKUv * vec2(23.0, 7.0) + 5.0) * 0.4, l = dot(c, vec3(0.3, 0.59, 0.11));
    c *= mix(vec3(0.72, 0.74, 0.80), vec3(1.18, 1.10, 1.00), batch);
    float lichen = smoothstep(0.52, 0.82, kNoise(kws * 1.7 + 3.0) * 0.62 + kFine(kws * 7.9) * 0.38), moss = smoothstep(0.52, 0.90, kNoise(kws * 0.55 + 8.0) * 0.6 + kFine(kws * 3.1) * 0.25 + (1.0 - kAlb.a) * 0.25);
    c = mix(c, vec3(0.30, 0.30, 0.20) * (0.6 + l * 2.0), lichen * 0.15); c = mix(c, vec3(0.085, 0.098, 0.040), moss * 0.34); if (kd > 18.0) { float far_ = smoothstep(18.0, 34.0, kd); c *= mix(1.0, mix(0.50, 1.16, smoothstep(0.15, 0.60, kAlb.a)), far_); kTn.xy *= 1.0 + 0.9 * far_; } if (kl == ${KIT_INDEX.roof_shingle}.0) c *= vec3(1.12, 0.96, 0.90); kr = mix(kr, 0.95, max(lichen, moss));
  } else if (scan && kl == ${KIT_INDEX.plaster_aged}.0) {
    c = mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))) * vec3(1.05, 1.0, 0.91), c, 0.66);
    c.g = max(c.g, (c.r + c.b) * 0.475); // limewash in the shade is grey, never purple
    float worn = kNoise(kws * 0.6 + 2.0) * 0.55 + kFine(kws * 2.7) * 0.3 + kFine(kws * 9.0) * 0.15, run = kNoise(vec2((vKPos.x + vKPos.z) * 3.1, vKPos.y * 0.25));
    c *= mix(vec3(0.70, 0.66, 0.60), vec3(1.08, 1.05, 1.0), smoothstep(0.28, 0.62, worn)) * mix(1.0, 0.66, smoothstep(0.52, 0.85, run)) * (0.86 + 0.22 * kNoise(kws * 0.23 + 17.0)); c = mix(c, vec3(0.20, 0.155, 0.11), smoothstep(0.72, 0.78, worn) * 0.6);
  }
  // 全體色調：石材偏暖、暗部更沉，鉛條窗降低天空藍
  if (kcl == 1.0) { bool pavement_ = paved;
    c *= vec3(0.73, 0.77, 0.82); if (!pavement_ && kd < 200.0 && kN.y > 0.9 && uSkyBox.w > 0.5) c = dot(c, vec3(0.3, 0.55, 0.15)) * vec3(0.98, 0.84, 0.66); // kerbs and slabs are the grey-brown of the floor, not chalk lines
    // 雨水在鋪面的凹處聚集，凸起處保留乾燥的粗糙度。
    // Height in paving layers runs in the opposite direction to roughness.
    bool pavement = kl == ${KIT_INDEX.flagstone}.0 || kl == ${KIT_INDEX.paving_blocks}.0 || kl == ${KIT_INDEX.cobble_rough}.0;
    float height = pavement || scan ? kAlb.a : 1.-kAlb.a;
    float catchment = (.5-height)*.49 + (1.-vKTint.a)*.26 - patina;
    float flatness = smoothstep(.76,.99,kN.y);
    float damp = smoothstep(-.27,.22,catchment)*flatness*((pavement ? .05 : .19)+.81*kRain);
    kPool = smoothstep(.13,.21,catchment+.13*kRain) * flatness * kRain * (1.-smoothstep(32.,83.,kd));
    c *= mix(vec3(1.),vec3(.53,.59,.64),damp);
    kr = mix(kr,.33,damp);
    kTn.xy *= 1.14; if (pavement) kr = max(kr, mix(mix(0.56, 0.34, kDamp), 0.0, kRain));
  } else if (kcl == 2.0 || kl == ${KIT_INDEX.wood_light.toFixed(1)}) {
    // 舊木油色沉入紋理，風乾表面泛灰。
    float grain = scan ? .55 : smoothstep(0.29, 0.78, kAlb.a);
    c *= mix(vec3(0.63, 0.49, 0.42), vec3(0.88, 0.86, 0.85), grain);
    kr = mix(kr, 0.42 + 0.4 * grain, 0.44);
    if (!scan && (kl == ${KIT_INDEX.planks_deck}.0 || kl == ${KIT_INDEX.wood_weathered}.0 || kl == ${KIT_INDEX.timber_dark}.0)) {
      float stain = smoothstep(.22,.69,grain - patina + .18*(1.-vKTint.a));
      c *= mix(vec3(1.11,1.05,.97),vec3(.69,.59,.51),stain);
      kTn.xy *= 1.+.32*stain;
      kr = mix(kr,.27,stain*smoothstep(.2,.95,kN.y)*kRain);
    }
  } else if (kcl == 3.0) {
    // 鏽蝕區失去金屬反射，拋光面仍能接到天光。
    // Calm the baked speckle: metal is one colour, worn bright on the raised parts, dull only in the hollows.
    c = mix(c, vec3(dot(c, vec3(0.3, 0.59, 0.11))) * vKTint.rgb, 0.35); float pits = kNoise(kws * 2.3) * 0.5 + kFine(kws * 9.0) * 0.2 + kAlb.a * 0.30;
    kOxide = smoothstep(0.58, 0.86, pits + (1.0 - vKTint.a) * 0.42);
    bool copper = kl == ${KIT_INDEX.bronze.toFixed(1)} || kl == ${KIT_INDEX.copper_kettle.toFixed(1)};
    float wear = 0.80 + 0.40 * kFine(kws * 4.1 + 3.0);
    c = copper ? mix(vec3(0.40, 0.250, 0.088), vec3(0.95, 0.72, 0.34), kEdge * (0.35 + 0.65 * kFine(kws * 11.0))) * mix(0.42, 1.0, smoothstep(0.35, 0.95, vKTint.a)) * wear * mix(1.0, 0.72 + 0.56 * clamp(dot(c, vec3(1.4)), 0.0, 1.0), 0.6) : mix(c * 0.62, vec3(0.070, 0.068, 0.066) * wear, 0.55);
    c = mix(c, copper ? vec3(0.060,0.118,0.102) : vec3(0.095,0.052,0.032), kOxide * 0.66);
    if (copper && kN.y > 0.9) { float trod = smoothstep(0.35, 0.75, kNoise(kws * 0.8) * 0.6 + kFine(kws * 5.0) * 0.4); c = mix(vec3(0.050, 0.040, 0.030), c * 0.62, 0.25 + 0.6 * trod); kOxide *= 1.0 - trod; float line = min(abs(fract(kws.x * 0.7071 + kws.y * 0.7071) - 0.5), abs(fract(kws.x * 0.7071 - kws.y * 0.7071) - 0.5)); c *= 0.35 + 0.65 * smoothstep(0.012, 0.030, line); kTn.xy *= 0.25; }
    kr = mix(mix(0.38, 0.20, kNoise(kws * 3.0)) - 0.08 * kEdge, 0.74, kOxide); kTn.xy *= 0.45;
  } else if (kl == ${KIT_INDEX.canvas.toFixed(1)} || kl == ${KIT_INDEX.burlap.toFixed(1)}) {
    vec2 thread = 6.283185 * vKUv * 123.0; if (!scan) {
    vec2 fade = 1.0 - smoothstep(vec2(0.10), vec2(0.48), (abs(kdx) + abs(kdy)) * 123.0);
    kTn.xy += sin(thread) * fade * 0.20; }
    c *= (0.70 + 0.32 * kNoise(vKUv * 2.2)) * mix(0.65, 1.0, vKTint.a);
    kNap = .6+.4*vKTint.a;
    kr = 0.89;
  }
  if (vKLayer > 35.5 && vKLayer < 38.5) { float gl = dot(c, vec3(0.3, 0.59, 0.11)); c = mix(vec3(gl), c, 0.62) * vec3(0.86, 0.80, 0.70); } // 岩頂草皮壓到和地形草地同一個色調
  if (kl == ${KIT_INDEX.window_leaded.toFixed(1)}) { c = mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))), c, 0.35) * vec3(0.62, 0.60, 0.54); kr = max(kr, 0.30); }
  if (kd < 9.0 && kcl > 0.5) { vec2 dn = textureGrad(uKitN, vec3(kUv * 5.3, kl), kdx * 5.3, kdy * 5.3).rg * 2.0 - 1.0; kTn.xy += vec2(dn.x, -dn.y) * (scan ? 0.20 : 0.42) * (1.0 - kd / 9.0); }
  if (kl == ${KIT_INDEX.crystal.toFixed(1)}) {
    // 水晶：沿視線折射偏移取第二層當作內部紋理，邊緣與內部裂面透光
    vec3 kv = normalize(cameraPosition - vKPos); float nv = clamp(dot(kv, kN), 0.0, 1.0); vec2 off = (kv.xz * vec2(1.0, 0.4) + vec2(0.0, kv.y)) * 0.16; vec3 in1 = textureGrad(uKitA, vec3(vKUv * 0.62 - off, kl), kdx, kdy).rgb, in2 = textureGrad(uKitA, vec3(vKUv * 0.31 - off * 2.2 + 0.37, kl), kdx, kdy).rgb; float depthK = dot(in1 * in2, vec3(0.5)); vec3 tn = vKTint.rgb;
    c = mix(kAlb.rgb, in1, 0.5 * nv) * tn * mix(0.42, 0.80, depthK); kr = mix(0.07, 0.42, kAlb.a); kThin = 0.6;
    // Cut faces: each facet bends the eye ray its own way, so neighbours flash and darken as you walk past.
    vec3 fn = normalize(cross(dFdx(vKPos), dFdy(vKPos))); if (dot(fn, kv) < 0.0) fn = -fn; vec3 bent = refract(-kv, fn, 0.66); float flash = pow(max(dot(bent, normalize(vec3(-0.35, 0.72, 0.45))), 0.0), 6.0) + 0.5 * pow(max(dot(reflect(bent, vec3(0.0, 1.0, 0.0)), normalize(vec3(0.6, 0.35, -0.5))), 0.0), 9.0);
    // Fractures and clouds hang at three depths inside the stone; the body darkens towards its heart.
    vec3 q = vKPos * 2.6, slip = bent / max(dot(-fn, bent), 0.25); float veins = 0.0, cloud = 0.0;
    for (int i = 1; i < 4; i++) { vec3 w = q + slip * float(i) * 0.42; vec2 e = vec2(w.x + w.z * 0.7, w.y * 0.55 + w.z * 0.3) * (0.8 + 0.5 * float(i)); float a = kNoise(e + float(i) * 9.1), b = kNoise(e * 2.3 + a * 2.0); veins += smoothstep(0.055, 0.0, abs(b - 0.5)) * smoothstep(0.45, 0.75, a) / float(i); cloud += a / 3.0; }
    // What the eye meets behind each facet: the sky or the ground, bent on the way in, thrown back once inside, dyed by the way through.
    vec3 fb = normalize(vec3(-fn.z, 0.35 * fn.y + 0.2, fn.x)), sunD = uAirSun; float inward = max(dot(-fn, bent), 0.15), day = 1.0 - smoothstep(0.35, 0.95, uLampPower);
    vec3 seen = mix(gemSky(bent, sunD), gemSky(reflect(bent, fb), sunD), 0.55), dye = exp(-(vec3(1.05) - min(tn, vec3(1.0))) * (1.5 + 3.2 * nv + 1.4 * cloud));
    float fz = 0.05 + 0.95 * pow(1.0 - clamp(dot(fn, kv), 0.0, 1.0), 4.0);
    c *= 0.05; kr = 0.06; kTn.xy *= 0.12;
    kGlowC = (seen * dye * (0.10 + 0.55 * cloud * cloud) * 0.62 + gemSky(reflect(-kv, fn), sunD) * fz * 0.75) * mix(0.30, 1.0, day) + tn * (veins * 0.05 + 0.07 * cloud + (1.0 - day) * 0.55 * (0.4 + flash)) + vec3(0.75, 0.9, 1.0) * kEdge * 0.35 * day;
  }
  if (kl == ${KIT_INDEX.fallen_plate.toFixed(1)}) { float on = smoothstep(0.52, 0.66, kNoise(kws * 0.13 + 5.0) * 0.7 + kNoise(kws * 0.031) * 0.3); kGlowC = vec3(0.20, 0.68, 1.0) * (1.0 - smoothstep(0.05, 0.16, kAlb.a)) * on * (0.75 + 0.25 * sin(uTime * 1.3 + vKPos.y * 0.8)); }
  if (kl == ${KIT_INDEX.crest_cloth.toFixed(1)}) c = mix(kAlb.rgb * 0.9, c, smoothstep(0.38, 0.62, kAlb.a));
  // 鹽晶：白色與琥珀色晶塊交錯，表面較亮
  if (kl == ${KIT_INDEX.salt_rock.toFixed(1)}) { vec3 w = vKPos; float a = kNoise(w.xz * 0.31 + w.y * 0.23) * 0.6 + kNoise(vec2(w.x + w.y, w.z - w.y) * 0.83) * 0.4; c = mix(c * vec3(1.06, 1.05, 1.03), c * vec3(1.12, 0.80, 0.55), smoothstep(0.55, 0.8, a) * 0.6); kr = mix(0.16, 0.6, kAlb.a); kThin = 1.0; }
  // 峽壁與窟頂共用世界空間的沉積層，跨過模型的 UV 接縫。
  if (kl == ${KIT_INDEX.cliff_pale.toFixed(1)} || kl == ${KIT_INDEX.cliff_dark.toFixed(1)} || kl == ${KIT_INDEX.salt_rock.toFixed(1)} || kl == ${KIT_INDEX.grass_turf.toFixed(1)}) {
    bool halite = kl == ${KIT_INDEX.salt_rock.toFixed(1)};
    vec3 p = bendJoints(vKPos) / 9.0;
    // Smoothed normals on a thin rim can point up while the face is sheer:
    // project along the real face, otherwise the pattern smears down the wall.
    vec3 face = cross(dFdx(vKPos), dFdy(vKPos)); face = dot(face,face) > 0. ? normalize(face) : kN; if (dot(face,kN) < 0.) face = -face;
    face = normalize(mix(kN, face, .8)); kFace = face;
    vec3 weights = face * face; weights *= weights; weights /= dot(weights, vec3(1.0)); kWall = weights;
    float rock = ${KIT_INDEX.cliff_pale.toFixed(1)}; // 與四周地形同一種岩石
    vec3 relief = texture(uKitA, vec3(p.zy, rock)).rgb * weights.x
                + texture(uKitA, vec3(p.xz, rock)).rgb * weights.y
                + texture(uKitA, vec3(p.xy, rock)).rgb * weights.z;
    float stratum = kNoise(vec2(dot(p.xz, vec2(0.36,0.21)), p.y * 2.7 + 1.8 * relief.r));
    float band = smoothstep(0.57, 0.82, stratum);
    vec3 mineral = mix(vec3(0.54,0.62,0.68), vec3(1.10,1.03,0.90), band);
    if (halite) {
      c = mix(c, vec3(dot(c, vec3(0.30,0.59,0.11))), 0.54);
      c *= (0.42 + 1.45 * relief) * mineral;
      // Calcite veins cut through the large sediment bands. Use existing
      // triplanar detail to break their glints and let them fade at range.
      float nearSalt=1.-smoothstep(12.,64.,kd);
      float facet=abs(fract(stratum*4.+relief.g*1.23+.31*relief.b)-.5);
      float vein=(1.-smoothstep(.018,.095,facet))*nearSalt;
      float patina=smoothstep(.38,.81,relief.r+.22*(1.-kN.y));
      c*=mix(vec3(.84,.96,1.06),vec3(1.13,1.02,.91),patina);
      c+=vec3(.135,.149,.146)*vein*(.4+.6*band);
      kr = mix(mix(.73,.29,band),.21,vein);
      weatherRock(vKPos,kN,kd,kRain,c,kr);
    } else {
      // The unwrap is stretched on undercut and hand-cut faces. Take colour and
      // relief from the world instead, at the scale of the surrounding cliffs.
      vec3 q = vKPos / 43.0;
      vec3 broad = texture(uKitA, vec3(q.zy, rock)).rgb * weights.x
                 + texture(uKitA, vec3(q.xz, rock)).rgb * weights.y
                 + texture(uKitA, vec3(q.xy, rock)).rgb * weights.z;
      if (kd < 160.0) { vec3 f = vKPos / 2.3; vec3 fine = texture(uKitA, vec3(f.zy, rock)).rgb * weights.x + texture(uKitA, vec3(f.xz, rock)).rgb * weights.y + texture(uKitA, vec3(f.xy, rock)).rgb * weights.z; relief *= mix(vec3(1.0), vec3(clamp(dot(fine, vec3(0.2126, 0.7152, 0.0722)) / 0.224, 0.45, 1.7)), 0.30 * (1.0 - smoothstep(70.0, 160.0, kd))); }
      c = mix(relief, relief * dot(broad, vec3(0.2126, 0.7152, 0.0722)) / 0.224, 0.45) * vKTint.rgb * mineral * (kl == ${KIT_INDEX.cliff_dark.toFixed(1)} ? .82 : 1.);
      vec2 nx = texture(uKitN, vec3(p.zy, rock)).rg * 2.0 - 1.0, ny = texture(uKitN, vec3(p.xz, rock)).rg * 2.0 - 1.0, nz = texture(uKitN, vec3(p.xy, rock)).rg * 2.0 - 1.0;
      vec3 bump = vec3(0.0, -nx.y, nx.x) * weights.x + vec3(ny.x, 0.0, -ny.y) * weights.y + vec3(nz.x, -nz.y, 0.0) * weights.z;
      kCliffN = bump - kN * dot(kN, bump); kCliff = 1.0;
      kr = 0.91;
      // Inside the gorge the stairs and landings are cut from the same sandstone as the cliffs (world-scene.js).
      float gorge = kl == ${KIT_INDEX.grass_turf.toFixed(1)} ? 0.0 : step(abs(vKPos.x), 170.0) * step(abs(vKPos.z), 330.0);
      if (gorge > 0.5) c = relief * rockHue(vKPos) * (0.80 + 0.36 * kNoise(vec2(vKPos.x * 0.22 + vKPos.z * 0.19, vKPos.y * 0.55)));
      else weatherRock(vKPos, kN, kd, kRain, c, kr);
      // 岩頂的草只長在站得住土的平緩處。逐像素依坡度過渡，草與岩石才不會沿著三角形邊緣切成鋸齒；草色和外圍草地用同一套算式。
      bool sod = kl == ${KIT_INDEX.grass_turf.toFixed(1)};
      float open = sod ? 1.0 : smoothstep(58.0, 66.0, vKPos.y) * (1.0 - kCover) * smoothstep(0.30, 0.60, vKTint.a);
      if (open > 0.0) {
        vec2 w = vKPos.xz; float g0 = kNoise(w / 210.0), g1 = kNoise(w / 61.0), g2 = kNoise(w / 17.0), g4 = kNoise(w * 1.1), rag = (kNoise(w / 4.3) - 0.5) * 0.16 + (g4 - 0.5) * 0.14 + (relief.g - 0.3) * 0.3;
        float turf = open * smoothstep(0.62, 0.80, kN.y + rag);
        if (turf > 0.0) {
          vec3 blade = texture(uKitA, vec3(w / 2.9, ${KIT_INDEX.grass_turf.toFixed(1)})).rgb, far = texture(uKitA, vec3(w * 0.061, ${KIT_INDEX.grass_turf.toFixed(1)})).rgb;
          float lum = dot(mix(blade, far, 0.4), vec3(0.3, 0.59, 0.11));
          vec3 tone = mix(vec3(0.221, 0.223, 0.098), vec3(0.254, 0.217, 0.079), smoothstep(0.55, 0.40, g1 * 0.6 + g2 * 0.4))
            * mix(vec3(0.60, 0.60, 0.44), vec3(0.74, 0.62, 0.46), smoothstep(0.30, 0.66, g0 * 0.35 + g1 * 0.40 + g2 * 0.25)) * (0.74 + 0.40 * g2);
          c = mix(c, tone * (0.45 + 0.55 * clamp(lum / 0.11, 0.2, 2.2)) * (0.72 + 0.56 * g4) * vec3(0.50, 0.60, 0.50), turf); kr = mix(kr, 0.95, turf); kCliffN *= 1.0 - 0.7 * turf;
        }
      }
    }
  }
  // Stagger courses on slate and shakes. Use the original roof UVs so a
  // return, dormer or rotated windmill gets its own slope and grain.
  if (!scan && (kl == ${KIT_INDEX.roof_slate}.0 || kl == ${KIT_INDEX.roof_shingle}.0)) {
    vec2 tile = vKUv*vec2(11.,9.);
    tile.x += .5*mod(floor(tile.y),2.);
    vec2 f = fract(tile);
    float clear = 1.-smoothstep(.11,.40,length((abs(kdx)+abs(kdy))*10.));
    float edge = min(min(f.x,1.-f.x),f.y);
    float split = 1.-smoothstep(.012,.071,edge);
    float shade = kHash(floor(tile));
    c *= mix(1.,(.73+.52*shade)*(1.-.57*split),clear);
    kTn.y += clear*(.29*split-.08);
    kr = mix(kr,.37+.34*shade,clear*.65);
  }
  if (kl == ${KIT_INDEX.window_leaded}.0 || kl == ${KIT_INDEX.stained_glass}.0) {
    vec2 pane = fract(vKUv*6.);
    float glass = smoothstep(.012,.06,min(min(pane.x,1.-pane.x),min(pane.y,1.-pane.y)));
    vec3 eye = normalize(cameraPosition-vKPos);
    float sky = smoothstep(-.15,.8,reflect(-eye,kN).y);
    if (kl == ${KIT_INDEX.window_leaded}.0) {
      // The leads are the dark lines of the picture itself, a lozenge pattern: each pane stands a little crooked and
      // shows its own piece of bright sky, or of the dark house across the street.
      float pane = dot(kAlb.rgb, vec3(0.3, 0.59, 0.11)); glass = smoothstep(.035, .10, pane);
      float up = reflect(-eye, normalize(kN + vec3(.6, 1., -.6) * (pane - .16) * .5)).y, rim = mix(.75, .10, kSky.x), g = 1. - max(dot(kN, eye), 0.);
      c = mix(c, c * vec3(.62, .72, .80) + vec3(.40, .47, .56) * smoothstep(rim - .3, rim + .3, up) * (.35 + .65 * g * g) * mix(1.0, 0.30, smoothstep(6.0, 16.0, kd)), glass * .80);
    } else c = mix(c,c*vec3(.58,.74,.83)+vec3(.09,.14,.19)*sky,glass*.72);
    kr = mix(.63,.19,glass);
  }
  // Regional cloth, cut stone and glazing share a dye, not a global tint.
  if (vKDye.r > 0.) {
    vec3 pigment = vKDye / max(max(vKDye.r,vKDye.g),vKDye.b);
    if (kl == ${KIT_INDEX.canvas}.0 || kl == ${KIT_INDEX.crest_cloth}.0) {
      bool heraldry = kl == ${KIT_INDEX.crest_cloth}.0;
      float light = dot(c,vec3(.30,.59,.11));
      vec3 warp = vec3(.13)+1.75*pigment;
      float ink = heraldry ? smoothstep(.38,.62,kAlb.a) : .44;
      // Standards already have a raised brass emblem. Keep the field clear.
      bool standard = vKMix.x>0. && vKMix.x<.004;
      if (standard) { ink=.86; warp=vec3(.034)+pigment*1.32; }
      float plain = smoothstep(.49,.95,light);
      c = mix(c,warp*max(light,.048),ink*(.84-.38*plain));
      // Filter the gold lozenges and paired selvage bands before subpixel scale.
      vec2 repeatUV = vKUv * vec2(6.,2.);
      vec2 cell = abs(fract(repeatUV)-.5);
      float width = length((abs(kdx)+abs(kdy))*vec2(6.,2.));
      float visible = standard ? 0. : 1.-smoothstep(.055,.29,width);
      float motif = abs(cell.x + 3.*cell.y - .38);
      float seam = abs(cell.y-.21);
      float gold = 1.-smoothstep(.012,.045+width,min(motif,3.*seam));
      float stripe = 1.-smoothstep(.205,.225+width,cell.y);
      c *= 1.-.16*visible*stripe;
      c = mix(c,vec3(.62,.39,.117)*(.62+.38*vKTint.a),gold*visible*ink);
      kr = mix(kr,.44,gold*visible*ink);
      kNap = max(kNap,.65);
    } else if (kl == ${KIT_INDEX.roof_slate}.0 || kl == ${KIT_INDEX.roof_shingle}.0 ||
               kl == ${KIT_INDEX.boat_paint}.0 || kl == ${KIT_INDEX.carved_frieze}.0) {
      c *= .78+.4*pigment;
    } else if (kl == ${KIT_INDEX.window_leaded}.0 || kl == ${KIT_INDEX.stained_glass}.0) {
      vec2 lead = abs(fract(vKUv*3.)-.5);
      float enamel = 1.-smoothstep(.29,.34,lead.x+lead.y);
      c = mix(c, c*(.4+1.15*pigment)+vKDye*.06,enamel);
    } else if (kl == ${KIT_INDEX.ashlar}.0 || kl == ${KIT_INDEX.dressed_stone}.0 ||
               kl == ${KIT_INDEX.plaster_aged}.0 || kl == ${KIT_INDEX.rubble_wall}.0) {
      c *= .93+.125*pigment;
    }
  }
  // Cold-rolled panels and salt-weathered iron: preserve directional grain
  // and a readable blue-grey return in the shadow of the industrial towers.
  if (kl == ${KIT_INDEX.iron_plate}.0 || kl == ${KIT_INDEX.fallen_plate}.0) {
    float run = .46*kNoise(kws*vec2(2.4,.36)+patina*.38)+.54*kAlb.a;
    float rust = smoothstep(.49,.83,run+.32*kOxide);
    vec3 iron = max(c*vec3(.86,1.12,1.3),vec3(.052,.061,.068)*(.6+.7*kAlb.a));
    c = mix(iron,vec3(.145,.068,.037)*(.57+.75*kAlb.a),rust*.64);
    kr = mix(.36+.25*kAlb.a,.88,rust);
    kOxide = max(kOxide,rust);
  }
  // Differentiate mortar, cut faces and damp stone plinths on the vertical plane.
  if (!scan && (kl == ${KIT_INDEX.ashlar}.0 || kl == ${KIT_INDEX.dressed_stone}.0 ||
      kl == ${KIT_INDEX.rubble_wall}.0 || kl == ${KIT_INDEX.ashlar_dark}.0)) {
    float edge = smoothstep(.16,.59,dot(kTn.xy,kTn.xy));
    float seep = (1.-abs(kN.y))*smoothstep(.44,.82,kAlb.a-patina*.44);
    c *= mix(vec3(1.07,1.025,.965),vec3(.62,.71,.76),seep*.67+edge*.32);
    kr = mix(kr,.48,seep*kRain);
    kTn.xy *= 1.+.24*edge;
  }
  float up = smoothstep(-0.2, 0.75, kN.y); kSalt = 0.0;
  if (kCliff > 0.5) {
    // Dried spray: thin on the rock, following the joints, heavier on ledges.
    if (vKMix.x > .004) {
      vec2 a = vKPos.zy, b = vKPos.xy, d = vKPos.xz;
      float sn = (kNoise(a*vec2(.55,.16))*kWall.x + kNoise(b*vec2(.55,.16))*kWall.z + kNoise(d*.5)*kWall.y)*.55
               + (kNoise(a*vec2(2.1,.7))*kWall.x + kNoise(b*vec2(2.1,.7))*kWall.z + kNoise(d*1.9)*kWall.y)*.45;
      kSalt = smoothstep(1.02-vKMix.x*.72, 1.34-vKMix.x*.72, sn*.74 + smoothstep(-.1,.8,kFace.y)*.26 + (dot(c,vec3(.3,.59,.11))-.12)*.5) * .7;
      c = mix(c, mix(c*1.7, vec3(.50,.49,.46), .55), kSalt);
    }
  } else if (vKMix.x > 0.004) { vec2 sp = abs(vKNrm.y) > 0.6 ? vKPos.xz : vec2(vKPos.x + vKPos.z, vKPos.y); float sn = kNoise(sp * 2.3) * 0.55 + kFine(sp * 7.1) * 0.3 + kFine(sp * 19.0) * 0.15; kSalt = smoothstep(1.0 - vKMix.x * 1.15, 1.12 - vKMix.x * 0.95, sn * 0.72 + up * 0.28); vec4 s = texture(uKitA, vec3(sp * 0.42, ${KIT_INDEX.salt_granular.toFixed(1)})); c = mix(c, s.rgb * 0.94, kSalt * 0.92); kr = mix(kr, 0.78, kSalt); kTn = mix(kTn, vec3(0.0, 0.0, 1.0), kSalt * 0.6); }
  // 潮間帶：目前水位以下及飛濺帶變深變亮，18 m 高潮線以下有藻痕
  float wl = uTide + 0.35 + (kNoise(vKPos.xz * 0.9 + vKPos.y) - 0.5) * 0.5; kWet = 1.0 - smoothstep(wl - 0.15, wl + 0.75, vKPos.y); float zone = 1.0 - smoothstep(17.4, 18.9, vKPos.y + (kNoise(vKPos.xz * 1.7) - 0.5) * 0.9); c = mix(c, c * vec3(0.50, 0.55, 0.42), zone * 0.72); kWet = max(kWet, kRain * up * 0.8); c *= mix(1.0, 0.62, kWet); kr = mix(kr, 0.26, kWet * 0.75);
  // Wet patches flatten relief and sharpen reflected light together.
  kPool *= 1.-kSalt;
  kr = mix(kr,.105,kPool);
  kTn = mix(kTn,vec3(0.,0.,1.),kPool*.97);
  // Evening dew: worn setts turn dark and glossy, so lamps and sky lie on the road.
  if (kPave > 0.5) { float dew = smoothstep(1.75, 1.95, uLampPower) * smoothstep(0.25, 0.60, kNoise(vKPos.xz * 0.35 + 5.0) * 0.7 + kNoise(vKPos.xz * 1.9) * 0.3); kDew = dew; kr = mix(kr, 0.24, dew * 0.8); c *= 1.0 - 0.22 * dew; }
  diffuseColor.rgb = c * kBack; kSun *= step(0.5, kBack); kAlb.a = clamp(kr, 0.06, 1.0);
}
`;
export function createKitMaterial(uniforms, { name = 'disc-kit', side = THREE.FrontSide } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, side }); m.name = name;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms, shelterUniforms, skylight); s.uniforms.uNoiseT = noiseUniform; applyAir(s, 'vKPos');
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${VERT_PARS}`).replace('#include <project_vertex>', `${VERT_MAIN}\n#include <project_vertex>`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${FRAG_PARS}`).replace('#include <map_fragment>', FRAG_MAP)
      .replace('#include <color_fragment>', `#if defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )\n kInst = vColor.rg;\n#endif`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = kAlb.a;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = uKitP[int(floor(vKLayer + 0.5))].z * (1.0 - kSalt) * (1.0 - kOxide);')
      .replace('#include <normal_fragment_maps>', 'if (kCliff > 0.5) normal = normalize(normal + (viewMatrix * vec4(kCliffN, 0.0)).xyz * 0.9 * (1.0 - 0.6 * kSalt)); else normal = kPerturb(-vViewPosition, normal, vKUv, kTn);')
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n\t\t// Light that only skims a face is where the shadow map flickers between its texels: let it fade in.\n\t\tif ( UNROLLED_LOOP_INDEX == 0 ) directLight.color *= smoothstep( 0.02, 0.17, dot( nonPerturbedNormal, directLight.direction ) );\n\t\tif ( UNROLLED_LOOP_INDEX == 0 ) directLight.color *= kSun;'))
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${RELIEF}`)
      .replace('#include <emissivemap_fragment>', /* glsl */`
        vec3 toEye = normalize(vViewPosition);
        float nv = max(0.,dot(normal,toEye));
        kDay = 1. - smoothstep(.20,.80,uLampPower); // lanterns hardly show on sunlit stone
        float mantle = min(1.,vKMix.y + kInst.y*.4) * (1. - .85*kDay);
        if (mantle > 0.) {
          float core = smoothstep(.12,.96,nv);
          vec3 glass = mix(vec3(.84,.38,.12), vec3(1.,.89,.65),core);
          totalEmissiveRadiance += diffuseColor.rgb * glass * uLampColor * mantle
            * (2.1 + 1.46*core + kThin*1.8) * uLampPower;
        }
        if (kNap > 0.) {
          float rim = 1.-nv;
          float through = 0.;
          #if NUM_DIR_LIGHTS > 0
            through = max(0.,-dot(normal,directionalLights[0].direction));
          #endif
          totalEmissiveRadiance += diffuseColor.rgb*kNap*(vec3(.24,.25,.28)*rim*rim + vec3(.48,.31,.15)*through);
        }
        // The three packed lanterns use plain glass with the glow channel
        // at 242/255. Their six facets each span 89 mm in texture space.
        if (vKLayer == ${KIT_INDEX.plain}.0 && abs(vKMix.z - 242./255.) < .001) {
          vec2 lattice = vKUv / vec2(.089,.0825);
          vec2 a = abs(fract(lattice)-.5);
          float lead = 1.-smoothstep(.012,.044,abs(a.x+a.y-.5));
          float nearPane = 1.-smoothstep(3.,9.,distance(cameraPosition,vKPos));
          float frost = kNoise(vKUv*72.);
          float core = smoothstep(.24,.98,nv);
          vec2 at = (fract(vKUv / vec2(.089, .33)) - vec2(.5, .42)) * vec2(1., 1.5); float flame = exp(-dot(at, at) * 14.); vec3 pane = mix(vec3(.50,.150,.026),vec3(1.,.60,.20),core) * (.30 + .45 * flame) + vec3(1.6,1.15,.55) * pow(flame, 5.);
          pane *= (1.+nearPane*(frost-.5)*.39)*(1.-.68*lead*nearPane);
          diffuseColor.rgb *= pane*.42;
          float wick = .96+.04*sin(7.7*uTime+dot(floor(vKPos),vec3(.2,.5,.4)));
          totalEmissiveRadiance += pane*uGlow*1.85*wick*(1. - .93*kDay)*mix(1., 2.4, smoothstep(1.75, 1.95, uLampPower));
        } else totalEmissiveRadiance += (floor(vKLayer + 0.5) == ${KIT_INDEX.window_leaded.toFixed(1)} ? kAlb.rgb * vec3(1.0, 0.62, 0.26) * uWindowGlow * 3.0 * step(kAlb.a, 0.45) : floor(vKLayer + 0.5) == ${KIT_INDEX.stained_glass.toFixed(1)} ? kAlb.rgb * vec3(1.0, 0.86, 0.66) * (0.10 + uWindowGlow * 2.6) * step(kAlb.a, 0.45) : kThin == 0.6 ? kGlowC * uGlow * 1.15 : diffuseColor.rgb * uGlow * (vKLayer == ${KIT_INDEX.plain}.0 ? mix(6.0, 0.45, kDay) : 6.0)) * vKMix.z;
        if (kThin != 0.6) totalEmissiveRadiance += kGlowC * uGlow * 1.8;
        {
          vec3 ln = normal * mat3(viewMatrix);
          vec3 ray = reflect(-toEye,normal) * mat3(viewMatrix);
          float ls = 0., glint = 0.;
          if (uLampPower > 0.2 && gl_FragCoord.w > .012) for (int i = 0; i < 6; i++) { // the six lamps next to the player: nothing beyond 80 m can be lit by them
            if (uLampP[i].w <= 0.) continue;
            vec3 ld = uLampP[i].xyz - vKPos;
            float r2 = dot(ld,ld);
            if (r2 >= 225.) continue;
            float f = 1.-r2/225.;
            float energy = uLampP[i].w*f*f/(1.+r2*.24);
            ld *= inversesqrt(r2+.01);
            float facing = max(0.,dot(ln,ld));
            ls += energy*(.40+.60*facing);
            float lobe = max(0.,dot(ray,ld));
            lobe *= lobe; lobe *= lobe; lobe *= lobe;
            glint += energy*facing*mix(lobe,lobe*lobe*lobe,1.-roughnessFactor);
          }
          float polish = 1.-roughnessFactor;
          if (abs(vKLayer - ${KIT_INDEX.rope}.0) < 0.5)
            totalEmissiveRadiance += diffuseColor.rgb * vec3(0.26,0.235,0.19) * uEvening * (1.0-kDay);
          skyLamp = lampCurve(skyLamp); // tighter pools: one lantern, one circle of light, darkness between them
          totalEmissiveRadiance += uLampColor*uLampPower*uPool*(1. - .7*kDay)*(diffuseColor.rgb*(ls*mix(1.8,2.2,uEvening) + skyLamp*mix(
            mix(1.0, 0.25, (1.0-smoothstep(-0.55,-0.05,ln.y))*kDay)*mix(kPave > 0.5 ? 10.0 : 7.0, 8.5, kDay),
            mix(0.54, 1.0, smoothstep(-0.55, 0.15, ln.y))*mix(kPave > 0.5 ? 8.5 : 5.2, 7.0, kDay), uEvening)/(1. + .35*skyLamp*(1.-kDay)))*mix(2.4, 1.0, clamp(kSky.x*1.5 - 0.3, 0.0, 1.0)*kDay + 1.0 - kDay)
            + glint*polish*polish*mix(.53,2.6,max(kPool,kDew)));
          // Water bounce on the first metres above the tide. The reflected
          // light reaches the underside of piers and breaks across rough stone.
          float waterBand = 1.-smoothstep(.3,4.5,abs(vKPos.y-uTide));
          if (waterBand>0. && ln.y<.6) {
            vec2 tideUv=vKPos.xz*.8+vKPos.y*vec2(.38,-.41);
            float wave=kNoise(tideUv+uTime*vec2(.073,.043));
            float caustic=1.-smoothstep(.018,.17,abs(wave-.53));
            vec3 bounce=vec3(.044,.117,.142)*(.36+caustic);
            totalEmissiveRadiance+=diffuseColor.rgb*bounce*waterBand*(.6-ln.y)*vKTint.a;
          }
          float cw = 1.0 - smoothstep(0.62, 1.0, distance(vKPos, uCaveP.xyz) / uCaveP.w);
          if (cw > 0.0) {
            float skylight = smoothstep(-0.3, 0.9, ln.y);
            vec3 fill = mix(vec3(0.25,0.26,0.31), vec3(0.54,0.63,0.76), skylight);
            // Side light from the open arch lets the timbers read against the rock.
            float edgeLight = max(0., dot(ln, vec3(-0.64,0.48,0.60))) * (1.-nv);
            fill += vec3(0.22,0.34,0.47) * edgeLight;
            fill = mix(mix(vec3(0.29,0.24,0.22), vec3(0.56,0.61,0.68), skylight), fill, uEvening);
            totalEmissiveRadiance += diffuseColor.rgb * fill * cw * mix(0.38,1.0,vKTint.a * kInst.x);
          } }`)
      .replace('#include <aomap_fragment>', /* glsl */`{
        float open = mix(0.26, 1.0, kSky.x);
        { float upw = (normal * mat3(viewMatrix)).y; reflectedLight.indirectDiffuse *= mix(vec3(0.60, 0.63, 0.68), vec3(1.10, 1.22, 1.42), smoothstep(-0.85, 0.45, upw)) * mix(0.66, 1.0, smoothstep(0.0, 3.2, kSky.z)) * mix(mix(0.38, 1.0, clamp(kSky.y * 1.3, 0.0, 1.0)), 1.0, smoothstep(-0.75, -0.05, upw)) * (kPave > 0.5 ? vec3(0.92, 0.80, 0.68) : mix(vec3(1.0), vec3(0.90, 0.80, 0.66), smoothstep(110.0, 260.0, distance(cameraPosition, vKPos)))); // the haze adds blue of its own
          // The sky picture is brown below the horizon. Undersides over ground in the shade see grey stone instead.
          float under = (1.0 - smoothstep(-0.6, 0.1, upw)) * (1.0 - 0.75 * clamp(kSky.y, 0.0, 1.0)); vec3 L3 = vec3(0.3, 0.55, 0.15); reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, diffuseColor.rgb * vec3(0.96, 1.0, 1.08) * dot(reflectedLight.indirectDiffuse, L3) / max(1e-3, dot(diffuseColor.rgb, L3)), under); }
        // Undersides glow only where the ground before them is lit. Joints and narrow places see less sky.
        reflectedLight.indirectDiffuse *= mix(1.0, kCav, 0.75) * mix(kPave > 0.5 ? 0.28 : 0.60, 1.0, open) * 1.26; reflectedLight.indirectSpecular *= open;
        #if NUM_DIR_LIGHTS > 0
        { vec3 wn = normal * mat3(viewMatrix); reflectedLight.indirectDiffuse += diffuseColor.rgb * directionalLights[0].color * (vec3(.118,.096,.072) * kSky.y * (1.0 - 0.72 * max(wn.y, 0.0)) + vec3(.48,.38,.26) * min(skyWall, 0.8) * (0.4 + 0.6 * kSky.x)) * kCav * (1.0 - kCover * 0.6) * mix(1.0, mix(0.10, 0.75, smoothstep(0.25, 0.7, kSky.y)), (1.0 - smoothstep(-0.55, -0.05, wn.y)));
          // Shade is lit too: the open sky falls in from above and in front, the trodden ground sends some of it back up.
          // Both have a direction, so ledges catch light, undersides stay dark and every stone keeps its form.
          float range = distance(cameraPosition, vKPos); if (range < 125.0) { vec3 gw = normalize(vKNrm); if (kPave < 0.5) gw *= faceDirection; float day = clamp(dot(directionalLights[0].color, vec3(0.06)), 0.0, 1.0);
          float fall = clamp(dot(wn, normalize(vec3(gw.x * 0.5, 0.85, gw.z * 0.5))) * 0.74 + 0.26, 0.0, 1.0); fall *= fall * fall;
          float low = smoothstep(5.0, 0.0, kSky.z);
          // Bright at the eaves, dim at the foot; from the foot the warm light of the street climbs back up a few metres.
          vec3 fill = vec3(.80,.92,1.10) * fall * mix(0.16, 1.0, kSky.x * kSky.x) * (1.0 - 0.85 * kNook) + vec3(.62,.42,.24) * clamp(0.50 - 0.75 * wn.y, 0.0, 1.0) * low * (0.30 + 1.2 * kSky.y) * (1.0 - 0.6 * kNook);
          reflectedLight.indirectDiffuse += diffuseColor.rgb * fill * (day * mix(kPave > 0.5 ? 0.30 : 1.0, 0.15, smoothstep(0.80, 0.95, abs(gw.y))) * uShade * mix(0.40, 1.0, kCav) * (1.0 - 0.8 * kCover) * (1.0 - smoothstep(50.0, 125.0, range)));
          } }
        #endif
        reflectedLight.indirectSpecular *= kCav * kCav;
        #ifdef USE_FOG
        // Trodden stone picks up the colour of the low sky when it is seen at a flat angle.
        if (kPave > 0.5) { float g = 1.0 - max(0.0, dot(geometryViewDir, normal)); float calm = 1.0 - kDay, wet_ = kDew; g *= g;
          reflectedLight.indirectSpecular += fogColor * g * (g * (0.05 + 0.42 * (1.0 - roughnessFactor)) ) * open * kCav + (vec3(0.075, 0.100, 0.145) + uLampColor * skyLamp * uLampPower * uPool * 3.0) * (0.03 + g) * wet_ * smoothstep(0.15, 0.6, kAlb.a) * mix(open, 1.0, 0.4) * kCav; }
        #endif
 if (kPave > 0.5) { reflectedLight.directSpecular *= 0.75 + 0.25 * kRain; reflectedLight.directDiffuse *= 1.22; } reflectedLight.directDiffuse *= (0.55 + 0.45 * kCav) * mix(1.0, 1.22, kDay); reflectedLight.indirectDiffuse *= mix(1.0, 0.80, kDay); float ao = vKTint.a * mix(1.0, 0.55, kThin * (1.0 - vKTint.a)) * kInst.x;
        // The bake saw these walls buried in the old terrain. Open-air rock keeps the same floor as the land.
        if (kCliff > .5) ao = mix(ao, .43 + .57*ao, 1. - kCover);
        // 頂點、實例與螢幕空間都提供接觸陰影，保留漫反射，避免重複遮蔽壓成純黑。
        reflectedLight.indirectDiffuse *= mix(0.27, 1.0, ao); reflectedLight.directDiffuse *= mix(1.0, ao, 0.35);
        // Warm the sun-facing facets, preserve cooler light in cast shadow.
        // Mask the soft grazing response with the same crevice AO as the base.
        // Keep oxidised metal in shade readable even under a dark sky map.
        if (metalnessFactor>.45) {
          // What polished metal really shows: a bright sky above, a warm line at the horizon, dark ground below.
          vec3 mr = reflect(-geometryViewDir, normal) * mat3(viewMatrix); float soft = 0.10 + roughnessFactor * 0.55;
          vec3 env = mix(vec3(.050,.042,.034), mix(vec3(.62,.60,.54), vec3(.26,.38,.56), smoothstep(0.0, 0.7, mr.y)), smoothstep(-soft, soft, mr.y)) * open;
          reflectedLight.indirectSpecular += env*metalnessFactor*ao*(1.0 - roughnessFactor*0.75)*mix(diffuseColor.rgb, sqrt(diffuseColor.rgb), 0.4)*mix(0.8, 1.5, smoothstep(0.02, 0.12, diffuseColor.r - diffuseColor.b))*open;
        }
        // Follow the rotated shelter, fading sunlight through the entrance.
        // Leave the lamp emission and local reflections intact.
        if (kCover>0.) {
          vec2 delta = vKPos.xz - uRoofAt.xz;
          float depth = uRoofBox.w - dot(delta,uRoofDir.yx);
          float room = kCover * smoothstep(.15,7.5,depth);
          float occlusion = room * (uRoofAt.w>10. ? .23 : .48);
          reflectedLight.directDiffuse *= 1.-occlusion;
          reflectedLight.directSpecular *= 1.-occlusion;
          reflectedLight.indirectDiffuse += diffuseColor.rgb * ao * room * vec3(.039,.051,.073);
        }
        float facingSky = clamp((geometryNormal * mat3(viewMatrix)).y*.5+.5,0.,1.);
        float wrap = 1.-saturate(dot(geometryNormal,geometryViewDir));
        float rim = wrap*wrap*wrap * smoothstep(.2,.94,ao);
        reflectedLight.directDiffuse *= vec3(1.085,1.012,.922);
        reflectedLight.indirectDiffuse *= mix(vec3(1.,.95,.89),vec3(.81,.95,1.11),facingSky);
        reflectedLight.indirectSpecular += rim*(.025+.115*kPool+.031*kWet)
          * mix(vec3(.31,.28,.24),vec3(.63,.81,1.),facingSky);
        #if defined( USE_ENVMAP ) && defined( STANDARD )
          reflectedLight.indirectSpecular *= computeSpecularOcclusion(saturate(dot(geometryNormal, geometryViewDir)), ao, material.roughness);
        #endif
      }`);
  };
  m.customProgramCacheKey = () => 'f015-disc-kit-80'; return m;
}
/** 將 kit GLB 的一個 mesh 轉成執行期幾何：位置還原成 float32，其餘維持壓縮格式。 */
export function toKitGeometry(mesh) {
  const g = mesh.geometry, src = g.attributes, out = new THREE.BufferGeometry(); mesh.updateWorldMatrix(true, false); const n = src.position.count, p = new Float32Array(n * 3), v = new THREE.Vector3(), M = mesh.matrixWorld;
  for (let i = 0; i < n; i++) { v.fromBufferAttribute(src.position, i).applyMatrix4(M); p[i * 3] = v.x; p[i * 3 + 1] = v.y; p[i * 3 + 2] = v.z; }
  out.setAttribute('position', new THREE.BufferAttribute(p, 3)); const nr = new Int8Array(n * 4); for (let i = 0; i < n; i++) { v.fromBufferAttribute(src.normal, i).normalize(); nr[i * 4] = Math.round(v.x * 127); nr[i * 4 + 1] = Math.round(v.y * 127); nr[i * 4 + 2] = Math.round(v.z * 127); }
  out.setAttribute('normal', new THREE.BufferAttribute(nr, 4, true));
  const u = new Uint16Array(n * 2); for (let i = 0; i < n; i++) { u[i * 2] = Math.round(src.uv.getX(i) * 65535); u[i * 2 + 1] = Math.round(src.uv.getY(i) * 65535); } out.setAttribute('uv', new THREE.BufferAttribute(u, 2, true));
  const C = src.color, K = src._kit, c = new Uint8Array(n * 4), k = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { c[i * 4] = Math.round(C.getX(i) * 255); c[i * 4 + 1] = Math.round(C.getY(i) * 255); c[i * 4 + 2] = Math.round(C.getZ(i) * 255); c[i * 4 + 3] = Math.round(C.getW(i) * 255); k[i * 4] = K.getX(i); k[i * 4 + 1] = K.getY(i); k[i * 4 + 2] = K.getZ(i); k[i * 4 + 3] = K.getW(i); }
  out.setAttribute('aTint', new THREE.BufferAttribute(c, 4, true)); out.setAttribute('aKit', new THREE.BufferAttribute(k, 4, false));
  out.setIndex(g.index ? new THREE.BufferAttribute(new Uint32Array(g.index.array), 1) : null); out.computeBoundingBox(); out.computeBoundingSphere(); return out;
}
