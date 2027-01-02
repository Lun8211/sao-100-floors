// riftmap.js — 裂口的「浮雕图」（2026-12-26）
//   一张图记着墙被劈开以后每一点凹进去几米：不管砖缝，照石头自己会断的样子断
//   ① 先有一条中间深、两边浅的沟，宽窄、深浅、哪边陡哪边斜，一路都在变；有几处往外伸出尖尖的缺口
//   ② 再敲成大块（约 2.4 米）→ 中块（0.8 米）→ 碎块（0.3 米）：每一块自己歪一点、深一点；块跟块之间有的是断崖、有的是斜坡
//   ③ 沟外面裂开一条条缝，离得越远越细，走到一半会断掉
//   ④ 最后算好每一点朝哪边斜，和「离星空有多近」（一层层缩小就是一圈柔柔的光）
//   沿着刀 48 米一循环，横着 24 米；每道刀疤从不同的地方开始、左右上下翻着用，就不会长得一样
//   用法：const M = buildRiftMap({ renderer, lo })；await M.warm()（背后先编好）；M.ready()（还没画就马上画）；M.tex
import * as THREE from 'three';

export const PX = 48, PY = 24;
const HEAD = /* glsl */`precision highp float; precision highp int; precision highp sampler2D; in vec2 vU; out vec4 o; uniform sampler2D tA;
#define PX ${PX.toFixed(1)}
#define PY ${PY.toFixed(1)}
uvec4 pcg(uvec4 v) { v = v * 1664525u + 1013904223u; v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z; v ^= v >> 16u; v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z; return v; }
vec4 R4(ivec2 c, int n, int sd) { c.x = (c.x + n * 4) % n;   /* 先加成正的再取余数：负的在有些手机上不保证 */ return vec4(pcg(uvec4(uint(c.x), uint(c.y + 4096), uint(sd), 77u))) * (1.0 / 4294967296.0); }
// 折线（−0.5～0.5）：整张图里有 n 个转折
float pl(float x, int n, int sd) { float q = x / PX * float(n), i = floor(q); return mix(R4(ivec2(int(i), 0), n, sd).x, R4(ivec2(int(i) + 1, 0), n, sd).x, q - i) - 0.5; }
// 一片片的噪音（−0.5～0.5，两个方向各一份）：n＝横着几格
vec2 vn(vec2 p, int n, int sd) { vec2 g = p * (float(n) / PX), i = floor(g), f = g - i; f = f * f * (3.0 - 2.0 * f); ivec2 c = ivec2(i); return mix(mix(R4(c, n, sd).xy, R4(c + ivec2(1, 0), n, sd).xy, f.x), mix(R4(c + ivec2(0, 1), n, sd).xy, R4(c + ivec2(1, 1), n, sd).xy, f.x), f.y) - 0.5; }
// 有棱角的噪音：格子里是直的，过了格子才转弯
vec2 vl(vec2 p, int n, int sd) { vec2 g = p * (float(n) / PX), i = floor(g), f = g - i; ivec2 c = ivec2(i); vec2 a = R4(c, n, sd).xy, b = R4(c + ivec2(1, 0), n, sd).xy, d = R4(c + ivec2(0, 1), n, sd).xy, e = R4(c + ivec2(1, 1), n, sd).xy; return (f.x > f.y ? a + (b - a) * f.x + (e - b) * f.y : a + (d - a) * f.y + (e - d) * f.x) - 0.5; }
vec2 pos() { return vec2(vU.x * PX, (vU.y - 0.5) * PY); }
float up(vec2 p) { return textureLod(tA, vec2(p.x / PX, p.y / PY + 0.5), 0.0).r; }
`;
// 沟：正的＝凹进去几米、负的＝离沟边还有多远
const BASE = /* glsl */`
float base(vec2 p) {
  float v = p.y - 1.3 * pl(p.x, 8, 1) - 0.6 * pl(p.x, 27, 2); int sd = v > 0.0 ? 10 : 20; v = abs(v);
  float w = 4.4 + 3.6 * pl(p.x, 7, sd) + 2.2 * pl(p.x, 17, sd + 1) + 0.9 * pl(p.x, 50, sd + 2), q = p.x / PX * 15.0, i = floor(q); vec4 r = R4(ivec2(int(i), 3), 15, sd + 3);
  float k = max(0.0, 1.0 - abs(q - i - 0.3 - 0.4 * r.x) * (4.0 + 5.0 * r.y)); w = max(w, 1.1) + (r.z > 0.40 ? 1.2 + 3.2 * r.w : 0.0) * k * k;
  float A = max(1.2, 7.0 + 6.5 * pl(p.x, 9, 31) + 3.0 * pl(p.x, 24, 32));
  return A * (1.0 - v / w) + 1.6 * vn(p, 11, 41).x + 0.9 * vn(p, 27, 42).x;
}`;
// 敲成一块块：N＝横着几块、AMP＝每块深浅差几米、TILT＝歪多少、CR＝块跟块之间的斜坡最宽几米、AN＝扁几倍（顺着刀长长的一片）
const CHUNK = (N, SD, AMP, TILT, CR, AN = 1) => /* glsl */`
float chunk(vec2 p) {
  float a = PX / ${N.toFixed(1)}; vec2 A = vec2(a, a / ${AN.toFixed(2)}), g = p / A, ip = floor(g), f = g - ip, c1 = vec2(0.0), c2 = c1; float d1 = 99.0, d2 = 99.0; vec4 r1 = vec4(0.0), r2 = r1;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 e = vec2(float(i), float(j)); vec4 r = R4(ivec2(ip + e), ${N}, ${SD}); vec2 v = e + 0.5 + (r.xy - 0.5) * 0.96 - f; float d = length(v) * (0.72 + 0.56 * r.w); if (d < d1) { d2 = d1; c2 = c1; r2 = r1; d1 = d; c1 = v; r1 = r; } else if (d < d2) { d2 = d; c2 = v; r2 = r; } }
  vec4 t1 = fract(r1.zxyw * vec4(91.7, 57.3, 33.1, 71.9)), t2 = fract(r2.zxyw * vec4(91.7, 57.3, 33.1, 71.9)); float here = up(p);
  float h1 = mix(up(p + c1 * A), here, 0.15 + 0.60 * t1.z) + ${AMP.toFixed(3)} * (r1.z - 0.5) - dot(t1.xy - 0.5, c1 * A) * ${(TILT * 2).toFixed(3)}, h2 = mix(up(p + c2 * A), here, 0.15 + 0.60 * t2.z) + ${AMP.toFixed(3)} * (r2.z - 0.5) - dot(t2.xy - 0.5, c2 * A) * ${(TILT * 2).toFixed(3)}, z = fract((r1.z + r2.z) * 17.31), cr = 0.03 + ${CR.toFixed(3)} * z * z * z;
  return mix(h1, h2, 0.5 * smoothstep(cr, 0.0, (d2 - d1) * a * 0.8));
}`;
const PASS = [
  `${BASE} void main() { o = vec4(base(pos())); }`,
  `${CHUNK(19, 101, 1.9, 0.90, 1.3)} void main() { vec2 p = pos(); o = vec4(chunk(p + vl(p, 40, 51) * 1.00 + vl(p, 120, 52) * 0.24)); }`,
  `${CHUNK(42, 201, 0.55, 0.95, 0.40, 1.8)} void main() { vec2 p = pos(); o = vec4(chunk(p + vl(p, 110, 61) * 0.26 + vl(p, 340, 62) * 0.05)); }`,
  // 碎块＋裂缝
  `${CHUNK(112, 301, 0.055, 0.50, 0.12, 1.7)} ${BASE}
// 裂缝：大块的边边（歪歪扭扭的），离沟越远越细、越容易断掉
float seam(vec2 p, int n, int sd, float x, float k) {
  float a = PX / float(n); vec2 g = p / a, ip = floor(g), f = g - ip, c1 = vec2(0.0), i1 = c1; float d1 = 99.0; vec4 r1 = vec4(0.0);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 e = vec2(float(i), float(j)); vec4 r = R4(ivec2(ip + e), n, sd); vec2 v = e + 0.5 + (r.xy - 0.5) * 0.92 - f; float d = dot(v, v); if (d < d1) { d1 = d; c1 = v; i1 = e; r1 = r; } }
  float b = 99.0, z = 0.0; for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) { vec2 e = i1 + vec2(float(i), float(j)); if (i == 0 && j == 0) continue; vec4 r = R4(ivec2(ip + e), n, sd); vec2 v = e + 0.5 + (r.xy - 0.5) * 0.92 - f, m = v - c1; float d = dot(0.5 * (c1 + v), normalize(m)); if (d < b) { b = d; z = fract((r.z + r1.z) * 7.13); } }
  float on = smoothstep(0.0, 0.12, z - (0.22 + 0.075 * x)), w = k * exp(-x * 0.16) * (0.5 + z) * on; return w > 0.004 ? 1.0 - b * a / w : -9.0;
}
void main() {
  vec2 p = pos(); float h = chunk(p + vl(p, 330, 71) * 0.07), x = max(0.0, -base(p) * 0.65); h += 0.030 * vn(p, 420, 72).x + 0.018 * vn(p, 1000, 73).x;
  vec2 q = p + vl(p, 30, 81) * 1.25 + vl(p, 96, 82) * 0.40 + vl(p, 300, 83) * 0.09; float c = max(seam(q, 10, 91, x, 0.115), seam(q + 3.7, 24, 92, x * 1.5 + 1.2, 0.060));
  o = vec4(max(h, c > 0.0 ? 0.05 + 0.50 * c * exp(-x * 0.08) : -9.0));
}`,
  // 朝哪边斜＋离星空多近
  `void main() { vec2 e = vec2(1.0 / vec2(textureSize(tA, 0))); float h = textureLod(tA, vU, 0.0).r, a = textureLod(tA, vU + vec2(e.x, 0.0), 0.0).r, b = textureLod(tA, vU - vec2(e.x, 0.0), 0.0).r, c = textureLod(tA, vU + vec2(0.0, e.y), 0.0).r, d = textureLod(tA, vU - vec2(0.0, e.y), 0.0).r;
  o = vec4(h, clamp(vec2(max(a, 0.0) - max(b, 0.0), max(c, 0.0) - max(d, 0.0)) / (2.0 * e * vec2(PX, PY)), -7.0, 7.0), smoothstep(1.0, 2.8, h)); }`,
];

export function buildRiftMap({ renderer, lo = false }) {
  let rt = null; const uA = { value: null };
  function make() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const M = PASS.map((s, i) => { const m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { tA: uA }, depthTest: false, depthWrite: false, vertexShader: 'in vec3 position; out vec2 vU; void main() { vU = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: HEAD + s }); m.name = '畫裂口浮雕圖' + (i + 1); return m; });
    const sc = M.map((m) => { const s = new THREE.Scene(), q = new THREE.Mesh(g, m); q.frustumCulled = false; s.add(q); return s; }); return { g, M, sc, cam: new THREE.Camera() };
  }
  const drop = ({ g, M }) => { g.dispose(); for (const m of M) m.dispose(); };
  function bake(K = make()) {
    const w = lo ? 1024 : 2048, h = w / 2, T = (mip) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: mip, minFilter: mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping });
    const a = T(false), b = T(false), r0 = renderer.getRenderTarget(), ac = renderer.autoClear; rt = T(true); rt.texture.name = '裂口浮雕圖'; renderer.autoClear = false;
    K.sc.forEach((s, i) => { uA.value = i ? (i % 2 ? a : b).texture : null; renderer.setRenderTarget(i === K.sc.length - 1 ? rt : i % 2 ? b : a); renderer.render(s, K.cam); });
    renderer.setRenderTarget(r0); renderer.autoClear = ac; uA.value = null; a.dispose(); b.dispose(); drop(K);
  }
  return { get tex() { return rt ? rt.texture : null; }, ready() { if (!rt) bake(); },
    async warm() { if (rt) return; const K = make(); try { await Promise.all(K.sc.map((s) => renderer.compileAsync(s, K.cam))); } catch { /* 编不了就等要用时再编 */ } if (rt) drop(K); else bake(K); },
    free() { if (rt) rt.dispose(); rt = null; } };
}
