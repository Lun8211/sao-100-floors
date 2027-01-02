// gas.js — 黑洞外面那圈会流的气：真的一格一格去算（2026-12-26；虚幻引擎的 Niagara 流体就是这样做的）
//   一张从上面往下看的方格图，每格记着「气往哪流」和「有多浓」。每一格时间做这几件事：
//   跟着流走 → 黑洞拖着它转（越里面越快）→ 小漩涡补一点力气（不然越算越糊）→ 挤在一起的地方互相推开 → 往里掉、三条气流从外面补进来
//   用法：const g = buildGas({ renderer, lo })；每格 g.step(几秒, 收紧几成)；g.U.tGas＝红：多浓、绿：多浓×哪一种颜色；g.U.uGas.x＝1÷整张图多宽（单位是黑洞半径 rs）
import * as THREE from 'three';
const { min, max, ceil, random } = Math, V = (v) => ({ value: v });
export const GAS_L = 9.5;   // 从中心到边有几个 rs
const VS = 'varying vec2 v; void main() { v = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const HEAD = /* glsl */`varying vec2 v; uniform vec4 uK, uS;   // uK＝这一步几秒、现在几秒、收紧几成、转多快；uS＝流的图一格多宽、浓的图一格多宽、随机、—
const float L = ${GAS_L.toFixed(1)};
float hv(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hv(i), hv(i + vec2(1.0, 0.0)), f.x), mix(hv(i + vec2(0.0, 1.0)), hv(i + 1.0), f.x), f.y); }
float hash(float n) { return fract(sin(n * 12.9898 + uS.z) * 43758.5453); }
vec2 orbit(vec2 p) { float r = length(p); return vec2(-p.y, p.x) / max(r, 0.5) * uK.w / sqrt(max(r, 1.4)) * smoothstep(1.0, 0.80, r / L); }`;
export function buildGas({ renderer: r, lo = false }) {
  const N = lo ? 96 : 192, M = lo ? 256 : 512, IT = lo ? 3 : 4, U = { tGas: V(null), uGas: V(new THREE.Vector4(0.5 / GAS_L, 0, 0, 0)) }, u = { uK: V(new THREE.Vector4()), uS: V(new THREE.Vector4(1 / N, 1 / M, random() * 9, 0)) };
  if (!r) return { U, on: false, step() { }, again() { }, mats: () => new THREE.Group(), free() { } };   // 没有显卡（只算不画的检查）
  const scene = new THREE.Scene(), cam = new THREE.Camera(), tri = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), quad = new THREE.Mesh(tri); quad.frustumCulled = false; scene.add(quad);
  const mat = (name, fs, un = {}) => { const m = new THREE.ShaderMaterial({ uniforms: { ...u, ...un }, vertexShader: VS, fragmentShader: HEAD + fs, depthTest: false, depthWrite: false, toneMapped: false }); m.name = name; return m; };
  // 一开始：三条已经卷好的旋臂（不然刚打开时是空的）
  const mI = mat('氣 一開始', /* glsl */`uniform float uD;
void main() { vec2 p = (v - 0.5) * 2.0 * L; float r = max(length(p), 0.05), a = atan(p.y, p.x) + 2.3 * log(r); if (uD < 0.5) gl_FragColor = vec4(orbit(p), 0.0, 1.0); else { float k = pow(0.5 + 0.5 * cos(3.0 * a), 3.0) * (0.55 + 0.45 * sin(a * 2.0 + r * 2.7 + uS.z)) * (0.6 + 0.4 * sin(a * 7.0 - r * 1.9)), d = k * smoothstep(8.6, 5.0, r) * smoothstep(2.0, 3.0, r) * 1.3; gl_FragColor = vec4(d, d * (0.5 + 0.5 * sin(a)), 0.0, 1.0); } }`, { uD: V(0) });
  // 多出来的漩涡（扣掉绕圈那部分）
  const mW = mat('氣 漩渦', /* glsl */`uniform sampler2D tV; void main() { float e = uS.x; vec2 p = (v - 0.5) * 2.0 * L; float w = texture2D(tV, v + vec2(e, 0.0)).y - texture2D(tV, v - vec2(e, 0.0)).y - texture2D(tV, v + vec2(0.0, e)).x + texture2D(tV, v - vec2(0.0, e)).x; w /= 4.0 * L * e; gl_FragColor = vec4(w - 0.5 * uK.w / pow(max(length(p), 1.4), 1.5), 0.0, 0.0, 1.0); }`, { tV: V(null) });
  const mV = mat('氣 往哪流', /* glsl */`uniform sampler2D tV, tW;
void main() {
  vec2 p = (v - 0.5) * 2.0 * L, w = texture2D(tV, v - texture2D(tV, v).xy * uK.x / (2.0 * L)).xy; float e = uS.x, r = length(p), c = texture2D(tW, v).x;
  vec2 g = vec2(abs(texture2D(tW, v + vec2(e, 0.0)).x) - abs(texture2D(tW, v - vec2(e, 0.0)).x), abs(texture2D(tW, v + vec2(0.0, e)).x) - abs(texture2D(tW, v - vec2(0.0, e)).x)); g /= length(g) + 0.02;
  w += vec2(g.y, -g.x) * c * (0.60 * uK.x);
  w += (orbit(p) - w) * (1.0 - exp(-uK.x * mix(1.1, 4.0, uK.z)));
  // 一团团搅动的漩涡，跟着气一起绕
  for (int i = 0; i < 9; i++) { float f = float(i), q = mix(2.9, 7.4, hash(f + 1.0)), an = 6.2831853 * hash(f + 20.0) + uK.y * uK.w / (q * sqrt(q)), s = mix(0.35, 0.95, hash(f + 40.0)); vec2 d = p - q * vec2(cos(an), sin(an)); w += vec2(-d.y, d.x) * (exp(-dot(d, d) / (s * s)) * uK.x * (hash(f + 60.0) > 0.45 ? 34.0 : -40.0) * sin(uK.y * (1.2 + hash(f + 80.0)) + f)); }
  gl_FragColor = vec4(clamp(w, -60.0, 60.0) * smoothstep(1.0, 0.93, r / L), 0.0, 1.0); }`, { tV: V(null), tW: V(null) });
  const mD = mat('氣 擠多少', 'uniform sampler2D tV; void main() { float e = uS.x; gl_FragColor = vec4(texture2D(tV, v + vec2(e, 0.0)).x - texture2D(tV, v - vec2(e, 0.0)).x + texture2D(tV, v + vec2(0.0, e)).y - texture2D(tV, v - vec2(0.0, e)).y, 0.0, 0.0, 1.0) * 0.5; }', { tV: V(null) });
  const mP = mat('氣 互相推', 'uniform sampler2D tP, tD; float g(float x, float y) { return texture2D(tP, v + uS.x * vec2(x, y)).x; } float h(float x, float y) { return texture2D(tD, v + uS.x * vec2(x, y)).x; } void main() { gl_FragColor = vec4((g(2.0, 0.0) + g(-2.0, 0.0) + g(0.0, 2.0) + g(0.0, -2.0) + 2.0 * (g(1.0, 1.0) + g(-1.0, 1.0) + g(1.0, -1.0) + g(-1.0, -1.0)) + 4.0 * g(0.0, 0.0) - h(1.0, 0.0) - h(-1.0, 0.0) - h(0.0, 1.0) - h(0.0, -1.0)) * 0.0625 - 0.25 * h(0.0, 0.0), 0.0, 0.0, 1.0); }', { tP: V(null), tD: V(null) });
  const mG = mat('氣 推開', 'uniform sampler2D tV, tP; void main() { float e = uS.x; gl_FragColor = vec4(texture2D(tV, v).xy - 0.5 * vec2(texture2D(tP, v + vec2(e, 0.0)).x - texture2D(tP, v - vec2(e, 0.0)).x, texture2D(tP, v + vec2(0.0, e)).x - texture2D(tP, v - vec2(0.0, e)).x), 0.0, 1.0); }', { tV: V(null), tP: V(null) });
  // 有多浓：用比较锐利的取法（九格），才不会越走越糊
  const mA = mat('氣 多濃', /* glsl */`uniform sampler2D tV, tC;
vec2 sharp(vec2 uv) { vec2 s = uv / uS.y, c = floor(s - 0.5) + 0.5, f = s - c, w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f), wm = w1 + w2, a = (c - 1.0) * uS.y, b = (c + w2 / wm) * uS.y, d = (c + 2.0) * uS.y;
  vec2 k = texture2D(tC, vec2(b.x, a.y)).xy * wm.x * w0.y + texture2D(tC, vec2(a.x, b.y)).xy * w0.x * wm.y + texture2D(tC, b).xy * wm.x * wm.y + texture2D(tC, vec2(d.x, b.y)).xy * w3.x * wm.y + texture2D(tC, vec2(b.x, d.y)).xy * wm.x * w3.y; return max(k / (wm.x * w0.y + w0.x * wm.y + wm.x * wm.y + w3.x * wm.y + wm.x * w3.y), 0.0); }
void main() {
  vec2 p = (v - 0.5) * 2.0 * L; float r = length(p); vec2 q = texture2D(tV, v).xy - p / max(r, 0.6) * (mix(2.3, 9.0, uK.z) * (0.45 + 2.4 / max(r, 1.6)));
  vec2 c = sharp(v - q * uK.x / (2.0 * L)); c *= exp(-uK.x * (0.10 + 9.0 * smoothstep(2.4, 1.7, r) + 6.0 * smoothstep(0.84, 1.0, r / L)));
  // 外面一圈云一样的气，一团团补进来（跟着慢慢绕）
  float t = uK.y, an = -t * 1.15, ca = cos(an), sa = sin(an); vec2 e = vec2(p.x * ca - p.y * sa, p.x * sa + p.y * ca); float n = vn(e * 0.62 + vec2(t * 0.5, uS.z)) * 0.60 + vn(e * 1.5 - vec2(uS.z, t * 0.9)) * 0.28 + vn(e * 3.4 + t) * 0.12, h = vn(e * 0.33 + 17.0 + uS.z), k = smoothstep(3.6, 5.4, r) * smoothstep(8.9, 6.8, r) * smoothstep(0.52, 0.74, n) * uK.x * 3.6 * (1.0 - uK.z); c += vec2(k, k * smoothstep(0.25, 0.75, h));
  gl_FragColor = vec4(min(c, vec2(2.6)), 0.0, 1.0); }`, { tV: V(null), tC: V(null) });
  const HF = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }, rt = (n) => new THREE.WebGLRenderTarget(n, n, HF), draw = (m, to) => { quad.material = m; r.setRenderTarget(to); r.render(scene, cam); };
  let a = null, b = null, w = null, d = null, p = null, q = null, c = null, e = null, t = 0;
  const inside = (f) => { const r0 = r.getRenderTarget(), ac = r.autoClear; r.autoClear = false; f(); r.setRenderTarget(r0); r.autoClear = ac; };
  const one = (dt, hot) => {
    t += dt; u.uK.value.set(dt, t, hot, 24 + 34 * hot);
    mW.uniforms.tV.value = a.texture; draw(mW, w); mV.uniforms.tV.value = a.texture; mV.uniforms.tW.value = w.texture; draw(mV, b); mD.uniforms.tV.value = b.texture; draw(mD, d); mP.uniforms.tD.value = d.texture;
    for (let i = 0; i < IT; i++) { mP.uniforms.tP.value = p.texture; draw(mP, q); [p, q] = [q, p]; } mG.uniforms.tV.value = b.texture; mG.uniforms.tP.value = p.texture; draw(mG, a); mA.uniforms.tV.value = a.texture; mA.uniforms.tC.value = c.texture; draw(mA, e); [c, e] = [e, c];
  };
  function open() { [a, b, w, d, p, q] = [N, N, N, N, N, N].map(rt); c = rt(M); e = rt(M); fill(); }
  function fill() { u.uS.value.z = random() * 9; u.uK.value.set(0, t, 0, 24); mI.uniforms.uD.value = 0; draw(mI, a); mI.uniforms.uD.value = 1; draw(mI, c); const k = r.getClearColor(new THREE.Color()), al = r.getClearAlpha(); r.setClearColor(0, 1); r.setRenderTarget(p); r.clear(); r.setClearColor(k, al); }
  return {
    U, get on() { return !!a; },
    // 往前算 dt 秒；warm＝先多算几步（刚打开又没时间慢慢热身的时候）
    step(dt, hot = 0, warm = 0, solo = false) {   /* solo＝隔一格才叫一次：两格的份一次算完 */ if (dt <= 0 && a) return; inside(() => { if (!a) open(); for (let i = 0; i < warm; i++) one(1 / 60, 0); dt = min(dt, 0.05); const n = max(1, ceil(dt * (solo ? 28 : 50))); if (dt > 0) for (let i = 0; i < n; i++) one(dt / n, hot); }); U.tGas.value = c.texture; U.uGas.value.y = 1; },
    again() { if (a) inside(fill); },   // 下一次放招：从头卷过
    mats: () => { const g = new THREE.Group(); for (const m of [mI, mW, mV, mD, mP, mG, mA]) g.add(new THREE.Mesh(tri, m)); return g; },
    free() { for (const x of [a, b, w, d, p, q, c, e]) if (x) x.dispose(); a = b = w = d = p = q = c = e = null; U.tGas.value = null; U.uGas.value.y = 0; },
  };
}
