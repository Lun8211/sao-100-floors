// scar.js — 战斗痕迹（2026-12-26；虚幻引擎叫 Decal / Runtime Virtual Texture）
//   王砸到哪里，那里就裂开：裂缝从中间往外窜，里面透出星光（白热 → 粉紫 → 深蓝，慢慢熄）
//   · 湖底：隔着一层水看，水一晃裂缝的光也跟着晃；熄了就看不到
//   · 石台、走道：光熄了，黑黑的裂缝一直留到这一场打完
//   · 桥墩：被打出来的洞（rubble.js）周围裂开几条
//   · 爪子的刀气贴着地扫过去：四道平行的爪痕
//   怎么做：一开始用显卡画好一张「裂缝图」（记的是「离最近的裂缝多远、那里几时裂到、裂缝多宽」，放多大都不会糊），之后每一处痕迹只记六个数字：在哪、转几度、多大、裂到哪了、还多烫
//   用法：const SC = buildScars({ renderer, lo })；SC.U＝给着色器；SC.add(x, z, 半径, { kind, yaw, wait, hot })；SC.hole(x, y, z, r)；每格 SC.update(t)；SC.clear()
import * as THREE from 'three';

const { sin, cos, abs, hypot, min, max, PI, atan2, random } = Math, TAU = PI * 2, clamp = (v, a = 0, b = 1) => min(b, max(a, v));
export const NS = 10, NH = 10;   // 地上最多几处、桥墩上最多几处
const RAD = 0.10;   // 裂缝图里「多远」记到几成（−1～1 的格子）
export const SCAR_GLSL = /* glsl */`
uniform vec4 uSA[${NS}], uSB[${NS}]; uniform int uSN; uniform sampler2D tCR;   // uSA＝中心 x、z、cos÷半径、sin÷半径；uSB＝裂到几成、还多烫、第几种图、半径几米；uSN＝有几处
// 第 n 种图里，格子座标 u（−1～1）那一点：x＝离裂缝边边几成（负的＝在裂缝里）、y＝裂到几成的时候轮到这里、z＝随机数
vec3 scarAt(vec2 u, float n, vec2 gx, vec2 gy) { vec2 o = vec2(mod(n, 2.0), floor(n * 0.5)), k = clamp(u, -0.985, 0.985); vec4 t = textureLod(tCR, (o + 0.5 + k * 0.5) * 0.5, 0.25 * log2(max(dot(gx, gx) * dot(gy, gy), 1e-20)) + log2(float(textureSize(tCR, 0).x) * 0.25)); return vec3((t.r - 0.5) * ${(RAD * 2).toFixed(3)} + length(u - k), t.g, t.b); }
uniform float uSCm;
vec3 scarHue(float h) { float a = smoothstep(0.02, 0.30, h), b = smoothstep(0.35, 1.0, h); return mix(mix(mix(vec3(0.02, 0.20, 0.34), vec3(0.08, 0.72, 0.50), a), vec3(1.0, 0.90, 0.58), b), mix(mix(vec3(0.05, 0.10, 0.55), vec3(0.55, 0.12, 1.0), a), vec3(1.0, 0.66, 0.74), b), uSCm); }
// 旁边那一圈柔柔的光（小图就够）
vec3 scarHalo(vec2 p) { vec3 c = vec3(0.0); vec2 gx = dFdx(p), gy = dFdy(p); for (int i = 0; i < ${NS}; i++) { if (i >= uSN) break; vec4 a = uSA[i], b = uSB[i]; if (b.y < 0.05) continue; vec2 q = p - a.xy; if (dot(q, q) > b.w * b.w * 1.1) continue; vec2 u = vec2(q.x * a.z + q.y * a.w, q.y * a.z - q.x * a.w); vec3 s = scarAt(u, b.z, dFdx(p) / b.w, dFdy(p) / b.w); float d = max(s.x, 0.0) * b.w, on = smoothstep(s.y - 0.02, s.y + 0.06, b.x); c += scarHue(b.y * 0.55) * (on * b.y * (exp(-d * 1.9) * 0.17 * smoothstep(${(RAD * 0.97).toFixed(4)}, ${(RAD * 0.45).toFixed(4)}, s.x) + max(exp(-dot(u, u) * 5.0) - 0.02, 0.0) * 0.050 * b.y)); } return max(c - 0.0015, 0.0); }
// 裂缝本身：很细很亮。gx、gy＝往右、往上一个画素走几米；fl＝里面的光一明一暗
vec3 scarCore(vec2 p, vec2 gx, vec2 gy, float tm) { vec3 c = vec3(0.0); float f = 0.6 * max(length(gx), length(gy)), fl = -1.0, ch = 0.5; for (int i = 0; i < ${NS}; i++) { if (i >= uSN) break; vec4 a = uSA[i], b = uSB[i]; if (b.y < 0.02) continue; vec2 q = p - a.xy; if (dot(q, q) > b.w * b.w * 1.1) continue; vec2 u = vec2(q.x * a.z + q.y * a.w, q.y * a.z - q.x * a.w); vec3 s = scarAt(u, b.z, gx / b.w, gy / b.w); if (s.x * b.w > 0.12 + f || b.x < s.y - 0.02) continue; if (fl < 0.0) { fl = lairN(p * 0.21 + tm * 0.021, 1.0).a; ch = lairN(p * 0.83, 0.0).a; } float d = s.x * b.w + (ch - 0.5) * 0.20, on = smoothstep(s.y - 0.01, s.y + 0.03, b.x), k = smoothstep(f + 0.02, -f - 0.05, d) * min(1.0, 0.16 / max(f, 1e-3)) * (0.35 + 1.3 * ch), te = (b.x - s.y) * 9.0, tip = exp(-te * te) * step(b.x, 0.999); c += scarHue(min(1.0, b.y * (0.75 + 0.6 * fl))) * (on * k * (b.y * b.y * 1.7 + b.y * 1.0 * (0.3 + fl) + tip * 1.6)); } return c; }
// 石头地面：x＝裂缝有多黑、yzw＝里面的光；tl＝表面往哪边斜（裂缝两边一边亮一边暗、碎掉的石板一片片歪掉）；ch＝崩口（噪音）
vec4 scarStone(vec2 p, float f, float fl, float ch, out vec2 tl) { vec4 o = vec4(0.0); tl = vec2(0.0); vec2 gx = dFdx(p), gy = dFdy(p); for (int i = 0; i < ${NS}; i++) { if (i >= uSN) break; vec4 a = uSA[i], b = uSB[i]; vec2 q = p - a.xy; if (dot(q, q) > b.w * b.w * 1.1) continue; vec2 u = vec2(q.x * a.z + q.y * a.w, q.y * a.z - q.x * a.w), g1 = gx / b.w, g2 = gy / b.w; vec3 s = scarAt(u, b.z, g1, g2); if (s.x > ${(RAD * 0.96).toFixed(3)}) continue;
  float d = s.x * b.w + (ch - 0.5) * 0.13, on = smoothstep(s.y - 0.01, s.y + 0.03, b.x), k = smoothstep(f + 0.006, -f - 0.012, d) * on * min(1.0, 0.09 / max(f, 1e-3)), lip = on * (1.0 - k) * smoothstep(0.34, 0.02, d), pl = on * smoothstep(0.95, 0.25, length(u)) * smoothstep(1.4, 0.2, d);
  o.x = max(o.x, max(k * 0.96, max(lip * 0.22, pl * 0.30 * fract(s.z * 5.3))));
  if (lip > 0.01) { vec2 e = vec2(scarAt(u + vec2(0.006, 0.0), b.z, g1, g2).x, scarAt(u + vec2(0.0, 0.006), b.z, g1, g2).x) - s.x; e /= max(length(e), 1e-5); tl -= vec2(e.x * a.z - e.y * a.w, e.x * a.w + e.y * a.z) * (b.w * lip * 0.85); }
  tl += (vec2(s.z, fract(s.z * 7.7)) - 0.5) * (pl * 0.42);
  if (b.y > 0.006) o.yzw += scarHue(b.y) * (on * b.y * (k * (b.y * 0.9 + 0.25 + 0.8 * fl) * (0.5 + ch) + exp(-max(d, 0.0) * 2.8) * 0.045)); } return o; }
`;
export const HOLE_CRACK_GLSL = /* glsl */`uniform vec4 uBH[${NH}]; uniform vec4 uBT[${NH}]; uniform int uBN;   // 桥墩上的洞：在哪、多大；uBT＝裂到几成、转几度的 cos、sin、第几种图
float holeCrack(vec3 P, vec3 N, float f) { float o = 0.0; for (int i = 0; i < ${NH}; i++) { if (i >= uBN) break; vec3 d = P - uBH[i].xyz; float R = uBH[i].w; if (dot(d, d) > R * R) continue; vec4 b = uBT[i]; vec2 q = (abs(N.x) > max(abs(N.z), abs(N.y)) ? d.zy : abs(N.z) > abs(N.y) ? d.xy : d.xz) / R, u = vec2(q.x * b.y + q.y * b.z, q.y * b.y - q.x * b.z); vec3 s = scarAt(u, b.w, dFdx(u), dFdy(u)); float e = s.x * R; o = max(o, smoothstep(f + 0.025, -f - 0.025, e - 0.02) * smoothstep(s.y - 0.01, s.y + 0.04, b.x) * smoothstep(1.0, 0.72, length(u))); } return o; }
`;

const dice = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
// 从中间往外裂的：主裂缝＋分岔＋断断续续的一圈圈
function radial(seed, n) {
  const r = dice(seed), L = [], walk = (x, y, a, len, o, w, lv) => { let d = 0; while (d < len) { const st = 0.030 + r() * 0.055, back = Math.atan2(sin(atan2(y, x) - a), cos(atan2(y, x) - a)); a += (r() - 0.5) * 1.15 + back * (lv ? 0.10 : 0.30); const nx = x + cos(a) * st, ny = y + sin(a) * st, w1 = w * (1 - 0.85 * st / max(len - d, st)); if (hypot(nx, ny) > 0.93) break; const o1 = min(0.98, o + st * (lv ? 1.25 : 1.0)); L.push([x, y, nx, ny, o, o1, w, w1, r()]); if (lv < 2 && r() < (lv ? 0.20 : 0.34)) walk(nx, ny, a + (r() < 0.5 ? -1 : 1) * (0.45 + r() * 0.75), (len - d) * (0.30 + 0.45 * r()), o1, w1 * 0.66, lv + 1); x = nx; y = ny; d += st; o = o1; w = w1; } };
  for (let i = 0; i < n; i++) { const a = (i + (r() - 0.5) * 0.7) / n * TAU, q = 0.02 + 0.05 * r(); walk(cos(a) * q, sin(a) * q, a, 0.42 + 0.52 * r(), q, 0.0125 + 0.0065 * r(), 0); }
  for (const [R, m] of [[0.13, 5], [0.25, 6], [0.41, 6], [0.60, 5]]) for (let i = 0; i < m; i++) { let a = (i + r()) / m * TAU, q = R * (0.9 + 0.2 * r()); const e = a + (0.25 + r() * 0.75) * TAU / m * 1.1; while (a < e) { const b = a + 0.05 / R, q1 = q + (r() - 0.5) * 0.045; L.push([cos(a) * q, sin(a) * q, cos(b) * q1, sin(b) * q1, min(0.97, q * 1.05), min(0.97, q1 * 1.05), 0.0048, 0.0048, r()]); a = b; q = q1; } }
  return L;
}
// 四道爪痕：从下往上，中间最深
function claws(seed) { const r = dice(seed), L = []; for (let k = 0; k < 4; k++) { const x0 = -0.20 + k * 0.133 + (r() - 0.5) * 0.02, a = -0.92 + 0.10 * r(), b = 0.90 - 0.16 * r(), bend = 0.05 + 0.02 * r(), at = (t) => [x0 + bend * sin(t * PI) + 0.006 * sin(t * 40 + k), a + (b - a) * t]; for (let i = 0; i < 26; i++) { const t = i / 26, t1 = (i + 1) / 26, p = at(t), q = at(t1), w = (u) => 0.0185 * sin(PI * clamp(u, 0.01, 0.99)) ** 0.55 * (0.85 + 0.3 * r()); L.push([...p, ...q, 0.02 + 0.94 * t, 0.02 + 0.94 * t1, w(t), w(t1), r()]); if (r() < 0.22) { const s = r() < 0.5 ? -1 : 1; L.push([...q, q[0] + s * (0.03 + 0.05 * r()), q[1] + 0.03 + 0.05 * r(), 0.04 + 0.94 * t1, 0.06 + 0.92 * t1, 0.006, 0.001, r()]); } } } return L; }

export function buildScars({ renderer, lo = false }) {
  const v4 = (n) => Array.from({ length: n }, () => new THREE.Vector4(0, 0, 0, 0)), U = { uSA: { value: new Float32Array(NS * 4) }, uSB: { value: new Float32Array(NS * 4) }, uSN: { value: 0 }, tCR: { value: null }, uSCm: { value: 0 } }, UH = { uBH: { value: v4(NH) }, uBT: { value: v4(NH) }, uBN: { value: 0 } }, S = [], H = []; let rt = null, now = 0;
  // 把裂缝图画出来：每一小段一张长方形，深度＝离裂缝多远 → 最近的那条赢
  function make() {
    const K = lo ? 512 : 1024, T = [radial(7, 11), radial(23, 13), claws(5), radial(91, 9)], P = [], A = [], B = [], I = []; T.forEach((L, n) => { const ox = (n % 2) - 0.5, oy = Math.floor(n / 2) - 0.5; for (const [x0, y0, x1, y1, o0, o1, w0, w1, h] of L) { const l = hypot(x1 - x0, y1 - y0) || 1e-4, dx = (x1 - x0) / l, dy = (y1 - y0) / l, e = RAD + max(w0, w1), v = P.length / 3; for (const [s, t] of [[-e, -1], [-e, 1], [l + e, 1], [l + e, -1]]) { P.push(ox + 0.5 * (x0 + dx * s - dy * t * e), oy + 0.5 * (y0 + dy * s + dx * t * e), n); A.push(s, t * e, l, h); B.push(o0, o1, w0, w1); } I.push(v, v + 1, v + 2, v, v + 2, v + 3); } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aA', new THREE.Float32BufferAttribute(A, 4)); g.setAttribute('aB', new THREE.Float32BufferAttribute(B, 4)); g.setIndex(I);
    const m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, depthTest: true, depthWrite: true, vertexShader: 'in vec3 position; in vec4 aA, aB; out vec4 vA, vB; flat out float vN; void main() { vA = aA; vB = aB; vN = position.z; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: `precision highp float; in vec4 vA, vB; flat in float vN; out vec4 o; void main() { vec2 c = floor(gl_FragCoord.xy / ${(K / 2).toFixed(1)}); if (c.x + c.y * 2.0 != vN) discard; float t = clamp(vA.x / vA.z, 0.0, 1.0), d = length(vec2(vA.x - t * vA.z, vA.y)) - mix(vB.z, vB.w, t), k = 0.5 + 0.5 * d / ${RAD.toFixed(3)}; if (k >= 1.0) discard; gl_FragDepth = clamp(k, 0.0, 1.0); o = vec4(clamp(k, 0.0, 1.0), mix(vB.x, vB.y, t), vA.w, 1.0); }` }); m.name = '畫裂縫圖';
    const sc = new THREE.Scene(), q = new THREE.Mesh(g, m); q.frustumCulled = false; sc.add(q); return { K, g, m, sc, cam: new THREE.Camera() };
  }
  function bake({ K, g, m, sc, cam } = make()) {
    rt = new THREE.WebGLRenderTarget(K, K, { depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 1 }); rt.texture.name = '裂縫圖'; const r0 = renderer.getRenderTarget(), c0 = renderer.getClearColor(new THREE.Color()), a0 = renderer.getClearAlpha(), ac = renderer.autoClear; renderer.autoClear = true; renderer.setClearColor(new THREE.Color().setRGB(1, 1, 1, THREE.LinearSRGBColorSpace), 1); renderer.setRenderTarget(rt); renderer.render(sc, cam); renderer.setRenderTarget(r0); renderer.setClearColor(c0, a0); renderer.autoClear = ac; g.dispose(); m.dispose(); U.tCR.value = rt.texture;
  }
  const fill = () => { U.uSN.value = S.length; S.forEach((s, i) => { const a = now - s.t, g = clamp(a / s.rush); U.uSA.value.set([s.x, s.z, cos(s.yaw) / s.r, sin(s.yaw) / s.r], i * 4); U.uSB.value.set([a < 0 ? 0 : 1 - (1 - g) ** 2.2, a < 0 ? 0 : s.hot * Math.exp(-max(0, a - 0.25) / s.cool), s.n, s.r], i * 4); }); };
  return { tone(k) { U.uSCm.value = k ? 1 : 0; } /* 0 平常的王（玉绿、金）1 蜕变后（紫、玫红） */,
    U, UH, async warm() { if (rt) return; const M = make(); try { await renderer.compileAsync(M.sc, M.cam); } catch { /* 编不了就等要用时再编 */ } if (rt) { M.g.dispose(); M.m.dispose(); } else bake(M); },   /* 进大殿之前先准备好（背后编），第一次裂开才不会顿 */ get tex() { return rt; },
    // 在 (x, z) 裂一处：r＝多大（米）；kind＝'claw' 爪痕（yaw＝往哪个方向划、x z＝中间）；wait＝几秒后；hot＝多亮；keep＝在石头上（要一直留着）
    add(x, z, r, { kind = '', yaw = null, wait = 0, hot = 1, keep = false, near = 0 } = {}) {
      if (!rt) bake(); const t = now + wait; for (const s of S) if (abs(s.t - t) < 0.35 && hypot(s.x - x, s.z - z) < (near || max(4, r * 0.35))) { s.r = max(s.r, r); return; }   // 同一下打到的只算一处
      if (S.length >= NS) { let k = 0, top = -1; S.forEach((s, i) => { const v = (now - s.t) * (s.keep ? 1 : 4) + (s.keep ? 0 : 5); if (v > top) { top = v; k = i; } }); S.splice(k, 1); }
      S.push({ x, z, r, yaw: yaw ?? random() * TAU, n: kind === 'claw' ? 2 : [0, 1, 3][Math.floor(random() * 3)], t, rush: kind === 'claw' ? 0.22 : 0.16 + r * 0.016, cool: 1.5 + r * 0.055, hot, keep }); },
    // 桥墩上的洞周围裂开
    hole(x, y, z, r) { if (!rt) bake(); if (H.length >= NH) H.shift(); const a = random() * TAU; H.push({ x, y, z, r: r * 2.5, c: cos(a), s: sin(a), n: [0, 1, 3][Math.floor(random() * 3)], t: now }); },
    update(t) { now = t; if (S.length) { for (let i = S.length - 1; i >= 0; i--) if (!S[i].keep && now - S[i].t > S[i].cool * 3.8 + 0.25) S.splice(i, 1); fill(); } else if (U.uSN.value) U.uSN.value = 0; UH.uBN.value = H.length; H.forEach((h, i) => { UH.uBH.value[i].set(h.x, h.y, h.z, h.r); UH.uBT.value[i].set(clamp((now - h.t) / 0.22), h.c, h.s, h.n); }); },
    clear() { S.length = H.length = 0; U.uSN.value = 0; UH.uBN.value = 0; }, list: S, probe: () => ({ 地上: S.length, 柱子: H.length, 在哪: S.map((s) => [Math.round(s.x), Math.round(s.z), Math.round(s.r), ['裂', '裂', '爪', '裂'][s.n], +(now - s.t).toFixed(1)].join(' ')) }), free() { if (rt) rt.dispose(); rt = null; },
  };
}
