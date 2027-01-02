// haze.js — 大殿里的雾：阳光穿过高窗、被柱子切成一道一道，灯旁边一团光，全部是真的「光打在雾上」（2026-12-25）
//   怎么做：画完场景后，每个点沿着视线走二十几步，每一步去问空气里那一格有多少光（lair.js 的 uLV，事先追踪好的，柱子会挡），加起来就是雾的亮度
//   只画四分之一大小（雾本来就糊），照远近放大回去，边缘才不会糊到柱子上；倒影那张也做一次（更小更少步）
//   用法：const H = buildHaze({ renderer, lair })；const 新图 = H.apply(画好的图, 镜头, 'main')（要有 depthTexture）；H.mats()＝背景编译用；H.free()＝离开时还给显卡
import * as THREE from 'three';
import { LAIR_GLSL } from './lair.js';

export function buildHaze({ renderer: r, lair }) {
  const { max } = Math, tri = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), null), S = new THREE.Scene(), C = new THREE.Camera(); tri.frustumCulled = false; S.add(tri);
  const pass = (name, fs, u, d = {}) => { const m = new THREE.ShaderMaterial({ uniforms: u, defines: d, vertexShader: 'varying vec2 v; void main() { v = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'varying vec2 v; ' + fs, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending }); m.name = name; return m; };
  const HU = { tD: { value: null }, uI: { value: new THREE.Matrix4() }, uC: { value: new THREE.Vector3() }, uN: { value: 0 } }, march = /* glsl */`
${LAIR_GLSL}
uniform highp sampler2D tD; uniform mat4 uI; uniform vec3 uC; uniform float uN;
void main() {
  float z = textureLod(tD, v, 0.0).r; vec4 q = uI * vec4(v * 2.0 - 1.0, z * 2.0 - 1.0, 1.0); vec3 d = q.xyz / q.w - uC; float L = length(d); d /= L; float far = L; L = min(L, 640.0);
  float s0 = uC.y < 0.0 ? min(L, -uC.y / max(d.y, 1e-3)) : 0.0;   // 倒影的镜头在水底下：从水面开始算
  float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy + uN * 5.588238, vec2(0.06711056, 0.00583715)))), T = 1.0, t0 = s0; vec3 I = vec3(0.0), ph; for (int k = 0; k < NSUN; k++) { float mu = max(0.0, dot(d, -uSK[k])); ph[k] = 0.80 + 0.35 * mu * mu + 0.60 * pow(mu, 7.0); }   // ph＝朝着光的方向看，光柱亮一点（不会刺眼）
  for (int i = 0; i < STEPS; i++) {
    float u = (float(i) + j) / float(STEPS), t = s0 + (L - s0) * pow(u, 1.3), dt = t - t0; t0 = t; vec3 X = uC + d * t; float y = max(X.y, 0.0);
    float n = lairN(X.xz * 0.0105 + vec2(X.y * 0.012 + uLT.x * 0.0011, -uLT.x * 0.0008), 2.0).a, m = lairN(X.xz * 0.034 + vec2(-uLT.x * 0.0024, X.y * 0.05 + uLT.x * 0.0017), 2.0).a, de = uLT.z * (0.0040 * exp(-y / 13.0) * (0.35 + 1.9 * smoothstep(0.30, 0.80, n * 0.6 + m * 0.4)) + 0.0010 * (0.5 + n)) + 0.010 * uLT.z * exp(-y / 1.1) * smoothstep(0.45, 0.80, m * 0.55 + n * 0.45);
    vec4 La = lairAir(X); I += lairCol(La, uLW * vec3(0.30, 0.22, 0.50)) * (T * de * dt * mix(0.30, 1.0, smoothstep(6.0, 55.0, t - s0)));
    vec2 aX = abs(X.xz); if ((aX.x < 176.0 && X.z > -376.0 && X.z < 160.0) || (aX.y < 176.0 && aX.x < 343.0)) {   // 墙外面不算
    vec3 q0 = wlAt(0, X, vec2(0.0), 0.0, 0.28), q1 = wlAt(1, X, vec2(0.0), 0.0, 0.28), q2 = wlAt(2, X, vec2(0.0), 0.0, 0.28); q0 /= 1.0 + mix(6.0, 5.0, uOW.x) * max(0.0, min(q0.r, min(q0.g, q0.b)) - 0.16); q1 /= 1.0 + mix(6.0, 5.0, uOW.y) * max(0.0, min(q1.r, min(q1.g, q1.b)) - 0.16);   /* 只破一两扇：光柱只比平常亮一点，不会整片白；破得多：真的阳光一道道照进来 */ if (q0.r + q0.g + q0.b > 0.01) q0 *= uSC[0] * kingSun(X) * ph[0]; if (q2.r + q2.g + q2.b > 0.01) q2 *= uSC[2] * kingSky(X) * ph[2];   // 窗户、天花板照进来的光柱：石头、树枝切成一条一条，穿过彩玻璃带颜色；王挡住的地方会断
    I += (q0 + q1 * uSC[1] * ph[1] + q2) * (uLT.y * uWB.y * T * dt * BEAM * (1.0 - 0.58 * uOW.w) * (mix(0.62 + 0.76 * smoothstep(0.30, 0.75, n * 0.55 + m * 0.45), 0.16 + 1.55 * smoothstep(0.38, 0.72, n * 0.55 + m * 0.45), 0.75 * uOW.w) * (1.0 + 0.9 * exp(-y / 18.0)))); }
    if (uGI.x > 0.0) { vec4 g = giAir(X); vec3 e = uGL[0].xyz - X; vec3 kl = g.a > 0.02 ? kingLamp(X) : vec3(1.0); I += (g.rgb + uGC[0] * kl * (g.a / (1.0 + dot(e, e) / (uGL[0].w * uGL[0].w)))) * (T * de * dt * uGI.z); }   // 放招的光照在雾上：柱子会切出一道一道的影子（gi.js）
    if (uFG[0].w + uFG[1].z > 0.0005) {   // 一大团从中间翻上来、一圈贴着水往外冲
      float r = length(X.xz - uFG[0].xy), e = (r - uFG[0].z) / uFG[1].w, h = y / uFG[1].y, w = lairN(X.xz * 0.030 + vec2(X.y * 0.021 - uLT.x * 0.010, X.y * 0.034 - uLT.x * 0.016), 1.0).a, f = (uFG[0].w * exp(-e * e) * exp(-y / 4.5) + uFG[1].z * exp(-r * r / (uFG[1].x * uFG[1].x)) * exp(-h * h)) * smoothstep(0.26, 0.74, w * 0.72 + m * 0.28) * 1.9;
      I += (lairCol(La, uLW * vec3(0.30, 0.34, 0.55)) + vec3(0.006, 0.040, 0.085) * uFG[2].x * exp(-y / 7.0)) * (T * (1.0 - exp(-f * dt))); de += f; }
    T *= exp(-de * dt);
  }
  I *= GAIN; I /= 1.0 + dot(I, vec3(0.333)) * 1.15; I *= mix(1.0, smoothstep(0.0, 0.42 * clamp(dot(uSC[0], vec3(0.051)), 0.3, 1.0), dot(I, vec3(0.333))), 0.38 * uOW.w);   // 光柱叠很多层的时候压一压，不会冲成一片白
  gl_FragColor = vec4(I, min(far, 900.0));
}`;
  const mH = pass('大殿的雾', march, { ...lair.U, ...HU }, { STEPS: 34, GAIN: '0.60', BEAM: '0.00080' }), mR = pass('倒影里的雾', march, { ...lair.U, ...HU }, { STEPS: 18, GAIN: '0.60', BEAM: '0.00080' });
  // 抹掉颗粒：只跟差不多远的邻居平均
  const BU = { t: { value: null }, p: { value: new THREE.Vector2() } }, mB = pass('雾抹平', /* glsl */`uniform sampler2D t; uniform vec2 p; void main() { vec4 c = textureLod(t, v, 0.0); vec3 s = c.rgb * 0.30; float w = 0.30; for (int i = -3; i <= 3; i++) { if (i == 0) continue; vec4 q = textureLod(t, v + p * float(i), 0.0); float k = (0.24 - 0.045 * abs(float(i))) * exp(-abs(q.a - c.a) / (0.6 + 0.05 * c.a)); s += q.rgb * k; w += k; } gl_FragColor = vec4(s / w, c.a); }`, BU);
  // 角落变暗：每个点往四周看十个地方（最远八米），旁边有东西挡着就暗一点。跟着画面算，东西碎掉、王走过来都会变
  const AU = { tD: HU.tD, uP: { value: new THREE.Vector2() }, uV: { value: new THREE.Vector4() }, uN: HU.uN }, mA = pass('角落变暗', /* glsl */`uniform highp sampler2D tD; uniform vec2 uP; uniform vec4 uV; uniform float uN;   // uV＝镜头近、远、画面左右和上下各多斜
float zz(vec2 q) { float d = textureLod(tD, q, 0.0).r * 2.0 - 1.0; return 2.0 * uV.x * uV.y / (uV.y + uV.x - d * (uV.y - uV.x)); } vec3 ps(vec2 q) { float d = zz(q); return vec3((q * 2.0 - 1.0) * uV.zw * d, d); }
void main() { vec3 p = ps(v), a = ps(v + vec2(uP.x, 0.0)) - p, b = ps(v + vec2(0.0, uP.y)) - p, a2 = p - ps(v - vec2(uP.x, 0.0)), b2 = p - ps(v - vec2(0.0, uP.y)); if (abs(a2.z) < abs(a.z)) a = a2; if (abs(b2.z) < abs(b.z)) b = b2; vec3 n = normalize(cross(b, a)); if (n.z > 0.0) n = -n;
  float o = 0.0, w = 0.0, r = fract(52.9829189 * fract(dot(gl_FragCoord.xy + uN * 5.588238, vec2(0.06711056, 0.00583715)))); if (p.z > uV.y * 0.9) { gl_FragColor = vec4(1.0, p.z, 0.0, 1.0); return; }
  for (int i = 0; i < 10; i++) { float f = (float(i) + r) / 10.0, an = (float(i) + r) * 2.39996, R = mix(0.35, (i & 1) == 0 ? 2.6 : 8.0, f); vec2 e = vec2(cos(an), sin(an)) * f * R / (uV.zw * p.z) * 0.5; if (length(e / uP) < 1.0) continue; vec3 q = ps(v + e) - p; float l = length(q); o += max(0.0, dot(q / l, n) - 0.08) / (1.0 + l * l / (R * R)); w += 1.0; }
  gl_FragColor = vec4(w > 0.0 ? clamp(1.0 - o / w * 2.6, 0.0, 1.0) : 1.0, p.z, 0.0, 1.0); }`, AU);
  // 放大回去，加在画好的图上：四个小格子里挑远近跟自己差不多的
  const CU = { t: { value: null }, h: { value: null }, ta: { value: null }, pa: { value: new THREE.Vector2() }, uAo: { value: 0 }, uV: AU.uV, tD: HU.tD, uI: HU.uI, uC: HU.uC, p: { value: new THREE.Vector2() } }, mC = pass('雾加上去', /* glsl */`uniform sampler2D t, h, ta; uniform highp sampler2D tD; uniform mat4 uI; uniform vec3 uC; uniform vec2 p, pa; uniform vec4 uV; uniform float uAo;
void main() { float dz = textureLod(tD, v, 0.0).r * 2.0 - 1.0; vec4 q = uI * vec4(v * 2.0 - 1.0, dz, 1.0); float d = min(length(q.xyz / q.w - uC), 900.0), w = 1e-4; vec2 g = v / p - 0.5, f = fract(g), o = (floor(g) + 0.5) * p; vec3 s = vec3(0.0);
  for (int i = 0; i < 4; i++) { vec2 e = vec2(i & 1, i >> 1); vec4 a = textureLod(h, o + e * p, 0.0); float k = (abs(e.x - 1.0 + f.x) + 0.01) * (abs(e.y - 1.0 + f.y) + 0.01) * (0.002 + exp(-abs(a.a - d) / (0.4 + 0.04 * d))); s += a.rgb * k; w += k; }
  vec4 c = textureLod(t, v, 0.0);
  if (uAo > 0.0) { float z = 2.0 * uV.x * uV.y / (uV.y + uV.x - dz * (uV.y - uV.x)), a = 0.0, k2 = 1e-4; vec2 g2 = v / pa - 0.5, f2 = fract(g2), o2 = (floor(g2) + 0.5) * pa; for (int y = -1; y <= 2; y++) for (int x = -1; x <= 2; x++) { vec2 e = vec2(x, y), r2 = abs(e - f2); vec2 m = textureLod(ta, o2 + e * pa, 0.0).rg; float k = max(0.0, 2.0 - r2.x) * max(0.0, 2.0 - r2.y) * (0.002 + exp(-abs(m.g - z) / (0.25 + 0.02 * z))); a += m.r * k; k2 += k; } a /= k2; c.rgb *= mix(1.0, mix(a * (0.25 + 0.75 * a), 1.0, smoothstep(0.8, 2.4, max(c.r, max(c.g, c.b)))), uAo); }   // 很亮的地方（窗、火）不用变暗
  gl_FragColor = vec4(c.rgb + s / w, c.a); }`, CU);
  const HF = { type: THREE.HalfFloatType, depthBuffer: false }, R = {}, run = (m, to) => { tri.material = m; r.setRenderTarget(to); r.render(S, C); }; let n = 0;
  return {
    grain: 0,   // 颗粒用第几种（拼图的时候每格换，合起来就看不到颗粒）
    bars: 0,   // 上下各有多少被黑边盖住（lens.js 会填）
    ao: 1,   // 角落变暗多少（0＝不做）
    // src＝画好的图（depthTexture 要有）；回传加了雾的新图
    apply(src, cam, key = 'main') {
      const mir = key !== 'main', w = max(2, src.width >> 2), h = max(2, src.height >> 2), q = R[key] ||= { a: new THREE.WebGLRenderTarget(4, 4, HF), b: new THREE.WebGLRenderTarget(4, 4, { ...HF, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), o: new THREE.WebGLRenderTarget(4, 4, HF), ...(mir || !this.ao ? {} : { c: new THREE.WebGLRenderTarget(4, 4, { ...HF, format: THREE.RGFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }) }) };
      if (q.a.width !== w || q.a.height !== h) { q.a.setSize(w, h); q.b.setSize(w, h); } if (q.o.width !== src.width || q.o.height !== src.height) q.o.setSize(src.width, src.height);
      const wa = max(2, src.width >> 1), ha = max(2, src.height >> 1); if (q.c && (q.c.width !== wa || q.c.height !== ha)) q.c.setSize(wa, ha);
      for (const z of [q.a, q.b, q.o, ...(q.c ? [q.c] : [])]) { const B = mir ? 0 : this.bars; z.scissorTest = B > 0; z.scissor.set(0, Math.floor(z.height * B), z.width, Math.ceil(z.height * (1 - 2 * B))); }
      HU.tD.value = src.depthTexture; HU.uI.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); HU.uC.value.setFromMatrixPosition(cam.matrixWorld); HU.uN.value = this.grain; n++;
      const r0 = r.getRenderTarget(), ac = r.autoClear; r.autoClear = false; run(mir ? mR : mH, q.a); BU.t.value = q.a.texture; BU.p.value.set(1 / w, 0); run(mB, q.b); BU.t.value = q.b.texture; BU.p.value.set(0, 1 / h); run(mB, q.a);
      CU.uAo.value = q.c ? this.ao : 0; if (q.c) { const e = cam.projectionMatrix.elements; AU.uV.value.set(cam.near, cam.far, 1 / e[0], 1 / e[5]); AU.uP.value.set(1 / wa, 1 / ha); CU.pa.value.copy(AU.uP.value); run(mA, q.c); CU.ta.value = q.c.texture; }
      CU.t.value = src.texture; CU.h.value = q.a.texture; CU.p.value.set(1 / w, 1 / h); run(mC, q.o); r.setRenderTarget(r0); r.autoClear = ac; return q.o;
    },
    light: (key = 'main') => (R[key] ? R[key].a.texture : null),   // 只有雾的光那张图（四分之一大）
    mats: () => { const g = new THREE.Group(); for (const m of [mH, mR, mB, mA, mC]) g.add(new THREE.Mesh(tri.geometry, m)); return g; },
    free() { for (const k in R) { for (const q of Object.values(R[k])) q.dispose(); delete R[k]; } },
  };
}
