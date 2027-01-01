// 8.6 km 圓盤地形：四元樹 LOD 網格（一次繪製），高度與法線取自高度場貼圖，材質沿用共用紋理陣列。
// ai_assisted: true · human_reviewed: true
import { TURF_MARK } from './blades.js';
import { collidersNear, fieldHeight as contactHeight } from './field.js';
import { groundContact, resolution, span } from './ground-contact.js';
import * as THREE from 'three';
import { field, FIELD_N as N, CELL, DISC_R, CORE_R } from './field.js';
import { KIT_INDEX as K, KIT_LAYERS } from './kit-layers.js';
import { applyAir } from './air.js';
import { SKYLIGHT_GLSL, skylight } from '../world-skylight.js';
import { rockSurface } from './rock-surface.js';
import { protectEdges } from './rock-profile.js';
import { reliefMask } from './cliff.js';
import { quayRock } from './south-quay.js';
const PUSH = 9; // 岩面最多離開原位這麼遠；裁切範圍少算的話，走近時整塊岩壁會消失
const GRID = 16, MAXN = 1400, TOP = DISC_R * 2, LEAF = 9;
export function buildFieldTextures(renderer) {
  const H = field.H, ht = new THREE.DataTexture(H, N, N, THREE.RedFormat, THREE.FloatType); ht.minFilter = ht.magFilter = THREE.NearestFilter; ht.needsUpdate = true; ht.name = 'disc-height';
  // 法線＋環境遮蔽（以 34 m 平均高度差估計）
  const d = new Uint8Array(N * N * 4), M = N / 8, lo = new Float32Array(M * M); for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { let s = 0; for (let b = 0; b < 8; b += 2) for (let a = 0; a < 8; a += 2) s += H[(j * 8 + b) * N + i * 8 + a]; lo[j * M + i] = s / 16; }
  for (let j = 0, k = 0; j < N; j++) {
    const j0 = Math.max(0, j - 1) * N, j1 = Math.min(N - 1, j + 1) * N, v = Math.min(M - 1.001, Math.max(0, (j + 0.5) / 8 - 0.5)), vj = v | 0, vb = v - vj;
    for (let i = 0; i < N; i++, k += 4) {
      const gx = (H[j * N + Math.min(N - 1, i + 1)] - H[j * N + Math.max(0, i - 1)]) / (2 * CELL), gz = (H[j1 + i] - H[j0 + i]) / (2 * CELL), l = 1 / Math.sqrt(1 + gx * gx + gz * gz), u = Math.min(M - 1.001, Math.max(0, (i + 0.5) / 8 - 0.5)), ui = u | 0, ub = u - ui, q = vj * M + ui, m = (lo[q] * (1 - ub) + lo[q + 1] * ub) * (1 - vb) + (lo[q + M] * (1 - ub) + lo[q + M + 1] * ub) * vb;
      d[k] = (-gx * l * 0.5 + 0.5) * 255 + 0.5; d[k + 1] = (-gz * l * 0.5 + 0.5) * 255 + 0.5; d[k + 2] = Math.max(0, Math.min(255, 255 * (0.92 + (H[j * N + i] - m) * 0.035))); d[k + 3] = 255;
    }
  }
  reliefMask(H, d, [quayRock]);
  protectEdges(H,d,N,CELL);
  field.relief = d;
  const nt = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); const ct = new THREE.DataTexture(field.C, N, N, THREE.RGBAFormat);
  for (const t of [nt, ct]) { t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); t.needsUpdate = true; } nt.name = 'disc-normal-ao'; ct.name = 'disc-control'; return { ht, nt, ct };
}
export const FIELD_GLSL = /* glsl */`
uniform highp sampler2D uH; uniform sampler2D uNt, uCt;
float discH(vec2 w) { vec2 u = clamp((w + ${DISC_R.toFixed(1)}) / ${CELL.toFixed(8)} - 0.5, 0.0, ${(N - 1.001).toFixed(3)}), f = fract(u); ivec2 i = ivec2(u); return mix(mix(texelFetch(uH, i, 0).r, texelFetch(uH, i + ivec2(1, 0), 0).r, f.x), mix(texelFetch(uH, i + ivec2(0, 1), 0).r, texelFetch(uH, i + ivec2(1, 1), 0).r, f.x), f.y); }
vec2 discUv(vec2 w) { return (w + ${DISC_R.toFixed(1)}) / ${TOP.toFixed(1)}; }
float h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
vec3 grassTint(float m0, float m1, float m2) { return mix(vec3(0.70, 0.76, 0.56), vec3(0.98, 0.89, 0.70), m0 * 0.55 + m1 * 0.45) * (0.76 + 0.44 * m2); }
vec3 turfTone(float m0, float m1, float m2) { return mix(vec3(0.60, 0.60, 0.44), vec3(0.74, 0.62, 0.46), smoothstep(0.30, 0.66, m0 * 0.35 + m1 * 0.40 + m2 * 0.25)) * (0.74 + 0.40 * m2); }
float underGrass(float d) { return mix(1.0, 0.62, 1.0 - smoothstep(20.0, 60.0, d)); }
vec3 groundTone(vec4 q, float m0, float m1, float m2) { vec3 g = mix(vec3(0.221, 0.223, 0.098), vec3(0.254, 0.217, 0.079), smoothstep(0.55, 0.40, m1 * 0.6 + m2 * 0.4)); g = mix(g, vec3(0.093, 0.080, 0.039), smoothstep(0.25, 0.7, q.a)); g = mix(g, vec3(0.104, 0.074, 0.031), smoothstep(0.2, 0.6, q.b)); return g * turfTone(m0, m1, m2); }
float vh3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); float v = fract((p.x + p.y) * p.z); return min(v / 0.9, (1.0 - v) * 10.0); } /* 收尾要連續：直接取小數時，不同顯示卡的捨入會讓整片岩面跳開好幾公尺 */
float vn3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(vh3(i), vh3(i + vec3(1, 0, 0)), f.x), mix(vh3(i + vec3(0, 1, 0)), vh3(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(vh3(i + vec3(0, 0, 1)), vh3(i + vec3(1, 0, 1)), f.x), mix(vh3(i + vec3(0, 1, 1)), vh3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
`;
const FRAG_PARS = /* glsl */`
precision highp sampler2DArray; uniform sampler2DArray uKitA, uKitN; uniform float uTide, uWet, uTime; varying vec3 vP; varying float vCr;
${FIELD_GLSL}
uniform sampler2D uContact;
uniform vec2 uContactCentre;
uniform vec4 uLampP[6];
uniform vec3 uLampColor;
uniform float uLampPower;
vec3 gN; float gR, gAo, gShine;
// 以低頻雜訊挑兩個偏移量取樣後混合，消除重複圖樣（80 m 外改單次取樣）
void tap(float l, vec2 uv, vec2 dx, vec2 dy, float k, bool dual, out vec4 a, out vec2 n) {
  float q = k * 6.0, i = floor(q), f = fract(q);
  vec2 base = vec2(3.0, 7.0);
  // The alpha correction is bounded by +/-0.12. Skip the other sample
  // pair when beyond 80 m or where its smoothstep weight is provably zero.
  if (!dual || f <= 0.08 || f >= 0.92) {
    vec3 p = vec3(uv + sin(base * (i + step(dual ? .92 : .5, f))) * 0.5, l);
    a = textureGrad(uKitA, p, dx, dy);
    n = textureGrad(uKitN, p, dx, dy).rg * 2.0 - 1.0;
    return;
  }
  vec3 p0 = vec3(uv + sin(base*i)*.5,l), p1 = vec3(uv + sin(base*(i+1.))*.5,l);
  vec4 a0 = textureGrad(uKitA,p0,dx,dy), a1 = textureGrad(uKitA,p1,dx,dy);
  float m = smoothstep(.2,.8,f - .12*(a0.a-a1.a));
  a = mix(a0,a1,m);
  n = mix(textureGrad(uKitN,p0,dx,dy).rg,textureGrad(uKitN,p1,dx,dy).rg,m)*2.-1.;
}
${rockSurface}
${SKYLIGHT_GLSL}
void shadeDisc(out vec3 col) {
  vec2 w = vP.xz; float h = vP.y, dist = distance(cameraPosition, vP); vec4 t = texture(uNt, discUv(w)); vec2 g = t.rg * 2.0 - 1.0; vec3 N0 = normalize(vec3(g.x, sqrt(max(0.02, 1.0 - dot(g, g))), g.y)); vec4 c = texture(uCt, discUv(w)); gAo = t.b;
  vec2 contactUV = (w-uContactCentre)/${span}.0+.5;
  float occlusion = texture2D(uContact,contactUV).r;
  gAo *= 1.-occlusion*(1.-smoothstep(32.,52.,dist));
  float slope = length(N0.xz) / N0.y, m0 = n2(w / 210.0), m1 = n2(w / 61.0), m2 = n2(w / 17.0), m3 = n2(w / 4.3), m4 = n2(w * 1.1); float jag = (m3 - 0.5) * 0.5 + (m4 - 0.5) * 0.3;
  float rock = smoothstep(0.62, 0.98, slope + jag * 0.55), tidal = 1.0 - smoothstep(18.2, 20.4, h + jag * 3.0), marsh = tidal * smoothstep(2.3, 3.4, h + jag) * (1.0 - smoothstep(0.25, 0.5, slope)), bay = tidal * (1.0 - smoothstep(850.0, 1050.0, length(w - vec2(-60.0, -1230.0)))) * (1.0 - smoothstep(1.2, 2.6, h));
  // 法線圖比網格粗，單格的斷差會被當成平地而塗上泥路；三角面本身超過約 60 度就一律是岩壁
  { vec3 gn = cross(dFdx(vP), dFdy(vP)); rock = max(rock, smoothstep(1.7, 2.6, length(gn.xz) / max(1.e-6, abs(gn.y)))); }
  float fieldM = smoothstep(0.02, 0.2, c.g), road = smoothstep(0.30, 0.62, c.r + jag * 0.35 + (dist < 60.0 && c.r > 0.08 && c.r < 0.9 ? (n2(w * 3.3 + 11.0) - 0.5) * 0.16 * (1.0 - smoothstep(35.0, 60.0, dist)) : 0.0));
  float W[10]; float L[10]; float land = 1.0 - tidal;
  L[0] = ${K.grass_turf}.0; W[0] = land * smoothstep(0.30, 0.62, m1 * 0.6 + m2 * 0.4 + 0.12) ; L[1] = ${K.grass_dry}.0; W[1] = land * 0.42 + marsh * 0.6;
  L[2] = ${K.heath}.0; W[2] = land * smoothstep(0.25, 0.7, c.a + jag * 0.5) * 1.25; L[3] = ${K.forest_floor}.0; W[3] = land * smoothstep(0.2, 0.6, c.b + jag * 0.6) * 1.5; float pave = road * smoothstep(0.47, 0.66, n2(w / 11.0 + 7.0) * 0.55 + m3 * 0.30 + m4 * 0.15) * (1.0 - step(0.02, c.g)); L[4] = c.g > 0.02 ? ${K.field_soil}.0 : ${K.cobble_rough}.0; W[4] = land * fieldM * 2.6 + pave * 3.0; L[5] = ${K.dirt_path}.0; W[5] = road * 3.6 * (1.0 - 0.62 * pave);
  L[6] = ${K.shingle_beach}.0; W[6] = tidal * (0.35 + smoothstep(0.08, 0.3, slope + jag * 0.3)) * (1.0 - bay) * (1.0 - marsh); L[7] = ${K.sand_wet}.0; W[7] = tidal * (0.55 - slope * 1.2) * (1.0 - marsh) * (1.0 - bay * 0.7); L[8] = ${K.seaweed_mud}.0; W[8] = tidal * smoothstep(0.48, 0.75, m2 + jag * 0.3) * (0.9 - bay * 0.5) + marsh * smoothstep(0.35, 0.6, m2) * 0.7; L[9] = ${K.salt_flat}.0; W[9] = bay * 1.1;
  int i0 = 0, i1 = 1; float w0 = -1.0, w1 = -1.0; for (int i = 0; i < 10; i++) { if (W[i] > w0) { w1 = w0; i1 = i0; w0 = W[i]; i0 = i; } else if (W[i] > w1) { w1 = W[i]; i1 = i; } }
  float nearK = 1.0 - smoothstep(45.0, 80.0, dist), sc = 1.0 / 2.9; bool dualTap = dist < 80.0; vec2 uv = w * sc, dx = dFdx(uv), dy = dFdy(uv); vec4 a0 = vec4(0.0), a1 = vec4(0.0); vec2 q0 = vec2(0.0), q1 = vec2(0.0); float kv = n2(w / 9.0); vec3 cc = vec3(0.0); float rr = 0.9; vec2 nn = vec2(0.0);
  vec2 wdx = dFdx(w), wdy = dFdy(w); vec3 pdx = dFdx(vP), pdy = dFdy(vP);
  if (rock < 0.985) {
    if (nearK > 0.0) tap(L[i0], uv, dx, dy, kv, dualTap, a0, q0); vec4 f0 = textureGrad(uKitA, vec3(w * 0.061, L[i0]), wdx * 0.061, wdy * 0.061); a0 = mix(f0, a0, nearK * 0.85); q0 *= nearK;
    float mixK = 0.0; if (w1 > w0 * 0.55) { if (nearK > 0.0) tap(L[i1], uv, dx, dy, kv, dualTap, a1, q1); vec4 f1 = textureGrad(uKitA, vec3(w * 0.061, L[i1]), wdx * 0.061, wdy * 0.061); a1 = mix(f1, a1, nearK * 0.85); q1 *= nearK; mixK = smoothstep(-0.16, 0.16, (w1 - w0) / max(w0, 0.1) * 0.8 + (a1.a - a0.a) * 0.35) ; }
    vec4 a = mix(a0, a1, mixK); nn = mix(q0, q1, mixK); cc = a.rgb; rr = mix(0.97, 0.82, a.a);
    float crop = fieldM * land * step(L[i0], ${K.field_soil}.5) * step(${K.field_soil - 0.5}, L[i0]); if (crop > 0.0) { float ty = floor(c.g * 5.0 + 0.5); vec3 cr = ty < 2.0 ? vec3(0.42, 0.33, 0.13) : ty < 3.0 ? vec3(0.16, 0.20, 0.07) : ty < 4.0 ? vec3(0.30, 0.27, 0.11) : vec3(0.20, 0.13, 0.08); cc = mix(cc, cr * (0.75 + 0.5 * m4) * (0.8 + 0.4 * a.a), crop * 0.72); }
    float gr = land * (1.0 - road) * (1.0 - fieldM); gTurf = gr * (1.0 - smoothstep(30.0, 44.0, dist)) * (1.0 - smoothstep(0.62, 0.84, slope)); float mot = smoothstep(0.25, 0.75, n2(w * 0.62) * 0.55 + n2(w * 1.9 + 5.0) * 0.45); mot = mix(0.5, mot, 1.0 - smoothstep(160.0, 700.0, dist)); cc *= mix(vec3(1.0), turfTone(m0, m1, m2) * (0.70 + 0.60 * mot) * mix(1.0, underGrass(dist), 1.0 - smoothstep(0.55, 0.85, slope)), gr); { float lm = dot(cc, vec3(0.3, 0.59, 0.11)), gk = gr * (1.0 - smoothstep(70.0, 190.0, dist)) * (1.0 - smoothstep(0.55, 0.85, slope)) * 0.82; vec3 gt = groundTone(c, m0, m1, m2) * mix(vec3(0.60, 0.68, 0.50), vec3(1.55, 1.50, 1.45), smoothstep(0.15, 0.6, max(c.a, c.b))); cc = mix(cc, gt * (0.45 + 0.55 * clamp(lm / 0.11, 0.2, 2.2)), gk); } /* 草叢之間的地面染成草根色，草簇才不會像貼在灰地上 */ cc *= mix(vec3(1.0), vec3(0.86, 0.89, 0.86) * (0.52 + 0.42 * n2(w * 0.21 + 3.0) + 0.26 * m4) * (0.84 + 0.28 * m1), road * land);
    // 遠處樹林以樹冠色收尾
    float can = land * smoothstep(0.35, 0.7, c.b + jag * 0.4) * smoothstep(900.0, 1900.0, dist); cc = mix(cc, vec3(0.045, 0.060, 0.030) * (0.7 + 0.7 * m3), can * 0.85);
  }
  // 泥路近看有碎石：車輪把石子推到路肩和輪距之間，走過的車轍仍是細土
  { float gk = road * land * (1.0 - fieldM) * (1.0 - pave) * (1.0 - smoothstep(22.0, 48.0, dist)) * (1.0 - rock);
    if (gk > 0.01) {
      vec4 pb = textureGrad(uKitA, vec3(w * 0.83, ${K.shingle_beach}.0), wdx * 0.83, wdy * 0.83);
      float lie = smoothstep(0.42, 0.78, n2(w * 0.9 + 31.0) * 0.5 + m3 * 0.5 + 0.22 * (1.0 - smoothstep(0.45, 0.85, c.r))), stone = gk * (0.35 + 0.65 * lie) * smoothstep(0.30, 0.55, pb.a + 0.2 * lie);
      float lum = dot(cc, vec3(0.3, 0.59, 0.11)), pl = max(0.02, dot(pb.rgb, vec3(0.3, 0.59, 0.11)));
      cc = mix(cc, pb.rgb / pl * lum * clamp(0.30 + pl * 4.5, 0.55, 1.8), stone * 0.9);
      nn += (textureGrad(uKitN, vec3(w * 0.83, ${K.shingle_beach}.0), wdx * 0.83, wdy * 0.83).rg * 2.0 - 1.0) * stone * 1.2;
    }
  }
  // 泥路：車轍沿著路緣等距線走，低窪處積水映天
  float rd = road * land * (1.0 - fieldM), nr = 1.0 - smoothstep(60.0, 190.0, dist), pud = 0.0; if (rd * nr > 0.01) {
    float cr = c.r + (m3 - 0.5) * 0.10, rut = (smoothstep(0.66, 0.72, cr) - smoothstep(0.77, 0.83, cr)) * (1.0 - pave) * (0.55 + 0.45 * m2); float low = n2(w / 2.1 + 19.0) * 0.62 + n2(w / 0.8 + 4.0) * 0.20 + n2(w / 15.0 + 2.0) * 0.30 + rut * 0.15 - (L[i0] == ${K.cobble_rough}.0 ? 0.10 : 0.0) - (dot(cc, vec3(0.33)) - 0.12) * 0.5; float flatK = 1.0 - smoothstep(0.05, 0.13, slope);
    // Rain joins the ruts into pools, leaving the raised gravel rough.
    low += uWet * flatK * (.13 + .09*rut);
    float damp_ = smoothstep(0.62, 0.80, low) * rd * nr; pud = (.12+.88*uWet)*smoothstep(0.80, 0.90, low) * smoothstep(0.7, 0.95, road) * nr * flatK * land; cc *= mix(1.0, 0.70, rut * rd * nr); cc *= mix(1.0, 0.70, damp_); rr = mix(rr, 0.62, damp_); nn.y += rut * 0.10; cc = mix(cc, cc * vec3(0.80, 0.78, 0.75) + vec3(0.006, 0.007, 0.008), pud); rr = mix(rr, mix(.36,.135,uWet), pud); nn *= 1.0 - pud; }
  vec3 Nw = normalize(vec3(N0.x + nn.x * 0.9, N0.y, N0.z - nn.y * 0.9));
  if (rock > 0.01) {
    vec3 Ng = normalize(cross(pdx, pdy)); if (dot(Ng, cameraPosition - vP) < 0.0) Ng = -Ng; vec3 Nb = mix(N0, Ng, smoothstep(0.12, 0.5, 1.0 - dot(N0, Ng))); /* 推擠後朝向變了，貼圖改沿實際的面投影，才不會拉長 */ vec3 b = pow(abs(Nb), vec3(3.0)); b.y *= 0.35; b /= max(1.e-6,b.x + b.y + b.z);
    // Fade before dropping projections to avoid hard seams on rounded faces.
    b *= smoothstep(vec3(.055),vec3(.185),b);
    b /= max(1.e-6,b.x+b.y+b.z);
    vec3 jp = bendJoints(vP); pdx = dFdx(jp); pdy = dFdy(jp);
     float ly = ${K.cliff_pale}.0, bas = smoothstep(0.50, 0.74, m1 * 0.5 + m0 * 0.3 + n2(vec2((w.x + w.y) * 0.11, h * 0.018)) * 0.25 + jag * 0.10); float s = 1.0 / 9.0, s2 = 1.0 / 43.0, broadK = 1.0 - smoothstep(100.0, 150.0, dist); vec4 A = vec4(0.0); vec3 pn = vec3(0.0); vec3 F = vec3(0.0); float kk = n2(vec2(w.x + w.y, h) / 23.0); vec4 ta; vec2 e;
    if (b.x > 0.) { vec2 u = jp.zy; tap(ly, u * s, pdx.zy * s, pdy.zy * s, kk, dualTap, ta, e); A += ta * b.x; pn += vec3(0.0, -e.y, e.x) * b.x; if (broadK > 0.0) F += textureGrad(uKitA, vec3(u * s2, ly), pdx.zy * s2, pdy.zy * s2).rgb * b.x; }
    if (b.z > 0.) { vec2 u = jp.xy; tap(ly, u * s, pdx.xy * s, pdy.xy * s, kk, dualTap, ta, e); A += ta * b.z; pn += vec3(e.x, -e.y, 0.0) * b.z; if (broadK > 0.0) F += textureGrad(uKitA, vec3(u * s2, ly), pdx.xy * s2, pdy.xy * s2).rgb * b.z; }
    if (b.y > 0.) { vec2 u = vP.xz; A += textureGrad(uKitA, vec3(u * s, ly), wdx * s, wdy * s) * b.y; e = textureGrad(uKitN, vec3(u * s, ly), wdx * s, wdy * s).rg * 2.0 - 1.0; pn += vec3(e.x, 0.0, -e.y) * b.y; if (broadK > 0.0) F += textureGrad(uKitA, vec3(u * s2, ly), wdx * s2, wdy * s2).rgb * b.y; }
    vec3 rc = broadK > 0.0 ? mix(A.rgb, A.rgb * dot(F, vec3(0.2126, 0.7152, 0.0722)) / 0.224, 0.45 * broadK) : A.rgb; rc *= 0.86 + 0.3 * m2; float strata = n2(vec2(h * 0.55 + m2 * 2.0, m1 * 3.0)); float seam = smoothstep(.51,.66,strata) - smoothstep(.66,.78,strata);
    rc *= mix(.74,1.16,strata) * (1.-.16*seam); bas *= smoothstep(420.,800.,length(w)); // the core is sandstone all through
    pn.y += .17*seam; rc = mix(rc, rc * vec3(0.50, 0.53, 0.57), bas * 0.85);
    // Spray salt fades in over the splash zone, thins out upwards and runs down from the ledges.
    vec2 fallen = vec2(jp.x + jp.z, h * .13);
    float runs = n2(fallen * vec2(.55,1.)) * .55 + n2(fallen * vec2(1.7,2.1) + 9.) * .45;
    float salt = smoothstep(17.6, 25.0, h + (runs - .5) * 9.0 + (m3 - .5) * 3.0) * (1.0 - smoothstep(22.0, 40.0, h + (m2 - 0.5) * 16.0));
    salt *= smoothstep(.40, .82, m1 * .32 + runs * .50 + m3 * .18 + (A.a - .5) * .16);
    rc = mix(rc, mix(rc * 1.7, vec3(.50,.49,.46), .55) * (.78 + .44 * A.a), salt * .34);
    float led = smoothstep(0.70, 0.86, N0.y + jag * 0.22 + (A.a - .5) * .16) * land; /* 草只長在站得住土的平緩處，45 度以上露岩 */ rc = mix(rc, vec3(0.105, 0.115, 0.045) * (0.6 + 0.9 * m4), led * 0.7);
    float stoneR = .91;
    weatherRock(vP, Nb, dist, uWet, rc, stoneR);
    // The valley-height AO reaches zero under tall walls. Let skylight
    // reflected off the shore reach the shaded rock without lifting paving.
    gAo = mix(gAo, .43+.57*gAo, rock);
    rc *= .18+.82*vCr;
    cc = mix(cc, rc, rock);
    rr = mix(rr, stoneR, rock);
    vec3 face = normalize(mix(N0,Ng,.42*smoothstep(.03,.42,1.-dot(N0,Ng))));
    pn -= face * dot(face,pn);
    Nw = normalize(mix(Nw, normalize(face+pn*(.48+.45*nearK)), rock));
  }
  if (pud > 0.0) { vec2 ev = normalize(cameraPosition.xz - w) * 0.13; Nw = normalize(mix(Nw, vec3(ev.x + sin(w.x * 5.0 + uTime * 1.3) * 0.006, 1.0, ev.y + cos(w.y * 5.6 + uTime * 1.1) * 0.006), pud)); } // 法線略朝鏡頭傾，掠射角才映得到天空而不是地平線
  // 潮間帶：藻痕、水位以下變暗、剛退潮的濕亮面
  float wl = uTide + 0.25 + jag * 0.5, wet = 1.0 - smoothstep(wl - 0.1, wl + 0.9, h); cc = mix(cc, cc * vec3(0.52, 0.57, 0.44), tidal * rock * 0.48); cc *= mix(1.0, 0.60, wet); rr = mix(rr, 0.22, wet * 0.75); float rain = uWet * (1.0 - rock * 0.5); cc *= 1.0 - 0.30 * rain; rr = mix(rr, 0.42, rain * 0.6);
  // Wet earth should retain its diffuse colour at grazing angles. Reserve
  // the narrow highlights for standing water rather than the entire hillside.
  float pasture = land*(1.-rock)*(1.-road);
  float film = max(pud,wet);
  gShine = mix(mix(.52,.09,pasture),1.,film);
  rr = mix(rr,max(.78,rr),pasture*(1.-film));
  cc *= mix(vec3(1.),vec3(.74,.91,.87),pasture);
  col = cc; gR = clamp(rr, 0.1, 1.0); gN = Nw; }
`;
export class DiscTerrain {
  updateContact(p, beds = []) {
    const x = Math.round(p.x/16)*16, z = Math.round(p.z/16)*16;
    if (this.contactCentre.x === x && this.contactCentre.y === z) return;
    this.contactCentre.set(x,z);
    const contacts = collidersNear(x,z,span/2+2);
    for (const b of beds) if (Math.max(Math.abs(x-b.x),Math.abs(z-b.z))<span/2+12) contacts.add(b);
    groundContact(this.contact.image.data,x,z,contacts,contactHeight);
    this.contact.needsUpdate = true;
  }

  constructor(renderer, kitU, tex) {
    this.tex = tex; const p = [], ix = []; for (let j = 0; j <= GRID; j++) for (let i = 0; i <= GRID; i++) p.push(i / GRID, 0, j / GRID);
    for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) { const a = j * (GRID + 1) + i, b = a + 1, c = a + GRID + 1, d = c + 1; (i + j) & 1 ? ix.push(a, c, b, b, c, d) : ix.push(a, c, d, a, d, b); }
    const g = this.geo = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(ix); this.nodes = new Float32Array(MAXN * 4); this.attr = new THREE.InstancedBufferAttribute(this.nodes, 4); this.attr.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iNode', this.attr); g.instanceCount = 0;
    this.contact = new THREE.DataTexture(new Uint8Array(resolution**2),resolution,resolution,THREE.RedFormat);
    this.contact.minFilter = this.contact.magFilter = THREE.LinearFilter;
    this.contactCentre = new THREE.Vector2(Infinity,Infinity);
    this.u = { uContact: { value:this.contact }, uContactCentre: { value:this.contactCentre }, uH: { value: tex.ht }, uNt: { value: tex.nt }, uCt: { value: tex.ct }, uEye: { value: new THREE.Vector3() }, uCoreR: { value: CORE_R - 0.5 }, uMorphStart: { value: .82 } };
    tex.footprints = {uContact:this.u.uContact,uContactCentre:this.u.uContactCentre};
    const m = this.mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }); m.name = 'disc-terrain';
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u, skylight, { uKitA: kitU.uKitA, uKitN: kitU.uKitN, uTide: kitU.uTide, uWet: kitU.uWet, uTime: kitU.uTime,
        uLampP: kitU.uLampP, uLampPower: kitU.uLampPower, uLampColor: kitU.uLampColor }); applyAir(s, 'vP');
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 iNode; uniform vec3 uEye; uniform float uMorphStart, uCoreR; varying vec3 vP; varying float vCr;\n${FIELD_GLSL}`)
        .replace('#include <beginnormal_vertex>', /* glsl */`// All vertices on a shared edge must use the same metric as _visit.
          // A steep height delta must never cause a second level of collapse.
          vec2 dw = iNode.xy + position.xz * iNode.z;
          float mk = smoothstep(uMorphStart, .99, distance(dw,uEye.xz)/iNode.w);
          dw -= fract(position.xz * ${(GRID / 2).toFixed(1)}) * ${(2 / GRID).toFixed(5)} * mk * iNode.z;
          // Snap first so both sides of a mixed-LOD edge project onto the same core circle.
          float radius = length(dw), _tuck = 0.;
          if (radius < uCoreR) {
            dw = radius > 1. ? dw * (uCoreR / radius) : vec2(uCoreR, 0.);
            _tuck = .35 * (1. - smoothstep(uCoreR-4., uCoreR, radius));
          }
          float dh = discH(dw), dd = distance(vec3(dw.x,dh,dw.y),uEye);
          vec2 dg = texture2DLodEXT_(uNt, discUv(dw)); vec3 objectNormal = normalize(vec3(dg.x, sqrt(max(0.02, 1.0 - dot(dg, dg))), dg.y));`)
        .replace('#include <begin_vertex>', /* glsl */`vec3 transformed = vec3(dw.x, dh - _tuck, dw.y); vCr = 1.0; { float st = smoothstep(0.85, 1.7, length(objectNormal.xz) / objectNormal.y) * (1.0 - smoothstep(1000.0, 1900.0, dd)) * smoothstep(${(CORE_R + 2).toFixed(1)}, ${(CORE_R + 40).toFixed(1)}, length(dw)) * (1.0 - smoothstep(0.35, 0.65, textureLod(uCt, discUv(dw), 0.0).r)) * textureLod(uNt, discUv(dw), 0.0).a; /* 推擠公式與 cliff.js 相同，要一起改； 場景地板與道路邊不推擠岩面 */ if (st > 0.0) { vec3 q = transformed; float a1 = abs(vn3(vec3(q.x * 0.085, q.y * 0.012, q.z * 0.085)) - 0.5) * 2.0, a2 = abs(vn3(vec3(q.x * 0.23, q.y * 0.035, q.z * 0.23) + 9.0) - 0.5) * 2.0, st0 = q.y * 0.135 + vn3(q * 0.05) * 2.0, led = floor(st0) + smoothstep(0.55, 0.95, fract(st0)) - st0; float r = sqrt(a1) * 8.0 + sqrt(a2) * 3.2 + led * 1.7 + vn3(q * vec3(0.6, 0.35, 0.6)) * 1.5 - 7.6; vCr = mix(1.0, smoothstep(-6.5, 0.5, r) * 0.72 + 0.28, st); transformed += normalize(vec3(objectNormal.x, 0.12, objectNormal.z)) * r * st; } } vP = transformed;`)
        .replace('attribute vec4 iNode;', 'attribute vec4 iNode;\n#define texture2DLodEXT_(s, u) (textureLod(s, u, 0.0).rg * 2.0 - 1.0)\n');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nfloat gTurf = 0.0;\n${FRAG_PARS}`).replace('#include <opaque_fragment>', TURF_MARK('gTurf'))
        .replace('#include <map_fragment>', '{ vec3 dc; shadeDisc(dc); float cr = length(vP.xz); if (cr < ' + (CORE_R + 170).toFixed(1) + ') { float k = 1.0 - smoothstep(' + (CORE_R - 1).toFixed(1) + ', ' + (CORE_R + 165).toFixed(1) + ', cr + (vn3(vec3(vP.x * 0.03, 0.0, vP.z * 0.03)) - 0.5) * 70.0 * smoothstep(' + CORE_R.toFixed(1) + ', ' + (CORE_R + 40).toFixed(1) + ', cr)); dc *= mix(vec3(1.0), vec3(0.36, 0.34, 0.31), k * (1.0 - smoothstep(3.0, 9.0, vP.y))); } diffuseColor.rgb = dc; } /* 灘地由核心的深泥色漸變到外圈淺砂 */')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gR;').replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(gN, 0.0)).xyz);')
        .replace('#include <aomap_fragment>', /* glsl */`
          { vec3 sky = skyOpen(vP, gN); gAo *= mix(.25, 1., sky.x); reflectedLight.indirectDiffuse *= gAo; reflectedLight.indirectDiffuse += diffuseColor.rgb * lampPool() * max(gN.y, 0.0); }
          reflectedLight.directDiffuse *= mix(.57,1.,gAo);
          reflectedLight.directSpecular *= gShine;
          reflectedLight.indirectSpecular *= mix(.35,1.,gShine)*gAo;
          // Reuse the six actual lanterns selected for the nearby buildings.
          // The occlusion map softens the pool of light at posts and walls.
          if (dot(vViewPosition,vViewPosition)<3600.) {
            float spill = 0.;
            for (int j=0;j<6;j++) {
              vec3 l = uLampP[j].xyz-vP;
              float d2 = dot(l,l);
              if (uLampP[j].w<=0. || d2>121.) continue;
              float edge = 1.-d2/121.;
              float cosine = max(0.,dot(gN,l)*inversesqrt(.08+d2));
              spill += uLampP[j].w*edge*edge*cosine/(1.+.26*d2);
            }
            float fade = 1.-smoothstep(1600.,3600.,dot(vViewPosition,vViewPosition));
            reflectedLight.indirectDiffuse += diffuseColor.rgb*uLampColor*uLampPower*spill*fade*2.3*gAo;
          }
        `);
    };
    m.customProgramCacheKey = () => 'f015-disc-terrain-27'; this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.name = 'disc-terrain'; this.mesh.matrixAutoUpdate = false;
    // 高度極值金字塔
    this.levels = []; let S = 1 << LEAF, k = N / S, lo = new Float32Array(S * S).fill(1e9), hi = new Float32Array(S * S).fill(-1e9); const H = field.H; 
    // 每塊的高低範圍要多算外圍一格：塊邊的頂點會和鄰格內插，陡坡上一格就差十幾公尺，漏算時往下看整塊岩壁會被當成在畫面外
    for (let b = 0; b < S; b++) for (let a = 0; a < S; a++) { let l = 1e9, h = -1e9; for (let j = Math.max(0, b * k - 1); j <= Math.min(N - 1, b * k + k); j++) for (let i = Math.max(0, a * k - 1); i <= Math.min(N - 1, a * k + k); i++) { const v = H[j * N + i]; if (v < l) l = v; if (v > h) h = v; } lo[b * S + a] = l; hi[b * S + a] = h; }
    this.levels[LEAF] = { lo, hi }; for (let l = LEAF - 1; l >= 0; l--) { const s = 1 << l, a = new Float32Array(s * s), b = new Float32Array(s * s), p0 = this.levels[l + 1]; for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) { const q = j * 2 * s * 2 + i * 2, r = q + s * 2; a[j * s + i] = Math.min(p0.lo[q], p0.lo[q + 1], p0.lo[r], p0.lo[r + 1]); b[j * s + i] = Math.max(p0.hi[q], p0.hi[q + 1], p0.hi[r], p0.hi[r + 1]); } this.levels[l] = { lo: a, hi: b }; }
    this.lastProjection = new THREE.Matrix4(); this.lastEye = new THREE.Vector3();
    this.lod = 6.5; this._f = new THREE.Frustum(); this._m = new THREE.Matrix4(); this._b = new THREE.Box3(); this.count = 0;
  }
  update(camera) {
    const e = camera.getWorldPosition(this.u.uEye.value);
    this._m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (this.lastLod === this.lod && this.lastProjection.equals(this._m) && this.lastEye.equals(e)) return;
    this.lastProjection.copy(this._m);
    this.lastEye.copy(e);
    this.lastLod = this.lod;
    this._f.setFromProjectionMatrix(this._m);
    this.count = 0;
    this.changed = false;
    const previousCount = this.geo.instanceCount;
    // A split parent can extend two fine-patch diagonals beyond its
    // split radius. Its coarse neighbour must keep all shared even vertices.
    this.u.uMorphStart.value = Math.max(.72, .51 + Math.SQRT2 / this.lod);
    this._visit(0, 0, 0, e);
    this.geo.instanceCount = this.count;
    if (this.changed || this.count > previousCount) {
      this.attr.clearUpdateRanges();
      this.attr.addUpdateRange(0, this.count * 4);
      this.attr.needsUpdate = true;
    }
  }
  _visit(l, i, j, e) {
    const s = TOP / (1 << l), x0 = i * s - DISC_R, z0 = j * s - DISC_R, L = this.levels[l], q = j * (1 << l) + i, y0 = L.lo[q] - 3, y1 = L.hi[q] + 3; const cx = Math.max(x0, Math.min(0, x0 + s)), cz = Math.max(z0, Math.min(0, z0 + s)); if (cx * cx + cz * cz > DISC_R * DISC_R) return; const fx = Math.max(Math.abs(x0), Math.abs(x0 + s)), fz = Math.max(Math.abs(z0), Math.abs(z0 + s)); if (fx * fx + fz * fz < (CORE_R - 2) ** 2) return;
    this._b.min.set(x0 - PUSH, y0, z0 - PUSH); this._b.max.set(x0 + s + PUSH, y1, z0 + s + PUSH); if (!this._f.intersectsBox(this._b)) return;
    const dx = Math.max(x0 - e.x, 0, e.x - x0 - s), dz = Math.max(z0 - e.z, 0, e.z - z0 - s), d2 = dx * dx + dz * dz, child = (s / 2) * this.lod;
    if (l < LEAF && d2 < child * child) { this._visit(l + 1, i * 2, j * 2, e); this._visit(l + 1, i * 2 + 1, j * 2, e); this._visit(l + 1, i * 2, j * 2 + 1, e); this._visit(l + 1, i * 2 + 1, j * 2 + 1, e); return; }
    if (this.count >= MAXN) return; const n = this.count++ * 4; const range=Math.fround(l===0 ? 1e9 : s*this.lod);
    if (this.nodes[n]===x0 && this.nodes[n+1]===z0 && this.nodes[n+2]===s && this.nodes[n+3]===range) return;
    this.changed=true;
    this.nodes[n] = x0; this.nodes[n + 1] = z0; this.nodes[n + 2] = s; this.nodes[n + 3] = range;
  }
}
export const TERRAIN_LAYERS = KIT_LAYERS.map((l) => l[0]);
