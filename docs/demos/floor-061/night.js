// 第 61 层的夜空（2026-12-24 第十一批）。sky.js 会来拿：
//   ① 真的星星：全塔共用的真实星表（docs/shared/sky/data/bsc5.bin，9096 颗；来源和授权见 docs/shared/sky/CREDITS.md：Yale Bright Star Catalogue 第 5 版，公有领域），
//      照 docs/shared/sky/sky-core.js 的 SKY_TRANSFORM「旋转＋镜像」，所以跟其他楼层是同一片天空（正北 35 度高、不会动的红星＝红玉星）；
//      再加两万颗程式产生的更暗的星，密密地集中在银河里。星星是「点」：永远一两个像素大、边缘柔和，不会糊、转头也不会抖
//   ② 银河：开网页时用显卡算成一张图（横＝银经、竖＝银纬 ±36 度），平常只查这张图
//   ③ 月亮的脸：月海、环形山、辐射纹，也是开网页时算一张小图
//   ④ 流星：20～40 秒一颗
// 全部用固定的数字算，每次打开都一样。
import * as THREE from 'three';

const D2R = Math.PI / 180, TAU = Math.PI * 2, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
// 照抄 docs/shared/sky/sky-core.js 的 mulberry32
export function mulberry32(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------- 天怎么转 ----------
//   SKY_TRANSFORM（真的地球星空 → 塔的星空）：数字＝sky-core.js 的 buildSkyTransform(SKY_TRANSFORM_SPEC) 算出来的（一栏一栏写）
const SKY_T = [0.8512771555801009, 0.3955110083723823, -0.34481625055051335, -0.4751279004989971, 0.3021543018195725, -0.8264116746872238, 0.22266720134511994, -0.867337200947929, -0.4451353696314681];
const LAT = 35, LST = 297;   // 塔在北纬 35 度；LST＝恒星时（天转到几点）：挑 297 度，银河的心在正北偏东、30 几度高，从全景看银河从山后面斜斜升起来，主街抬头也看得到
const mul = (m, a) => [m[0] * a[0] + m[3] * a[1] + m[6] * a[2], m[1] * a[0] + m[4] * a[1] + m[7] * a[2], m[2] * a[0] + m[5] * a[1] + m[8] * a[2]];
const eqV = (ra, dec) => { const r = ra * D2R, d = dec * D2R, c = Math.cos(d); return [c * Math.cos(r), c * Math.sin(r), Math.sin(d)]; };
// 照 sky-core.js 的 celestialMatrix：赤道座标 → 世界（x 东、y 上、z 南）
const CEL = (() => { const L = LST * D2R, p = LAT * D2R, cL = Math.cos(L), sL = Math.sin(L), cp = Math.cos(p), sp = Math.sin(p); return [-sL, cp * cL, sp * cL, cL, cp * sL, sp * sL, 0, sp, -cp]; })();
const toWorld = (v) => mul(CEL, mul(SKY_T, v));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const GC = eqV(266.405, -28.936), GP = eqV(192.859, 27.128), GY = cross(GP, GC);   // 银河的心、银河的北极（真实座标，sky-core.js 的 GALACTIC_*）
const WC = toWorld(GC), WY = toWorld(GY), WP = toWorld(GP);
export const galMatrix = () => new THREE.Matrix3().set(WC[0], WC[1], WC[2], WY[0], WY[1], WY[2], WP[0], WP[1], WP[2]);   // 世界方向 → 银河座标

// ---------- 星星的颜色：B−V → 温度 → 颜色（照 sky-core.js 的 bvToKelvin、kelvinToLinearRGB），再鲜一点才看得出来 ----------
const BV = Array.from({ length: 64 }, (_, i) => {
  const bv = -0.4 + (2.4 * i) / 63, k = 4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62)), t = k / 100; let r, g, b;
  if (t <= 66) { r = 255; g = 99.4708025861 * Math.log(t) - 161.1195681661; b = t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307; } else { r = 329.698727446 * Math.pow(t - 60, -0.1332047592); g = 288.1221695283 * Math.pow(t - 60, -0.0755148492); b = 255; }
  const o = [r, g, b].map((c) => Math.pow(clamp(c, 0, 255) / 255, 2.2)), m = Math.max(...o), l = (o[0] * 0.25 + o[1] * 0.55 + o[2] * 0.2) / m; return o.map((c) => clamp(l + (c / m - l) * 1.35, 0, 1.2) / 1.2);
});

// ---------- 银河（烤一张图）----------
const MWB = 36;   // 银纬 ±几度
export const MILKY_GLSL = /* glsl */`
uniform sampler2D tMW; uniform mat3 uGal;
vec3 milky(vec3 d) { vec3 g = uGal * d; float b = asin(clamp(g.z, -1.0, 1.0)), v = b / ${(MWB * 2 * D2R).toFixed(6)} + 0.5; if (v <= 0.0 || v >= 1.0) return vec3(0.0);
  vec3 c = textureLod(tMW, vec2(atan(g.y, g.x) / 6.2831853 + 0.5, v), 0.0).rgb; return c * c * 2.4; }
`;
const VSQ = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const MW_FS = /* glsl */`
precision highp float; precision highp sampler3D;
varying vec2 vUv; uniform sampler3D tN;
#define T3(p) texture(tN, p)
float G(float x, float w) { x /= w; return exp(-x * x); }
float ridge(float n, float w) { return 1.0 - smoothstep(0.0, w, abs(n - 0.5)); }
void main() {
  float l = (vUv.x - 0.5) * 6.2831853, b = (vUv.y - 0.5) * ${(MWB * 2 * D2R).toFixed(6)}, L = degrees(l), B = degrees(b);
  vec3 s = vec3(cos(b) * cos(l), cos(b) * sin(l), sin(b));
  vec3 w = vec3(T3(s * 0.31 + 0.1).b, T3(s * 0.31 + 0.6).a, T3(s * 0.31 + 0.35).b) - 0.5, q = s + w * 0.3;   // 先把座标揉一揉，才像流动的烟
  float n1 = T3(q * 0.5).b, n2 = T3(q * 1.15 + 0.2).a, n3 = T3(q * 2.7 + 0.7).b, n4 = T3(s * 6.1 + 0.4).a;
  float core = G(L, 26.0), A = 0.30 + 0.78 * G(L + 14.0, 50.0) + 0.18 * G(L - 78.0, 15.0) + 0.16 * G(L + 72.0, 17.0);
  float h = mix(4.6, 7.6, core), b2 = B + (n1 - 0.5) * 9.0, disc = 1.0 / cosh(b2 / h * 1.25); disc *= disc * 0.65 + 0.35;
  float cl = 0.42 + 1.25 * smoothstep(0.34, 0.68, n2 * 0.55 + n3 * 0.45);                      // 一团团的星云雾
  float bulge = exp(-pow(L / 15.0, 2.0) - pow(abs(B + 1.0) / 8.0, 1.7));
  float lum = A * disc * cl + bulge * (0.55 + 0.75 * n3) * 1.05;
  vec3 blue = vec3(0.60, 0.76, 1.12), warm = vec3(1.24, 0.95, 0.66), c = mix(blue, vec3(0.98, 0.96, 0.98), G(B, 5.0) * 0.45); c = mix(c, warm, clamp(0.95 * G(L, 21.0) * G(B, 9.0) + 0.16 * G(B, 4.0) * G(L, 60.0), 0.0, 1.0));
  c *= lum;
  // 尘埃：正中间一条黑色的大裂缝，从心那边一路分岔出去，两旁有羽毛一样的细丝
  float br = 0.7 + 1.3 * sin(l * 3.4 + 0.5) + w.z * 9.0, wd = 1.5 + 1.7 * G(L - 14.0, 40.0), rift = G(B - br, wd) * (0.35 + 0.65 * G(L - 8.0, 75.0));
  float r1 = ridge(T3(q * 0.62 + 0.45).b, 0.11), r2 = ridge(T3(q * 1.5 + 0.15).a, 0.13), r3 = ridge(T3(q * 3.3 + 0.8).b, 0.12), r4 = ridge(T3(s * 7.3 + w * 0.5 + 0.25).a, 0.13);
  float D = rift * (0.45 + 1.0 * r1 + 0.75 * r2 + 0.5 * r3 + 0.35 * r4) + G(B - br, 7.5) * (r1 * r1 * 0.7 + r1 * r2 * 0.6 + r2 * r3 * 0.6 + r3 * r4 * 0.5) * (0.35 + 0.65 * G(L, 70.0));
  D *= 0.6 + 0.9 * smoothstep(0.35, 0.65, n2);
  D += 1.1 * exp(-pow((L + 7.0 - (B - 9.0) * 0.55) / 2.6, 2.0) - pow((B - 9.5) / 7.0, 2.0)) * (0.3 + r2);     // 从红玉星旁边流进银河的那条暗河
  c *= exp(-D * vec3(1.65, 1.9, 2.2));
  c += vec3(0.42, 0.60, 1.0) * A * exp(-abs(B) / 11.0) * 0.15 * (0.6 + 0.8 * n1);                                // 外面一圈淡淡的蓝光，自然散开
  // 星云：几团淡粉红（氢气发光），红玉星旁边一团蓝的和一团琥珀色的
  vec4 H[10]; H[0] = vec4(6.0, -1.6, 1.25, 1.0); H[1] = vec4(15.5, -0.9, 0.9, 0.8); H[2] = vec4(-8.5, 0.9, 1.5, 0.95); H[3] = vec4(-21.0, -0.8, 1.3, 0.75); H[4] = vec4(28.0, 0.8, 1.3, 0.5); H[5] = vec4(80.0, 0.8, 3.2, 0.55); H[6] = vec4(-73.0, -0.8, 2.0, 1.0); H[7] = vec4(-32.0, 1.2, 1.7, 0.6); H[8] = vec4(110.0, 2.0, 3.0, 0.4); H[9] = vec4(-46.0, -0.6, 1.8, 0.55);
  float ne = 0.0; for (int i = 0; i < 10; i++) { vec2 e = vec2(L - H[i].x, B - H[i].y) + (vec2(n3, n4) - 0.5) * H[i].z * 3.4; ne += H[i].w * exp(-dot(e, e) / (H[i].z * H[i].z)); }
  c += ne * mix(vec3(0.95, 0.30, 0.44), vec3(1.0, 0.55, 0.66), n4) * (0.35 + 0.95 * smoothstep(0.35, 0.7, n4 * 0.6 + n3 * 0.4)) * 0.5;
  c += vec3(0.95, 0.34, 0.42) * 0.05 * smoothstep(0.5, 0.75, n2) * G(B, 4.5) * A;
  c += (vec3(0.35, 0.55, 1.0) * exp(-(pow(L + 7.5, 2.0) + pow(B - 18.0, 2.0)) / 9.0) * 0.30 + vec3(1.0, 0.58, 0.30) * exp(-(pow(L + 8.5, 2.0) + pow(B - 14.6, 2.0)) / 6.0) * 0.26) * (0.25 + 1.2 * smoothstep(0.35, 0.65, n3));
  c *= 0.72 + 0.56 * smoothstep(0.28, 0.72, n4 * 0.4 + T3(s * 13.0 + 0.9).b * 0.6);                                              // 细颗粒：看起来像数不清的小星挤在一起
  c *= 1.0 - smoothstep(${(MWB * 0.62).toFixed(1)}, ${(MWB - 1).toFixed(1)}, abs(B));
  gl_FragColor = vec4(sqrt(clamp(c / 2.4, 0.0, 1.0)), 1.0);
}`;
// ---------- 月亮的脸 ----------
const MOON_FS = /* glsl */`
precision highp float; precision highp sampler3D;
varying vec2 vUv; uniform sampler3D tN;
float h1(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  vec2 q = (vUv * 2.0 - 1.0) * 1.02; float r2 = dot(q, q), z = sqrt(max(0.0, 1.0 - r2)); vec3 n = vec3(q, z);
  float a = texture(tN, n * 0.42 + 0.2).b - 0.5, b = texture(tN, n * 0.42 + 0.7).a - 0.5, f = texture(tN, n * 1.3 + 0.1).b, f2 = texture(tN, n * 3.1 + 0.6).a, sp = texture(tN, n * 1.7).g;
  vec2 p = q + vec2(a, b) * 0.34;
  vec4 M[13]; M[0] = vec4(-0.26, 0.50, 0.30, 0.27); M[1] = vec4(0.27, 0.45, 0.19, 0.18); M[2] = vec4(0.46, 0.14, 0.26, 0.20); M[3] = vec4(0.79, 0.29, 0.085, 0.12); M[4] = vec4(0.72, -0.09, 0.15, 0.20); M[5] = vec4(0.52, -0.27, 0.11, 0.11); M[6] = vec4(-0.70, 0.18, 0.26, 0.44);
  M[7] = vec4(-0.60, -0.40, 0.14, 0.13); M[8] = vec4(-0.24, -0.34, 0.24, 0.18); M[9] = vec4(-0.42, -0.14, 0.22, 0.13); M[10] = vec4(0.02, 0.83, 0.48, 0.05); M[11] = vec4(0.06, 0.20, 0.12, 0.09); M[12] = vec4(-0.45, 0.20, 0.25, 0.2);
  float sea = 0.0; for (int i = 0; i < 13; i++) { vec2 e = (p - M[i].xy) / M[i].zw; sea = max(sea, 1.0 - smoothstep(0.72, 1.18, length(e))); }
  float v = mix(0.95, 0.40, sea * (0.82 + 0.5 * (f - 0.5))) * (0.90 + 0.26 * (f - 0.5) + 0.22 * (f2 - 0.5));
  // 环形山的辐射纹：第谷（下面最亮那个）、哥白尼、开普勒、阿里斯塔克
  vec4 C[5]; C[0] = vec4(-0.14, -0.70, 0.045, 1.0); C[1] = vec4(-0.33, 0.17, 0.045, 0.55); C[2] = vec4(-0.60, 0.14, 0.026, 0.45); C[3] = vec4(-0.67, 0.40, 0.022, 0.7); C[4] = vec4(0.56, 0.62, 0.02, 0.35);
  for (int i = 0; i < 5; i++) { vec2 e = q - C[i].xy; float d = length(e), an = atan(e.y, e.x), ry = pow(0.5 + 0.5 * sin(an * 9.0 + 5.0 * h1(vec2(float(i), 2.0)) + 3.0 * sin(an * 4.0)), 3.0) * (0.5 + f);
    v += C[i].w * (0.30 * exp(-d * d / (C[i].z * C[i].z * 1.6)) + 0.26 * ry * exp(-d / (C[i].z * 6.5)) * smoothstep(0.0, C[i].z, d)) - 0.10 * C[i].w * exp(-pow((d - C[i].z * 0.35) / (C[i].z * 0.3), 2.0)) * 0.0; }
  // 小坑：一格一个，左上亮右下暗
  for (int o = 0; o < 3; o++) { float s = 7.0 * pow(2.1, float(o)); vec2 u = q * s, id = floor(u); vec2 c = id + 0.25 + 0.5 * vec2(h1(id + 3.0 * float(o)), h1(id + 17.0)); float R = 0.10 + 0.22 * pow(h1(id + 41.0), 2.0); vec2 e = u - c; float d = length(e) / R; v += (dot(e / R, vec2(0.7, -0.7)) * 0.11 * smoothstep(1.15, 0.8, d) + 0.05 * smoothstep(0.25, 0.0, abs(d - 1.05))) * step(0.35, h1(id + 9.0)) * (1.0 - 0.6 * sea); }
  v += (sp - 0.45) * 0.10 * (1.0 - sea);
  float lm = pow(z, 0.32); v *= mix(0.62, 1.0, lm);                                    // 边缘暗一点点，看得出是一颗球
  v *= mix(0.30, 1.0, smoothstep(-0.02, 0.36, dot(n, normalize(vec3(-0.62, 0.20, 0.76)))));   // 右下边开始缺一点（还差两天满月）
  gl_FragColor = vec4(v * mix(vec3(1.0, 0.985, 0.95), vec3(0.94, 0.97, 1.0), sea), 1.0);
}`;
export const earlyNight = () => [MW_FS, MOON_FS].map((f) => [VSQ, f, { toneMapped: false }]);   // 提早编译用
export function bakeNight({ draw, tN, half }) {
  const mk = (w, h, o) => new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, magFilter: THREE.LinearFilter, ...o }), pm = (fs) => new THREE.ShaderMaterial({ vertexShader: VSQ, fragmentShader: fs, uniforms: { tN: { value: tN } }, depthTest: false, depthWrite: false, toneMapped: false });
  const a = mk(half ? 1024 : 2048, half ? 256 : 512, { minFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping }), b = mk(half ? 256 : 512, half ? 256 : 512, { minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 4 });
  const m1 = pm(MW_FS), m2 = pm(MOON_FS); draw(m1, a); draw(m2, b); m1.dispose(); m2.dispose(); return { mw: a.texture, moon: b.texture };
}

// ---------- 星星 ----------
export const STAR_Z = '0.999994', CEIL_Z = '0.999998';   // 深度：天花板最远、星星贴在它前面一点点；山和城都在更前面，会挡住它们
export function buildStars(U, half) {
  const NF = half ? 9000 : 24000, NC = 9096, N = NF + NC, R = mulberry32(0x61a11), g = new THREE.BufferGeometry();
  const pos = new Float32Array(N * 3), col = new Uint8Array(N * 4), mg = new Float32Array(N * 2), gauss = () => Math.sqrt(-2 * Math.log(R() + 1e-9)) * Math.cos(TAU * R());
  const put = (i, d, m, bv, kind) => { const c = BV[Math.round(clamp((bv + 0.4) / 2.4, 0, 1) * 63)]; pos[i * 3] = d[0]; pos[i * 3 + 1] = d[1]; pos[i * 3 + 2] = d[2]; col[i * 4] = c[0] * 255; col[i * 4 + 1] = c[1] * 255; col[i * 4 + 2] = c[2] * 255; col[i * 4 + 3] = R() * 255; mg[i * 2] = m; mg[i * 2 + 1] = kind; };
  // 程式产生的暗星：七成挤在银河里（真正多亮再照银河那张图乘，暗缝里就少），三成撒满天。kind 1＝银河里的、2＝撒满天的
  const a0 = Math.pow(10, 0.42 * 6.3), a1 = Math.pow(10, 0.42 * 8.9);
  for (let i = 0; i < NF; i++) {
    const inMW = i % 10 < 7, m = Math.log10(a0 + R() * (a1 - a0)) / 0.42; let l, b;
    if (inMW) { l = R() < 0.6 ? gauss() * 42 * D2R : R() * TAU; b = gauss() * 8.5 * D2R; } else { l = R() * TAU; b = Math.asin(2 * R() - 1); }
    const cb = Math.cos(b), x = cb * Math.cos(l), y = cb * Math.sin(l), z = Math.sin(b), d = [0, 1, 2].map((k) => WC[k] * x + WY[k] * y + WP[k] * z);
    if (d[1] < 0) { d[1] = -d[1]; put(i, d, m, 0.55 + 0.4 * gauss(), 2); } else put(i, d, m, 0.6 + 0.4 * gauss(), inMW ? 1 : 2);
  }
  // 真星表：网页开着的时候慢慢载（91 KB）；读不到就用同样多的假星补上，不报错
  const attr = () => { for (const k of ['position', 'aC', 'aM']) g.attributes[k].needsUpdate = true; };
  const fake = () => { for (let i = 0; i < NC; i++) { const z = 2 * R() - 1, a = R() * TAU, c = Math.sqrt(1 - z * z); put(NF + i, [c * Math.cos(a), z, c * Math.sin(a)], 2 * Math.log10(0.316 + R() * 1778), 0.62 + 0.38 * gauss(), 0); } attr(); };
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aC', new THREE.BufferAttribute(col, 4, true)); g.setAttribute('aM', new THREE.BufferAttribute(mg, 2));
  for (let i = NF; i < N; i++) { pos[i * 3 + 1] = -1; mg[i * 2] = 20; }
  const st = { src: '…' };
  fetch(new URL('../../shared/sky/data/bsc5.bin', import.meta.url)).then((r) => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then((buf) => {
    const v = new DataView(buf); if (v.getUint32(0, false) !== 0x42534331) throw 0;   // 'BSC1'
    const n = Math.min(NC, v.getUint32(4, true));
    for (let i = 0, o = 8; i < n; i++, o += 10) { const bv = v.getInt16(o + 8, true); put(NF + i, toWorld(eqV((v.getUint16(o + 2, true) * 360) / 65536, (v.getInt16(o + 4, true) * 90) / 32767)), v.getInt16(o + 6, true) / 100, bv === -32768 ? 0.6 : bv / 1000, 0); }
    attr(); st.src = 'BSC5 ' + n;
  }).catch(() => { fake(); st.src = 'fake'; });
  const mat = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: /* glsl */`
attribute vec4 aC; attribute vec2 aM; uniform sampler2D tKa, tKb; uniform vec4 uDrift, uKm, uStar, uStP, uDisc; uniform vec3 uSunD; uniform float uCloud, uT; varying vec3 vC; varying vec4 vS;
${MILKY_GLSL}
float s2v(float e) { float t = clamp((e + 2.0) / 92.0, 0.0, 1.0); return (-0.45 + sqrt(0.2025 + 2.2 * t)) / 1.1; }   // 跟 sky.js 的 el2v 同一条
void main() {
  vec3 d = position; float e = degrees(asin(clamp(d.y, -1.0, 1.0))), m = aM.x;
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 1.0; vC = vec3(0.0); vS = vec4(1.0);
  if (e < 0.2) return;
  float L = 0.075 * pow(10.0, -0.3 * (m - 6.5)) * uStar.x * uStP.y * smoothstep(uStar.z, uStar.w, e);              // 星等每差一等，亮度差一倍
  L *= 1.0 - 0.55 * exp(-e / 9.0);                                                                      // 贴地平线：空气厚，暗一点
  if (aM.y > 0.5) { float w = dot(milky(d), vec3(0.3, 0.5, 0.2)); L *= aM.y < 1.5 ? 0.3 + 4.2 * w : 0.8; }
  float ms = degrees(acos(clamp(dot(d, uSunD), -1.0, 1.0))); L *= (1.0 - 0.8 * exp(-ms / 8.0) * smoothstep(1.0, 4.0, m)) * smoothstep(uDisc.x * 1.1, uDisc.x * 1.6, ms);   // 月亮旁边的暗星被月光盖掉
  vec2 uv = vec2(atan(d.z, d.x) / 6.2831853 + 0.5, s2v(e)); float a = textureLod(tKa, uv + vec2(uDrift.x, 0.0), 1.0).a; if (uKm.x > 0.001) a = mix(a, textureLod(tKb, uv + vec2(uDrift.x, 0.0), 1.0).a, uKm.x);
  L *= pow(max(0.0, 1.0 - 1.12 * a * uCloud), 2.4);   // 云前面没有星星
  if (L < 0.0025) return;
  float ph = aC.a * 40.0, tk = uStP.z * 0.42 * exp(-e / 13.0) * (0.6 + 0.4 * smoothstep(5.0, 1.0, m)), tw = sin(uT * (4.1 + aC.a * 5.0) + ph) * 0.6 + sin(uT * (9.7 - aC.a * 4.0) + ph * 1.7) * 0.4;   // 越靠地平线闪得越明显，天顶几乎不闪
  L *= 1.0 + tk * tw; vec3 col = aC.rgb * 1.2; col *= 1.0 + tk * 0.5 * vec3(sin(uT * 5.3 + ph), 0.0, sin(uT * 6.1 + ph * 2.0)) * smoothstep(4.0, 1.0, m);
  col = mix(vec3(dot(col, vec3(0.3, 0.55, 0.15))), col, 0.35 + 0.65 * smoothstep(6.5, 2.5, m));            // 暗的星眼睛看不出颜色
  float s = uStP.x, sg = s * (0.56 + 0.10 * clamp(4.0 - m, 0.0, 5.0)), br = smoothstep(2.3, 0.3, m); vC = col * L * mix(vec3(1.0), vec3(1.0, 0.8, 0.6), 0.6 * exp(-e / 5.0));
  vS = vec4(sg, br, s, max(3.0, sg * 6.4 + br * s * 30.0));
  gl_PointSize = vS.w; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * d, 1.0); gl_Position = vec4(p.xy, p.w * ${STAR_Z}, p.w);
}`,
    fragmentShader: /* glsl */`
varying vec3 vC; varying vec4 vS;
void main() {
  vec2 q = (gl_PointCoord - 0.5) * vS.w; float r2 = dot(q, q), r = sqrt(r2), k = exp(-r2 / (2.0 * vS.x * vS.x)), s = vS.z;
  if (vS.y > 0.01) { vec2 a = abs(q); k += vS.y * (0.030 * exp(-r / (2.6 * s)) + 0.10 * (exp(-a.y * 1.7 / s - a.x / (3.6 * s)) + exp(-a.x * 1.7 / s - a.y / (3.6 * s)))) * smoothstep(0.5, 0.3, r / vS.w); }   // 最亮的几十颗：很小的十字光芒
  gl_FragColor = vec4(vC * k, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` });
  const pts = new THREE.Points(g, mat); pts.name = 'stars'; pts.frustumCulled = false; pts.renderOrder = 61; pts.layers.set(1);   // 第 1 层：湖的倒影那一趟不画（波纹会把一颗颗星糊成下雪）
  return { pts, st };
}

// ---------- 流星：每 20～40 秒一颗，0.5～0.9 秒划完 ----------
export function buildMeteor(U) {
  const A = new THREE.Vector3(), B = new THREE.Vector3(), f = new THREE.Vector3(); let slot = -1, cur = null;
  const at = (out, az, el) => out.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
  return (t, camera, on) => {
    const k = Math.floor(t / 30), h = mulberry32(k * 7919 + 61), t0 = k * 30 + h() * 10, dur = 0.5 + 0.4 * h(), e = (t - t0) / dur;
    if (!on || e < 0 || e > 1.35) { if (cur) { cur = null; U.uMeA.value.w = 0; } return; }
    if (slot !== k || !cur) { slot = k; camera.getWorldDirection(f);   // 从大概看得到的那边挑一条路
      const az = Math.atan2(f.x, -f.z) + (h() - 0.5) * 1.3, el = Math.max(0.34, Math.asin(f.y) + (h() - 0.35) * 0.6), len = (0.16 + 0.2 * h()), dir = (h() < 0.5 ? -1 : 1); cur = { az, el: Math.min(1.2, el + 0.12), da: dir * len, de: -len * (0.35 + 0.5 * h()), k: 0.5 + 0.8 * h() }; }
    const p = Math.min(1, e), q = clamp(e - 0.42, 0, 1); at(A, cur.az + cur.da * p, cur.el + cur.de * p); at(B, cur.az + cur.da * q, cur.el + cur.de * q);
    U.uMeA.value.set(A.x, A.y, A.z, cur.k * Math.min(1, e * 6) * (1 - clamp((e - 0.8) / 0.55, 0, 1))); U.uMeB.value.copy(B);
  };
}
export const METEOR_GLSL = /* glsl */`
uniform vec4 uMeA; uniform vec3 uMeB;
vec3 meteor(vec3 d, float px) {   // 细细一条：头亮尾淡，尾巴带一点绿
  vec3 a = uMeA.xyz, n = cross(uMeB, a); float ln = length(n); if (ln < 1e-4) return vec3(0.0); n /= ln; float off = abs(dot(d, n)) / px; if (off > 9.0) return vec3(0.0);
  vec3 td = cross(n, uMeB); float t = atan(dot(d, td), dot(d, uMeB)) / asin(min(ln, 1.0)); if (t < 0.0 || t > 1.1) return vec3(0.0);
  float w = mix(0.45, 0.95, t), hd = length(vec2(off, (1.0 - t) * ln / px)), v = exp(-off * off / (w * w)) * pow(t, 2.6) * step(t, 1.0) * 1.5 + 2.6 * exp(-hd * hd / 1.6) + 0.10 * exp(-hd / 2.6);
  return mix(vec3(0.42, 0.95, 0.80), vec3(1.0, 0.97, 0.90), smoothstep(0.35, 0.95, t)) * v * uMeA.w;
}`;
