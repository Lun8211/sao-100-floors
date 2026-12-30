// 第 61 层的天空（2026-12-24 第十批）：以前是「一张渐层背景 ＋ 天花板上印的噪声云 ＋ 地平线一圈云 ＋ 太阳贴片 ＋ 星点」五样各画各的，
//   天花板边和白雾墙交界有一道硬边，像盖着一个罩子。现在全部是同一条「朝哪个方向看，那里是什么颜色」的公式：
//   ① 云是真的（2026-12-25）：8K 天空照片（Poly Haven，CC0）拆成「云自己的光」和「盖住几成」两层，一个时间一套；
//   ② 平常每个像素：天的渐层（向阳面、背阳面各一组颜色）＋ 星月 → 再盖上云（查一次图）；手机也便宜；
//   ③ 天花板（上一层的底）还在，照样画：颜色就是它背后的天，只多一点淡淡的梁影，越远越融进空气里 → 边消失了；
//   ④ 湖面最远那一圈、外圈支柱、雾的颜色都用同一条公式，天水之间自然过渡；环境反光也从这里拍。
// 全部用固定的数字算，每次打开都一样。
import { floorFetch } from './files.js';
import { RES } from './res.js';
import * as THREE from 'three';
import { soonEnv } from './later.js';   // 环境反光用的着色器先送去编
import { earlyNight, MILKY_GLSL, METEOR_GLSL, CEIL_Z, galMatrix, bakeNight, buildStars, buildMeteor } from './night.js';   // 夜空的细节都在那边（2026-12-24 第十一批）

// 全景图：横＝方位，竖＝仰角（-2 度到 90 度，靠地平线的地方排得密一点）
const MAPV = /* glsl */`
#define EL_A 0.45
float v2el(float v) { return radians(-2.0 + 92.0 * (EL_A * v + (1.0 - EL_A) * v * v)); }
float el2v(float el) { float t = clamp((degrees(el) + 2.0) / 92.0, 0.0, 1.0); return (-EL_A + sqrt(EL_A * EL_A + 4.0 * (1.0 - EL_A) * t)) / (2.0 * (1.0 - EL_A)); }
`;
const VSQ = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

// ---------- 细噪声的材料（银河、月亮上的暗斑、云边的碎毛）：一块 128 见方、上下左右前后都接得起来的 3D 噪声 ----------
const NOISE_FS = /* glsl */`
precision highp float; precision highp int;
varying vec2 vUv; uniform float uZ;
uvec3 pcg(uvec3 v) { v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v; }
vec3 h3(ivec3 p, int per, int sd) { p = ((p % per) + per) % per; return vec3(pcg(uvec3(p) + uvec3(uint(sd) * 71u, uint(sd) * 113u, uint(sd) * 197u)) & 0xffffu) / 65535.0; }
float grad(vec3 p, int per, int sd) {   // 平滑起伏（梯度噪声）
  ivec3 i = ivec3(floor(p)); vec3 f = fract(p), u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0); float r = 0.0;
  for (int k = 0; k < 8; k++) { ivec3 o = ivec3(k & 1, (k >> 1) & 1, (k >> 2) & 1); vec3 g = normalize(h3(i + o, per, sd) * 2.0 - 1.0 + 1e-4), w = mix(1.0 - u, u, vec3(o)); r += dot(g, f - vec3(o)) * w.x * w.y * w.z; }
  return r;
}
float cell(vec3 p, int per, int sd) {   // 一颗颗的球（离最近的点多远）
  ivec3 i = ivec3(floor(p)); vec3 f = fract(p); float m = 1.0;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec3 d = vec3(x, y, z) + h3(i + ivec3(x, y, z), per, sd) - f; m = min(m, dot(d, d)); }
  return 1.0 - sqrt(m);
}
void main() {
  vec3 p = vec3(vUv, uZ);
  float w1 = cell(p * 4.0, 4, 1), w2 = cell(p * 9.0, 9, 2), w3 = cell(p * 19.0, 19, 3), w4 = cell(p * 38.0, 38, 4);
  float g1 = 0.0, g2 = 0.0, a = 0.5; int per = 4;
  for (int k = 0; k < 5; k++) { g1 += a * grad(p * float(per), per, 10 + k); g2 += a * grad(p * float(per), per, 20 + k); a *= 0.52; per *= 2; }
  gl_FragColor = vec4(clamp(w1 * 0.62 + w2 * 0.27 + w3 * 0.13 + g1 * 0.25, 0.0, 1.0), clamp(w2 * 0.55 + w3 * 0.3 + w4 * 0.2, 0.0, 1.0), clamp(g1 * 0.85 + 0.5, 0.0, 1.0), clamp(g2 * 0.85 + 0.5, 0.0, 1.0));
}`;

// ---------- 平常画天用的公式 ----------
// 黄昏的转移门广场（uPz.x＝几成，map.js 每格给；别的时候＝0，什么都不变）：太阳四周的云被照透——厚的地方橘红、薄的地方金黄，那里是整张画最亮的地方；
//   背着太阳那边贴着湖面的天沉成暗褐红，拱廊才跳得出来。天空、湖面远处、倒影、外圈支柱都用这一条，接起来才没有缝。d＝看的方向、s＝太阳的方向
const PZ_GLSL = /* glsl */`
uniform vec4 uPz; uniform vec3 uPzC;
vec3 pzLow(vec3 d, vec3 s) { return mix(vec3(1.0), vec3(0.50, 0.34, 0.33), uPz.x * smoothstep(24.0, 48.0, degrees(acos(clamp(dot(d, s), -1.0, 1.0)))) * (1.0 - smoothstep(5.0, 17.0, degrees(asin(clamp(d.y, -1.0, 1.0)))))); }
vec3 pzSky(vec3 c, vec3 d, vec3 s) {
  if (uPz.x < 0.001) return c; float a = degrees(acos(clamp(dot(d, s), -1.0, 1.0))), l = dot(c, vec3(0.2126, 0.7152, 0.0722)), b = uPz.z + uPz.w * l / (1.0 + 0.9 * l);
  return mix(c, b * mix(vec3(1.42, 0.50, 0.15), uPzC, smoothstep(0.16, 0.85, b)), 0.80 * uPz.x * exp(-a * a / uPz.y)) * pzLow(d, s);
}
`;
const BASE_GLSL = PZ_GLSL + /* glsl */`
uniform vec3 uSk[10]; uniform vec3 uSunD, uGlowC, uCityC; uniform vec4 uGlowP, uCity;
// 天的底色（没有云）：d＝看的方向。前五个颜色是背太阳那边（地平线、4 度、12 度、32 度、头顶），后五个是太阳那边
vec3 skyBase(vec3 d) {
  float e = degrees(asin(clamp(d.y, -1.0, 1.0))), l = length(d.xz) + 1e-4, s = 0.5 + 0.5 * dot(d.xz / l, normalize(uSunD.xz)) * min(1.0, l * 1.25);   // 头顶附近没有「哪一边」，慢慢变一样
  s = s * s * (3.0 - 2.0 * s); s = mix(s, s * s, 0.35);
  vec4 k = vec4(smoothstep(-0.6, 5.0, e), smoothstep(2.0, 14.0, e), smoothstep(9.0, 36.0, e), smoothstep(28.0, 90.0, e));
  vec3 c = mix(uSk[0], uSk[5], s); c = mix(c, mix(uSk[1], uSk[6], s), k.x); c = mix(c, mix(uSk[2], uSk[7], s), k.y); c = mix(c, mix(uSk[3], uSk[8], s), k.z); c = mix(c, mix(uSk[4], uSk[9], s), k.w);
  float a = degrees(acos(clamp(dot(d, uSunD), -1.0, 1.0)));   // 离太阳（月亮）几度
  c += uGlowC * (uGlowP.x * exp(-a / uGlowP.y) + uGlowP.z * exp(-a / uGlowP.w));
  float cg = 0.5 + 0.5 * dot(d.xz / l, uCity.xy);   // 城的灯光把低处的雾映暖一点点
  c += uCityC * uCity.z * exp(-max(e, 0.0) / 3.2) * mix(uCity.w, 1.0, pow(cg, 14.0));
  return c;
}
`;
// 换时间那几秒用：换之前、换之后两个时间各自的天色（同一条公式，颜色各用各的）。两片天空各自画好再慢慢换；
// 如果把天色、「盖住几成」、云分开来混，云边会冒出一圈紫红色的补丁
const PAIR_GLSL = 'uniform vec3 uSk2[20], uSun2[2], uGl2[2]; uniform vec4 uGp2[2];' + [0, 1].map((k) => [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].reduce((t, i) => t.split('uSk[' + i + ']').join('uSk2[' + (k * 10 + i) + ']'), BASE_GLSL.slice(BASE_GLSL.indexOf('vec3 skyBase('))).replace('skyBase', 'skyBase' + k).replace(/uSunD/g, 'uSun2[' + k + ']').replace(/uGlowC/g, 'uGl2[' + k + ']').replace(/uGlowP/g, 'uGp2[' + k + ']')).join('');
const SKY_GLSL = /* glsl */`
precision highp sampler3D;
uniform sampler2D tKa, tKb, tD; uniform vec4 uDrift, uKm, uStar, uRib; uniform vec3 uDiscC; uniform vec4 uDiD; uniform vec2 uDiA; uniform vec4 uDisc; uniform float uDiscK, uCloud, uT; uniform sampler2D tMoon;
${BASE_GLSL}
${PAIR_GLSL}
${MAPV}
// 云：rgb＝云自己的光、a＝把后面的天盖住几成。换时间时两张慢慢换（uKm＝换了几成、两张各自的最大亮度、贴图多宽）
vec4 kA, kB; vec4 cloud(vec2 uv, vec4 g) { kA = textureGrad(tKa, uv, g.xy, g.zw) * uCloud; kA.rgb *= uKm.y; kB = kA; if (uKm.x > 0.001) { kB = textureGrad(tKb, uv, g.xy, g.zw) * uCloud; kB.rgb *= uKm.z; } return mix(kA, kB, uKm.x); }
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
${MILKY_GLSL}
${METEOR_GLSL}
vec3 skyColor(vec3 d, vec3 cam, float px) {
  float el = asin(clamp(d.y, -1.0, 1.0)), az = atan(d.z, d.x), e = degrees(el), cs = dot(d, uSunD);
  vec3 c = skyBase(d), c0 = c; kA = kB = vec4(0.0);
  float uv0 = az / 6.2831853 + 0.5; vec2 uv = vec2(uv0, el2v(el)), u2 = vec2(fract(uv.x + 0.5) - 0.5, uv.y);   // 正西那条接缝：两种写法挑没有跳的那个算「一个像素多大」
  vec2 gx = dFdx(uv), gy = dFdy(uv), hx = dFdx(u2), hy = dFdy(u2); if (abs(hx.x) + abs(hy.x) < abs(gx.x) + abs(gy.x)) { gx = hx; gy = hy; } vec4 g = vec4(gx, gy);
  vec4 cl = vec4(0.0); if (uCloud > 0.0 && e > -1.9) {
    vec2 q = uv + vec2(uDrift.x, 0.0); cl = cloud(q, g); float mag = 1.0 - smoothstep(0.30, 0.95, max(length(g.xy), length(g.zw) * 0.19) * uKm.w);   // mag＝现在比照片放大多少：镜头拉近时云边会糊，用细噪声把边啃碎一点
    if (mag > 0.01 && cl.a > 0.004) { float n = texture2D(tD, vec2(q.x * 61.0, q.y * 13.0)).r * 0.6 + texture2D(tD, vec2(q.x * 173.0, q.y * 37.0)).b * 0.4 - 0.5, a = clamp(cl.a + n * mag * 2.2 * cl.a * (1.0 - cl.a), 0.0, 1.0); a /= cl.a; cl *= a; kA *= a; kB *= a; }
  }
  // ---- 夜空：银河（一张烤好的图，再加一层细的颗粒）、流星；星星是另外画的点（night.js）----
  if (uStar.y > 0.001 && e > 0.3) {
    vec3 mw = milky(d); float mg = texture2D(tD, d.xz * 2.3 + d.y * 1.7).g, m2 = texture2D(tD, d.zx * 5.1 - d.y * 3.9).r;
    c += mw * (0.72 + 0.34 * mg + 0.24 * m2) * uStar.y * smoothstep(1.0, 13.0, e) * (1.0 - 0.75 * exp(-degrees(acos(clamp(cs, -1.0, 1.0))) / 12.0)) * (uDiscK > 0.01 && uDiscK < 0.5 ? 0.8 : 1.0);
  }
  if (uMeA.w > 0.001) c += meteor(d, px);
  if (uDisc.y > 0.01 && e < 7.0) {   // 夜里贴着湖面的薄雾：一层一层横着的，有深有浅（不然地平线上是一整条单色）
    float f1 = textureLod(tD, vec2(uv0 * 7.0 + uDrift.x * 3.0, e * 0.052), 0.0).b, f2 = textureLod(tD, vec2(uv0 * 23.0 + 0.3, e * 0.17 + 0.4), 0.0).r, k = uDisc.y * smoothstep(7.0, 1.0, e);
    c *= mix(1.0, 0.62 + 0.62 * smoothstep(0.3, 0.72, f1 * 0.62 + f2 * 0.38), k) * mix(1.0, 1.0 - 0.22 * smoothstep(-0.5, 2.4, e), k);
  }
  // ---- 太阳、月亮 ----
  float ang = degrees(acos(clamp(cs, -1.0, 1.0)));
  float an2 = degrees(acos(clamp(dot(d, uDiD.xyz), -1.0, 1.0)));   // 离圆盘中心几度
  if (uDiscK > 0.0 && an2 < uDiD.w * 1.6) {
    float w = max(degrees(px) * 1.2, 0.02), m = (1.0 - smoothstep(uDiD.w - w, uDiD.w + w, an2)) * uDiA.y;
    vec3 rx = normalize(cross(uDiD.xyz, vec3(0.0, 1.0, 0.0))), ry = cross(rx, uDiD.xyz); vec2 q = vec2(dot(d, rx), dot(d, ry)) / radians(uDiD.w);
    c = mix(c, uDiscC * mix(vec3(1.0), texture2D(tMoon, q / 2.04 + 0.5).rgb, uDiA.x), m * uDiscK * (1.0 - smoothstep(0.12, 0.62, cl.a)));   // 云后面的太阳、月亮：薄的透一点，厚的整个挡住
  }
  if (uDisc.y > 0.01) { float hr = ang - 22.0; c += uGlowC * uDisc.y * (hr < 0.0 ? exp(-hr * hr / 0.7) : exp(-hr / 2.6)) * (0.007 + 0.03 * cl.a) * vec3(1.06, 1.0, 0.97); }   // 月晕：离月亮 22 度一圈很淡的光
  // ---- 天花板（上一层的底）：隔着很厚的空气，只看得到一点点大梁的影子，越远越淡 ----
  #ifdef CEILING
  if (uRib.x > 0.0 && d.y > 0.01) {
    vec2 p = cam.xz + d.xz * ((vWP.y - cam.y) / d.y) - vec2(${'${FCX}'}, ${'${FCZ}'}); float r = length(p), w = r * px / max(d.y, 0.05) + 4.0;
    float ph = (atan(p.y, p.x) + 1.5707963 + 0.063) / 6.2831853 * 22.0, arc = abs(fract(ph + 0.5) - 0.5) * 6.2831853 / 22.0 * r, ring = abs(fract(r / 420.0) - 0.5) * 420.0;
    float rb = max(1.0 - smoothstep(9.0, 9.0 + w * 2.0, arc), 1.0 - smoothstep(6.0, 6.0 + w * 2.0, ring)) * exp(-length(p - (cam.xz - vec2(${'${FCX}'}, ${'${FCZ}'}))) / uRib.y) * smoothstep(250.0, 1100.0, r);
    c *= 1.0 - uRib.x * rb;
  }
  #endif
  // ---- 云 ----
  if (uKm.x > 0.001) c = mix(skyBase0(d) * (1.0 - kA.a) + kA.rgb, skyBase1(d) * (1.0 - kB.a) + kB.rgb, uKm.x) + (c - c0) * (1.0 - cl.a);   // 正在换时间：两片天空各自画好再换（c - c0＝星河、太阳月亮这些另外加上去的）
  else c = c * (1.0 - cl.a) + cl.rgb;
  c = pzSky(c, d, uSunD);
  c += uCityC * uCity.z * 0.45 * cl.a * exp(-max(e, 0.0) / 5.0);   // 低处的云底被城的灯映暖一点点
  return c;
}
`;

// ---------- 三个时间的颜色（色调映射之前的亮度：hex × 倍数）----------
const C = (hex, k = 1) => { const c = new THREE.Color(hex).multiplyScalar(k); return [c.r, c.g, c.b]; };
const P = {
  // M＝贴图里云的光除以多少存的、dr＝云来回飘几度（照片里的云是照太阳的方向亮的，不能飘太远）、parts＝大图切成几块
  day: {
    // 背太阳 / 向太阳：地平线、4 度、12 度、32 度、头顶
    sk: [C('#B2D1F6', 0.98), C('#98C1F0', 0.93), C('#6AA2E3', 0.86), C('#4079C4', 0.79), C('#2B59A2', 0.73), C('#C9E0F8', 1.02), C('#AFD0F4', 0.98), C('#88B4E8', 0.91), C('#5A93DA', 0.86), C('#3A72C2', 0.8)],
    glowC: C('#FFEAB4', 1.0), glowP: [5.0, 1.9, 0.2, 13.0], disc: [0.75, 0, 0, 0], discC: C('#FFF6E4', 7),
    M: 3.0999999046325684, dr: 5.0, parts: 4,
    star: [0, 0, 0.5, 11], rib: [0.045, 1500, 0, 0], cityC: [0, 0, 0], city: [0, 0], fogK: 0.6,
  },
  dusk: {
    sk: [C('#FF987E', 0.508), C('#FF958B', 0.381), C('#FFA8C1', 0.205), C('#DFC6FF', 0.102), C('#B5BEFF', 0.079), C('#FF8F52', 0.835), C('#FF8D52', 0.648), C('#FF9461', 0.468), C('#FFBCCC', 0.174), C('#C4C1FF', 0.1)],
    glowC: C('#FFC078', 1.0), glowP: [1.95, 3.4, 0.2, 15.0], disc: [0.85, 0, 0, 0], discC: C('#FFE3B0', 7),
    M: 2.1500000953674316, dr: 0.4, parts: 4,
    star: [0.16, 0, 24, 52], rib: [0.045, 1500, 0, 0], cityC: C('#FF9A4A'), city: [0.04, 0.3], fogK: 0.55,
  },
  night: {
    // 天顶深而干净的靛蓝 → 中段带一点紫 → 低处一层青色的气辉 → 地平线薄薄一层灰蓝的雾光（城那边再加暖光）
    sk: [C('#4C5D78', 0.56), C('#2E4062', 0.56), C('#1E2C4C', 0.54), C('#19223F', 0.52), C('#161D38', 0.6), C('#5A6C86', 0.55), C('#394C6C', 0.57), C('#253553', 0.56), C('#1A2442', 0.53), C('#171E3A', 0.6)],
    glowC: C('#C3D0EA', 1.0), glowP: [0.32, 1.8, 0.045, 11.0], disc: [0.8, 1, 0, 0], discC: C('#F8F4EA', 1.7),
    M: 0.550000011920929, dr: 2.4, parts: 4,
    star: [1, 0.15, 0.5, 12], rib: [0.05, 1500, 0, 0.72], cityC: C('#FF9A4C'), city: [0.04, 0.14], fogK: 0.5,   // star＝[星星多亮, 银河多亮, 从几度开始看得到, 到几度全亮]
  },
};

const SPLIT_FS = 'precision highp sampler3D; uniform sampler3D t; varying vec2 vUv; void main() { vec4 a = texture(t, vec3(vUv * 2.0, 0.23)), b = texture(t, vec3(vUv, 0.61)); gl_FragColor = vec4(a.b, a.g, b.a, a.r); }';
const JOIN_FS = 'uniform sampler2D t; varying vec2 vUv; void main() { vec2 p = vec2(vUv.x, 0.5 - 0.5 * vUv.y); gl_FragColor = vec4(texture2D(t, p).rgb, texture2D(t, vec2(p.x, p.y + 0.5)).g); }';   // 图的上半＝云自己的光、下半＝盖住几成（图是从上往下存的，顺便翻过来）
export const earlySky = () => [...earlyNight(), [VSQ, SPLIT_FS, { toneMapped: false }], [VSQ, NOISE_FS, { toneMapped: false }], [VSQ, JOIN_FS, { toneMapped: false }]];   // 提早编译的清单
export function buildSky({ renderer, half = false, dirs, floor, noise = null, noCloud = false, prof = null }) {
  const t00 = performance.now(), V3 = (a) => new THREE.Vector3(a[0], a[1], a[2]), V4 = (a) => new THREE.Vector4(a[0], a[1], a[2] || 0, a[3] || 0);
  const sun = {}; for (const n in P) sun[n] = V3(dirs[n].sun).normalize();
  // ---- 细噪声 ----
  const cam = new THREE.Camera(), scn = new THREE.Scene(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; scn.add(quad);
  const keep = [renderer.getRenderTarget(), renderer.toneMapping, renderer.autoClear], gl = renderer.getContext(); renderer.autoClear = false;
  const draw = (mat, rt, layer) => { quad.material = mat; renderer.setRenderTarget(rt, layer); renderer.render(scn, cam); };
  const NS = half ? 64 : 128, n3 = new THREE.WebGL3DRenderTarget(NS, NS, NS, { depthBuffer: false }); Object.assign(n3.texture, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, wrapR: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const nm = new THREE.ShaderMaterial({ vertexShader: VSQ, fragmentShader: NOISE_FS, uniforms: { uZ: { value: 0 } }, depthTest: false, depthWrite: false, toneMapped: false });
  for (let k = 0; k < NS; k++) { nm.uniforms.uZ.value = (k + 0.5) / NS; draw(nm, n3, k); }
  gl.flush(); if (prof) prof('noise');
  // ---- 云的照片 ----
  //   small＝很小的一张（开网页就载，环境反光、大的还没到以前先用）；big＝大的，只留现在这个时间（换时间时加上新的那个，换完把旧的放掉）
  const BIG = !half && renderer.capabilities.maxTextureSize >= 8192, IBL = new THREE.ImageBitmapLoader(), TB = new URL('./textures/', import.meta.url).href, blank = new THREE.DataTexture(new Uint8Array(4), 1, 1); blank.needsUpdate = true; IBL.setOptions({ premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const get = (f) => new Promise((ok, no) => IBL.load(TB + f, ok, undefined, () => no(new Error('天空贴图载不到：' + f)))), files = (n, big) => (!big ? ['s'] : BIG ? Array.from({ length: P[n].parts }, (_, i) => i) : ['h']).map((k) => `sky_${n}_${k}.webp`), frame = () => new Promise((r) => { let d = 0; const f = () => { if (!d) { d = 1; r(); } }; requestAnimationFrame(f); setTimeout(f, 120); });
  const jm = new THREE.ShaderMaterial({ vertexShader: VSQ, fragmentShader: JOIN_FS, uniforms: { t: { value: null } }, depthTest: false, depthWrite: false, toneMapped: false }), TX = {}; for (const n in P) TX[n] = { small: null, big: null, ask: {} };
  let calm = false;   // 开好以后才一帧传一块给显卡（画面不会顿）；开网页那段一口气做完
  const pend = new Set(); function want(n, big) {
    const q = TX[n], k = big ? 'big' : 'small'; if (q[k] || q.ask[k]) return q.ask[k] || Promise.resolve();
    const p = (async () => {
      const bm = await Promise.all(files(n, big).map(get)), w = bm[0].width, h = bm[0].height / 2, r = new THREE.WebGLRenderTarget(w * bm.length, h, { colorSpace: THREE.SRGBColorSpace, depthBuffer: false, wrapS: THREE.RepeatWrapping, generateMipmaps: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 4 });
      for (let i = 0; i < bm.length; i++) {
        if (calm) await frame(); const t = Object.assign(new THREE.Texture(bm[i]), { flipY: false, colorSpace: THREE.SRGBColorSpace, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, needsUpdate: true }), o = [renderer.getRenderTarget(), renderer.autoClear];
        jm.uniforms.t.value = t; r.viewport.set(w * i, 0, w, h); r.texture.generateMipmaps = i === bm.length - 1; renderer.autoClear = false; draw(jm, r); renderer.setRenderTarget(o[0]); renderer.autoClear = o[1]; t.dispose(); bm[i].close();
      }
      if (q.drop) { r.dispose(); q.drop = false; q.ask[k] = null; return; } q[k] = r; if (bind) bind();
    })().catch((e) => { console.warn(e.message); q.ask[k] = null; }).finally(() => pend.delete(p)); q.ask[k] = p; pend.add(p); return p;
  }
  let bind = null; for (const n in P) want(n, false);
  { const n = typeof window !== 'undefined' && window.__time1; if (n && P[n]) want(n, true); }   // 开场第一眼那个时间的大图现在就开始载、解码（index.html 先算好是哪个；2026-12-25 以前等城盖完才开始，开门前白等）
  // 细噪声（边上的碎块、星河、月亮上的暗斑）：没给的话自己从 3D 噪声切一片
  let tD = noise; if (!tD) { const r = new THREE.WebGLRenderTarget(256, 256, { depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); const m = new THREE.ShaderMaterial({ vertexShader: VSQ, fragmentShader: SPLIT_FS, uniforms: { t: { value: n3.texture } }, depthTest: false, depthWrite: false, toneMapped: false }); draw(m, r); m.dispose(); tD = r.texture; }

  const NT = bakeNight({ draw, tN: n3.texture, half }); if (prof) prof('night');
  // ---- 画天用的数字（天、天花板、湖面、支柱共用同一份）----
  const U = { tMW: { value: NT.mw }, tMoon: { value: NT.moon }, uGal: { value: galMatrix() }, uMeA: { value: new THREE.Vector4() }, uMeB: { value: new THREE.Vector3(0, 1, 0) }, uStP: { value: new THREE.Vector4(1, 1, 1, 0) }, tKa: { value: blank }, tKb: { value: blank }, uKm: { value: new THREE.Vector4(0, 1, 1, 4096) }, uDiD: { value: new THREE.Vector4(0, 1, 0, 1) }, uDiA: { value: new THREE.Vector2(0, 1) }, uSk2: { value: Array.from({ length: 20 }, () => new THREE.Vector3()) }, uSun2: { value: [new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 1, 0)] }, uGl2: { value: [new THREE.Vector3(), new THREE.Vector3()] }, uGp2: { value: [new THREE.Vector4(1, 1, 1, 1), new THREE.Vector4(1, 1, 1, 1)] }, tD: { value: tD }, uSk: { value: Array.from({ length: 10 }, () => new THREE.Vector3()) }, uSunD: { value: new THREE.Vector3(0, 1, 0) }, uGlowC: { value: new THREE.Vector3() }, uGlowP: { value: new THREE.Vector4() }, uCityC: { value: new THREE.Vector3() }, uCity: { value: new THREE.Vector4(1, 0, 0, 0) },
    uDrift: { value: new THREE.Vector4() }, uStar: { value: new THREE.Vector4() }, uRib: { value: new THREE.Vector4() },
    uDiscC: { value: new THREE.Vector3() }, uDisc: { value: new THREE.Vector4() }, uDiscK: { value: 1 }, uCloud: { value: noCloud ? 0 : 1 }, uT: { value: 0 }, uPz: { value: new THREE.Vector4(0, 700, 0.12, 2.0) }, uPzC: { value: new THREE.Vector3(1.24, 0.90, 0.36) } };   // uPz＝[广场黄昏几成（map.js 每格给）, 金色铺多宽, 保底多亮, 照原来的亮度放大几倍]
  const MAP = [['glowC', 'uGlowC'], ['glowP', 'uGlowP'], ['disc', 'uDisc'], ['discC', 'uDiscC'], ['star', 'uStar'], ['rib', 'uRib'], ['cityC', 'uCityC']];
  let cityK = 0, fogK = 0.5, drK = 0, pair = ['day', 'day', 1];
  // 把现在要用的两张云接上：大的到了用大的，还没到先用小的
  bind = () => { const [a, b, e] = pair, X = TX[a].big || TX[a].small, Y = TX[b].big || TX[b].small; U.tKa.value = X ? X.texture : blank; U.tKb.value = Y ? Y.texture : blank; U.uKm.value.set(a === b ? 0 : e, P[a].M, P[b].M, (Y || X || { width: 4096 }).width); };
  // 从时间 a 走到时间 b 的 e 成（换时间时慢慢变；平常 e＝1）
  function mix(a, b, e) {
    const x = P[a], y = P[b], L = (p, q) => p + (q - p) * e;
    x.sk.forEach((c, i) => U.uSk.value[i].set(L(c[0], y.sk[i][0]), L(c[1], y.sk[i][1]), L(c[2], y.sk[i][2])));
    for (const [k, u] of MAP) U[u].value.fromArray(x[k].map((v, i) => L(v, y[k][i])));
    U.uSunD.value.copy(sun[a]).lerp(sun[b], e).normalize(); drK = L(x.dr, y.dr) / 360; cityK = L(x.city[0], y.city[0]); U.uCity.value.w = L(x.city[1], y.city[1]); fogK = L(x.fogK, y.fogK);
    U.uCity.value.z = cityK; pair = [a, b, e]; { const n = a === b || e >= 0.5 ? b : a, u = sun[n], l = u.length(); U.uDiD.value.set(u.x / l, u.y / l, u.z / l, P[n].disc[0]); U.uDiA.value.set(P[n].disc[1], a === b ? 1 : Math.pow(Math.abs(2 * e - 1), 0.7)); U.uDiscC.value.fromArray(P[n].discC); } if (a !== b) [a, b].forEach((n, k) => { P[n].sk.forEach((c, i) => U.uSk2.value[k * 10 + i].fromArray(c)); U.uSun2.value[k].copy(sun[n]).normalize(); U.uGl2.value[k].fromArray(P[n].glowC); U.uGp2.value[k].fromArray(P[n].glowP); }); bind();
  }
  mix('day', 'day', 1);
  const GL = SKY_GLSL.split('${FCX}').join(floor.x.toFixed(1)).split('${FCZ}').join(floor.z.toFixed(1));
  const FS = 'varying vec3 vWP;' + GL + /* glsl */`
void main() {
  #ifdef CEILING
  vec3 v = vWP - cameraPosition;
  #else
  vec3 v = vWP;
  #endif
  vec3 d = normalize(v); float px = max(length(dFdx(d)), length(dFdy(d)));
  gl_FragColor = vec4(skyColor(d, cameraPosition, px), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
  const domeMat = new THREE.ShaderMaterial({ uniforms: U, side: THREE.DoubleSide, depthWrite: false, fog: false, fragmentShader: FS,
    vertexShader: 'varying vec3 vWP; void main() { vWP = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }' });   // 永远在最远处、跟着镜头走
  const ceilMat = new THREE.ShaderMaterial({ uniforms: U, side: THREE.DoubleSide, fog: false, defines: { CEILING: 1 }, fragmentShader: FS,
    vertexShader: 'varying vec3 vWP; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vWP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; if (cameraPosition.y < w.y) gl_Position.z = gl_Position.w * ' + CEIL_Z + '; }' });
  const dome = new THREE.Mesh(new THREE.IcosahedronGeometry(100, 3), domeMat); dome.frustumCulled = false; dome.renderOrder = 60;   // 排在所有实心的东西后面画：被山、房子挡住的地方不用算
  const ST = buildStars(U, half), meteor = buildMeteor(U); dome.add(ST.pts);
  const RM = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null, still = () => (RM && RM.matches) || document.body.classList.contains('still'), dbs = new THREE.Vector2();   // 减少动态：星星不闪、没有流星、鹿的腿不动

  // ---- 环境反光用的全景（上半是天，下半是地面反上来的颜色）----
  const envs = {}, em = new THREE.ShaderMaterial({ uniforms: { ...U, uGr: { value: new THREE.Vector3() }, uK: { value: 1 }, uMoE: { value: new THREE.Vector4(0, 1, 0, 0) } }, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: VSQ,
    fragmentShader: 'varying vec2 vUv; uniform vec3 uGr; uniform float uK; uniform vec4 uMoE;' + GL + /* glsl */`
void main() { float az = (vUv.x - 0.5) * 6.2831853, el = (vUv.y - 0.5) * 3.14159265; vec3 d = vec3(cos(az) * cos(el), sin(el), sin(az) * cos(el));
  vec3 up = min(skyColor(vec3(d.x, max(d.y, 0.0), d.z), vec3(0.0), 0.006), vec3(6.0)); if (uMoE.w > 0.0) { float ma = degrees(acos(clamp(dot(d, uMoE.xyz), -1.0, 1.0))); up += vec3(0.62, 0.76, 1.08) * uMoE.w * (exp(-ma * ma / 260.0) + 0.16 * exp(-ma / 34.0)); } gl_FragColor = vec4(mix(up, uGr, smoothstep(0.0, 0.25, -d.y)) * uK, 1.0); }` });
  { const r8 = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }), o = renderer.getRenderTarget(); quad.material = em; renderer.setRenderTarget(r8); renderer.compile(scn, cam); renderer.setRenderTarget(o); r8.dispose(); }   // 环境图那支先送去编，等「上色」用到时已经好了
  let now = 'day';
  function env(name, ground, k = 1) {
    if (envs[name]) return envs[name].texture;
    const rt = new THREE.WebGLRenderTarget(1024, 512, { type: THREE.HalfFloatType, depthBuffer: false }); rt.texture.mapping = THREE.EquirectangularReflectionMapping; const big = TX[name].big; TX[name].big = null;   // 反光图一律照小的那张云拍：大的先到、后到都一样
    const cur = [renderer.getRenderTarget(), renderer.autoClear], dk = U.uDiscK.value, pz = U.uPz.value.x; mix(name, name, 1); U.uDiscK.value = 0; U.uPz.value.x = 0; U.uCity.value.z = 0; em.uniforms.uGr.value.set(ground[0], ground[1], ground[2]); em.uniforms.uK.value = k; const mk = dirs[name].key; if (mk) { const q = V3(mk).normalize(); em.uniforms.uMoE.value.set(q.x, q.y, q.z, dirs[name].keyK || 1); } else em.uniforms.uMoE.value.w = 0;
    renderer.autoClear = false; draw(em, rt); renderer.setRenderTarget(cur[0]); renderer.autoClear = cur[1]; TX[name].big = big; mix(now, now, 1); U.uDiscK.value = dk; U.uPz.value.x = pz;
    return (envs[name] = rt).texture;
  }
  const envDone = half ? null : soonEnv(renderer);
  renderer.setRenderTarget(keep[0]); renderer.autoClear = keep[2]; nm.dispose(); n3.dispose();

  // ---- 每一帧：云慢慢飘、城在哪个方向 ----
  const v = new THREE.Vector3(), f = new THREE.Vector3(), tmp = new THREE.Color(); let clock = 0;
  const S5 = (x) => { const s = x * x * (3 - 2 * x); return s + (s * s - s) * 0.35; };
  return {
    U, dome, ceilMat, BASE_GLSL, PZ_GLSL, env, freeEnv() { for (const n in envs) envs[n].dispose(); em.dispose(); if (envDone) envDone(); },   // 环境反光做好以后，拍出来的全景图就不用留在显卡里了
    mix(a, b, e) { now = b; if (!TX[b].big) want(b, true); mix(a, b, e); },
    setTime(n) { now = n; want(n, true); mix(n, n, 1); for (const k in TX) if (k !== n) { if (TX[k].big) { TX[k].big.dispose(); TX[k].big = TX[k].ask.big = null; } else if (TX[k].ask.big) TX[k].drop = true; } TX[n].drop = false; },   // 换好了：别的时间的大图放掉
    // 等现在这个时间的云都到齐（开网页时、拍照前用）；opened()＝开好了，其他两个时间的档先下载到浏览器里（电脑才做），换时间就不用等网路
    async ready() { while (pend.size) await Promise.all([...pend]); }, opened() { calm = true; if (BIG) setTimeout(async () => { for (const n in P) if (n !== now) for (const f of files(n, true)) await floorFetch(TB + f, { priority: 'low' }).then((r) => r.blob()).catch(() => 0); }, 9000); },
    ms: performance.now() - t00,
    // dt 秒；camera＝镜头；cx, cz＝城在哪里
    update(dt, camera, cx, cz) {
      clock += dt; const calm = still(); if (!calm) U.uT.value = clock % 3600;
      const sOn = U.uStar.value.x > 0.004; ST.pts.visible = sOn;
      if (sOn) { renderer.getDrawingBufferSize(dbs); U.uStP.value.set(Math.min(2.6, Math.max(0.95, dbs.y * RES.s / 880)), Math.min(1.5, Math.max(0.72, Math.pow(0.5 * camera.projectionMatrix.elements[5], 0.4))), calm ? 0 : 1, 0); }   // 点多大（跟着画面高度）、镜头拉近时暗星亮一点
      meteor(clock, camera, !calm && U.uStar.value.x > 0.8);
      U.uDrift.value.x = drK * Math.sin(clock / 95);   // 云很慢地来回飘（一直同一个方向飘的话，照片里云的亮面会跟太阳对不上）
      v.set(cx - camera.position.x, 0, cz - camera.position.z); const l = v.length(); v.divideScalar(l || 1);
      U.uCity.value.x = v.x; U.uCity.value.y = v.z; U.uCity.value.z = cityK * (0.55 + 0.45 * Math.min(1, l / 700));
    },
    // 雾的颜色：朝哪边看，就用那边地平线的颜色（黄昏向阳金、背阳粉紫），跟这个时间原来的雾色混着用
    fog(out, camera, base) {
      camera.getWorldDirection(f); const l = Math.hypot(f.x, f.z) || 1, sd = U.uSunD.value, sl = Math.hypot(sd.x, sd.z) || 1, s = S5(0.5 + 0.5 * (f.x * sd.x + f.z * sd.z) / (l * sl)), K = U.uSk.value;
      const m = (i) => { const a = K[i], b = K[i + 5]; return [a.x + (b.x - a.x) * s, a.y + (b.y - a.y) * s, a.z + (b.z - a.z) * s]; }, p = m(0), q = m(1);
      return out.copy(base).lerp(tmp.setRGB((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2), fogK);
    },
    probe: () => ({ stars: ST.st.src, starsOn: ST.pts.visible, clock, drift: U.uDrift.value.toArray(), cloud: U.uCloud.value, pair: [...pair], big: Object.keys(TX).filter((n) => TX[n].big), small: Object.keys(TX).filter((n) => TX[n].small), size: U.uKm.value.w, waiting: pend.size, city: U.uCity.value.toArray() }),
  };
}
