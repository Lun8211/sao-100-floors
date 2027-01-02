// 第 61 层：「传送门」转场的画面（2026-12-25 层主给的影片：一颗肥皂泡，里面看得到要去的地方 → 白光一闪撕开一个发光的洞 → 洞越撕越大，把旧的吃掉）
//   这里只管「画」，什么时候画哪一步在 warp.js。画的东西只有两样，所以 4K 屏幕上也是满 60 帧：
//     ① 一张全屏的图：旧画面、新画面（都是后期的成品，还没调色的亮度，所以洞边的白芯可以比白纸亮很多）
//     ② 几千颗亮粉（点）：泡泡旁边慢慢绕、撕开的那一下喷出来、洞边一路往外飘
//   洞不是一个圆：碎形的噪声让边缘一块一块撕开；主角和身边几米内的人站在洞前面，晚一点才被吃掉，发光的边会沿着他们的轮廓走
import * as THREE from 'three';

const NL = String.fromCharCode(10);
export const RB = 0.175, TEAR = 1.06;   // 泡泡多大（占画面高几成）、撕开到吃完全部要几秒
// 撕开 s 秒后洞有多大（占画面高几成）：先「啪」一下撕到三成多，停一口气，再越来越快冲过镜头。g＝最后要冲多大（照画面多宽算）。着色器里要一样（亮粉从洞边长出来）
const R1 = 0.41, HOLD = 0.17, POW = 2.3, tearR = (s, g) => RB + (R1 - RB) * (1 - Math.exp(-s * 12)) + g * Math.pow(Math.max(0, s - HOLD), POW);
const TEAR_GLSL = `float tearR(float s) { return ${RB.toFixed(4)} + ${(R1 - RB).toFixed(4)} * (1.0 - exp(-s * 12.0)) + uGo * pow(max(0.0, s - ${HOLD.toFixed(3)}), ${POW.toFixed(2)}); }`;

const VS = 'varying vec2 q; void main() { q = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const FS = [`varying vec2 q;
uniform sampler2D tOld, tNew, tNear; uniform vec2 uC, uSd; uniform float uA, uH, uT, uG, uB, uBk, uWb, uS, uR, uZo, uLn, uDim, uEx, uKo, uNk;
float h1(vec2 p) { vec3 a = fract(p.xyx * 0.1031); a += dot(a, a.yzx + 33.33); return fract((a.x + a.y) * a.z); }
float vn(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1.0, 0.0)), f.x), mix(h1(i + vec2(0.0, 1.0)), h1(i + 1.0), f.x), f.y); }
float fb(vec2 p) { return vn(p) * 0.5 + vn(p * 2.03 + 7.1) * 0.26 + vn(p * 4.1 + 3.7) * 0.15 + vn(p * 8.3 + 1.3) * 0.09; }
// 一层闪闪的细粉：每一格最多一颗，各自一亮一暗
vec4 dust(vec2 p, float G, float t, float few) { vec2 c = floor(p * G), f = p * G - c; float a = h1(c), b = h1(c + 17.3), k = h1(c + 41.7), s = 0.5 + 0.5 * sin(t * (4.0 + 10.0 * b) + k * 40.0); return vec4(mix(vec3(1.0, 0.62, 1.0), vec3(0.62, 0.86, 1.0), step(0.6, a)), smoothstep(0.17 + 0.1 * a, 0.02, length(f - 0.22 - 0.56 * vec2(a, b))) * s * s * step(few, k)); }
vec3 film(float x) { return 0.5 + 0.5 * cos(6.2832 * (vec3(0.0, 0.33, 0.67) + x)); }   // 肥皂泡的彩虹色`,
`void main() {
  vec2 as = vec2(uA, 1.0), p = (q - uC) * as, uo = uC + (q - uC) / uZo, un = 0.5 + (q - 0.5) * uLn, of = vec2(0.0); float r = length(p), hole = 0.0, d = 9.0, ca = 0.0; vec3 glow = vec3(0.0), O, col; vec2 nm = vec2(0.0);
  if (uS >= 0.0) {
    float nr = texture2D(tNear, uo).r * uNk;   // 站在洞前面的东西（下面 NEAR 那两趟先算好）
    vec2 s = p * 2.3 + uSd, w = vec2(vn(s * 1.2 + uT * 0.4), vn(s * 1.2 + 19.7 - uT * 0.35)) - 0.5;
    float nz = fb(s + w * 1.7), cr = abs(vn(s * 5.0 + w * 3.5 + uT * 0.6) - 0.5) * 2.0;
    float e = r + min(1.0, r * 3.4) * (mix(0.46, 0.82, smoothstep(0.36, 0.88, uR)) * (nz - 0.5) + 0.05 * cr) + 0.40 * nr - uR;   // 这一点还差多少才被吃掉（负的＝已经是新地方）
    vec2 g = vec2(dFdx(e), dFdy(e)); float gl = length(g); d = mix(e / clamp(gl * uH, 0.7, 6.0), e * 0.8, smoothstep(0.02, 0.09, abs(e))); nm = mix(g / max(gl, 1e-6), p / max(r, 1e-4), smoothstep(0.015, 0.06, abs(e)));   // 换成「离洞边几成画面高」，边才会一样粗
    hole = 1.0 - smoothstep(-0.0011, 0.0011, d);
    float ou = exp(-max(d, 0.0) / 0.05), hot = 0.55 + 0.9 * vn(s * 3.1 - uT * 1.3), ad = abs(d), late = 1.0 - smoothstep(0.75, 1.02, uS / ${TEAR.toFixed(2)});
    of = -nm / as * 0.055 * ou * ou; ca = ou;
    glow += vec3(1.0, 0.94, 1.0) * 11.0 * exp(-d * d / (3.0e-5 * hot)) + vec3(1.0, 0.3, 0.86) * 2.6 * hot * exp(-ad / 0.0125) + vec3(0.62, 0.26, 1.0) * 0.8 * exp(-ad / 0.04);
    glow += film(d * 13.0 + nz * 1.6) * 0.62 * smoothstep(0.004, 0.022, d) * exp(-max(d, 0.0) / 0.034);   // 洞外面一圈彩虹：像很厚的玻璃
    vec4 a = dust(p + w * 0.06, 150.0, uT, 0.35), b = dust(p - vec2(0.0, uT * 0.05) + w * 0.1, 66.0, uT, 0.62);
    glow += a.rgb * a.a * 7.0 * exp(-abs(d - 0.012) / 0.036) + b.rgb * b.a * 9.0 * exp(-abs(d - 0.02) / 0.065);
    glow += vec3(1.0, 0.78, 1.0) * 1.7 * exp(-r * r / 0.016) * exp(-uS / 0.04);   // 撕开的那一下：白光一闪
    glow *= mix(0.35, 1.0, late);
  }
  // ---- 旧画面：慢慢往前推；洞边像隔着厚玻璃，红绿蓝错开一点 ----
  if (ca > 0.01) O = vec3(texture2D(tOld, uo + of * 0.72).r, texture2D(tOld, uo + of).g, texture2D(tOld, uo + of * 1.34).b); else O = texture2D(tOld, uo).rgb;
  O *= uKo * (1.0 - uDim * (0.18 + 0.4 * smoothstep(0.15, 1.05, r))) * (1.0 - 0.45 * exp(-max(d, 0.0) / 0.09));
  col = O;
  // ---- 泡泡还没鼓起来：中间先亮起一点光（这时候在背后画要去的地方）----
  if (uG > 0.0) glow += (vec3(1.0, 0.92, 1.0) * 6.0 * exp(-r * r / 0.00012) + vec3(0.85, 0.42, 1.0) * 0.9 * exp(-r / 0.03)) * uG * (0.85 + 0.15 * sin(uT * 23.0));
  // ---- 泡泡：里面是要去的地方（像一颗鱼眼镜头缩得小小的），边上一圈彩虹，左上角一点反光 ----
  if (uBk > 0.0) {
    float an = atan(p.y, p.x), wb = uB * (1.0 + uWb * (0.075 * sin(an * 2.0 + uT * 11.0) + 0.035 * sin(an * 3.0 - uT * 15.0))), k = r / max(wb, 1e-4), ex = max(0.0, r - wb);
    vec3 I = col + (vec3(0.6, 0.3, 1.0) * 0.55 * exp(-ex / 0.05) + vec3(1.0, 0.45, 0.95) * 0.5 * exp(-ex / 0.014)) * uEx;
    vec4 a = dust(p + vec2(sin(uT * 1.7 + p.y * 9.0), cos(uT * 1.4 + p.x * 9.0)) * 0.012, 120.0, uT, 0.5); I += a.rgb * a.a * 3.2 * exp(-ex / 0.05) * uEx;
    if (k < 1.0) {
      float k2 = k * k, k4 = k2 * k2; I = texture2D(tNew, 0.5 + p / as * (0.34 + 0.15 * k4) / max(uB, 0.004)).rgb;
      vec3 fc = film(k2 * 1.5 + an * 0.16 + sin(an * 3.0 + uT * 2.0) * 0.12 + uT * 0.35);
      I += (fc * (1.25 * pow(k, 7.0) + 0.1 * k2) + vec3(1.0, 0.95, 1.0) * 1.5 * exp(-pow((k - 0.972) / 0.018, 2.0))) * uEx;
      vec2 n = p / wb; I += vec3(1.0) * (2.6 * exp(-dot(n - vec2(-0.5, 0.62), n - vec2(-0.5, 0.62)) / 0.006) + 0.5 * exp(-dot(n - vec2(0.42, -0.68), n - vec2(0.42, -0.68)) / 0.012)) * uEx;
    }
    col = mix(col, I, uBk);
  }
  if (hole > 0.0) { vec3 N = texture2D(tNew, un + nm / as * 0.02 * exp(min(d, 0.0) / 0.03)).rgb; N = mix(N, N * vec3(0.78, 0.6, 1.12) + vec3(0.02, 0.006, 0.04) * uEx, 0.6 * exp(min(d, 0.0) / 0.05)); col = mix(col, N, hole); }
  gl_FragColor = vec4(col + glow * uEx, 1.0);
}`].join(NL);

// ---- 谁站在洞前面（按下去的时候算一次，四分之一大）----
//   第一趟：离镜头四五米内、又比左右两边都近很多＝主角、身边的人和灯柱。只看左右，所以平平的地面不算（不会切成一条直线）
//   第二趟：糊一点再夹一次：树叶、栏杆那种细碎的不算（不然边上一粒粒白点），整块的留着
const NEAR = `varying vec2 q; uniform sampler2D tZ; uniform vec2 uPx; float Z(vec2 u) { return min(-texture2D(tZ, u).r, 400.0); }
void main() { float s = 0.0; for (int j = 0; j < 4; j++) { vec2 u = q + (vec2(float(j % 2), float(j / 2)) - 0.5) * 0.5 * uPx; float z = Z(u), m = z; for (int i = 0; i < 6; i++) m = max(m, Z(u + vec2((float(i / 2) * 0.085 + 0.055) * (i % 2 == 0 ? 1.0 : -1.0), 0.0))); s += (1.0 - smoothstep(0.35, 0.72, z / m)) * (1.0 - smoothstep(3.6, 6.0, z)); } gl_FragColor = vec4(s * 0.25); }`;
const SOFT = `varying vec2 q; uniform sampler2D tZ; uniform vec2 uPx;
void main() { float s = 0.0, n = 0.0; for (int y = -3; y <= 3; y++) for (int x = -3; x <= 3; x++) { float w = exp(-float(x * x + y * y) / 5.0); s += w * texture2D(tZ, q + vec2(float(x), float(y)) * uPx).r; n += w; } gl_FragColor = vec4(smoothstep(0.42, 0.78, s / n)); }`;

// ---- 亮粉 ----
const PV = `attribute vec4 aR; attribute float aI; varying vec4 vC; uniform vec2 uC, uSd; uniform float uA, uT, uG, uB, uBk, uS, uEx, uPs, uGo;
${TEAR_GLSL}
void main() {
  float th = aR.x * 6.2831853, al = 0.0, sz = mix(1.5, 4.2, aR.w * aR.w * aR.w); vec2 pos = vec2(0.0), dir = vec2(cos(th), sin(th));
  if (aI < 0.2) {                                                       // 绕着泡泡转、慢慢被吸进去
    float k = fract(aR.z + uT * (0.5 + 0.6 * aR.y)), a = th + uT * (0.9 + 1.8 * aR.y) + k * 1.4; pos = vec2(cos(a), sin(a) * 0.92) * (max(uB, 0.02) * (1.0 + (1.0 - k) * (1.0 - k) * (0.35 + 1.5 * aR.w)) + uG * (1.0 - k) * (0.1 + 0.2 * aR.w)); al = sin(3.14159 * k) * max(uBk, uG) * 1.1;
    if (uS >= 0.0) al = 0.0;
  } else if (uS >= 0.0) {
    bool pop = aI < 0.5; float born = pop ? aR.z * 0.05 : 0.03 + aR.z * 0.86, life = mix(0.3, pop ? 0.95 : 0.7, aR.y), age = uS - born;
    if (age > 0.0 && age < life) {
      float R0 = tearR(born) * (1.0 + 0.2 * sin(th * 2.0 + uSd.x) + 0.12 * sin(th * 5.0 + uSd.y)), v = pop ? mix(0.2, 1.5, aR.w * aR.w) : mix(-0.05, 0.55, aR.w * aR.w), go = (1.0 - exp(-age * 3.0)) / 3.0;
      pos = dir * (R0 + (v + 0.5 * R0) * go) + vec2(-dir.y, dir.x) * (aR.y - 0.5) * 0.7 * go; pos.y -= 0.16 * age * age; al = 1.0 - age / life; al *= al * smoothstep(0.0, 0.03, age) * (1.0 - smoothstep(${(TEAR * 0.78).toFixed(3)}, ${(TEAR * 0.985).toFixed(3)}, uS));   // 最后全部收干净：接回 3D 时不会一下子不见
      if (pop) sz *= 1.25;
    }
  }
  if (al <= 0.002) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 1.0; vC = vec4(0.0); return; }
  float c = fract(aR.y * 7.3 + aR.w * 3.1); vC = vec4(c < 0.45 ? vec3(1.0, 0.9, 1.0) : c < 0.75 ? vec3(1.0, 0.45, 0.95) : c < 0.92 ? vec3(0.62, 0.42, 1.0) : vec3(0.5, 0.85, 1.0), al * 5.0 * uEx);
  gl_Position = vec4((uC + pos / vec2(uA, 1.0)) * 2.0 - 1.0, 0.0, 1.0); gl_PointSize = max(1.6, sz * uPs);
}`;
const PF = 'varying vec4 vC; void main() { vec2 e = gl_PointCoord * 2.0 - 1.0; float d = dot(e, e); if (d > 1.0) discard; gl_FragColor = vec4(vC.rgb * vC.a * (exp(-d * 4.5) - 0.011), 0.0); }';

export const SEEDS = [[3.1, 7.7], [11.4, 2.9], [5.2, 13.1], [21.7, 4.4], [8.8, 19.3], [30.5, 11.2], [14.9, 27.6], [40.3, 33.1]];   // 洞撕成什么样子：挑好看的几个轮着用
export function buildPortal({ renderer: R, half = false }) {
  const U = { tOld: { value: null }, tNew: { value: null }, tNear: { value: null }, uC: { value: new THREE.Vector2(0.5, 0.5) }, uSd: { value: new THREE.Vector2(...SEEDS[0]) } }; for (const k of ['uA', 'uH', 'uT', 'uG', 'uB', 'uBk', 'uWb', 'uS', 'uR', 'uZo', 'uLn', 'uDim', 'uEx', 'uPs', 'uKo', 'uNk', 'uGo']) U[k] = { value: 0 };
  const o = { depthTest: false, depthWrite: false, toneMapped: false }, full = (fs, u) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: fs, ...o }), qm = full(FS, U), pm = new THREE.ShaderMaterial({ uniforms: U, vertexShader: PV, fragmentShader: PF, ...o, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
  const copy = full('varying vec2 q; uniform sampler2D t; void main() { gl_FragColor = texture2D(t, q); }', { t: { value: null } }), N1 = full(NEAR, { tZ: { value: null }, uPx: { value: new THREE.Vector2() } }), N2 = full(SOFT, { tZ: { value: null }, uPx: { value: new THREE.Vector2() } });
  const n = half ? 1600 : 4600, A = new Float32Array(n * 4), I = new Float32Array(n), g = new THREE.BufferGeometry(); let a = 20251225 >>> 0; const rnd = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  for (let i = 0; i < n; i++) { I[i] = i / n; for (let k = 0; k < 4; k++) A[i * 4 + k] = rnd(); } g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aR', new THREE.BufferAttribute(A, 4)); g.setAttribute('aI', new THREE.BufferAttribute(I, 1));
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), geo = new THREE.PlaneGeometry(2, 2), quad = new THREE.Mesh(geo, qm), pts = new THREE.Points(g, pm), one = new THREE.Mesh(geo, copy); quad.frustumCulled = pts.frustumCulled = one.frustumCulled = false; quad.renderOrder = 0; pts.renderOrder = 1; scene.add(quad, pts);
  const back = (x) => { const c = 1.9; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); }, sm = (p, q, x) => { const t = Math.min(1, Math.max(0, (x - p) / (q - p))); return t * t * (3 - 2 * t); };
  const fit = (t, w, h) => { if (!t) return new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false }); if (t.width !== w || t.height !== h) t.setSize(w, h); return t; }, to = (m, t) => { one.material = m; R.setRenderTarget(t); R.render(one, cam); };
  let old = null, spare = null, near1 = null, near2 = null, exOld = 1, ready = false, asked = false, turn = 0;
  return {
    scene, cam, U, get ready() { return ready; },
    // 背景编译：不挡画面；编好了先偷偷画一次。还没好以前 warp.js 用失焦那种
    warm(t) {
      if (asked) return; asked = true; const all = [copy, N1, N2]; R.setRenderTarget(t); R.compile(scene, cam); for (const m of all) { one.material = m; R.compile(one, cam); } R.setRenderTarget(null);
      const wait = () => { for (const m of [qm, pm, ...all]) { const p = R.properties.get(m).currentProgram; if (p && !p.isReady()) return setTimeout(wait, 80); } R.setRenderTarget(t); R.render(scene, cam); for (const m of all) to(m, t); R.setRenderTarget(null); ready = true; }; setTimeout(wait, 80);
    },
    // 按下去：把旧画面抄一份（out＝上一格的成品、z＝每一点离多远、ex＝那时的曝光）；live＝上一个洞还没吃完又要走：现在看到的样子就是旧画面
    take({ out, z = null, w, h, ex = 1, live = false }) {
      if (live && old) { spare = fit(spare, w, h); R.setRenderTarget(spare); R.render(scene, cam); [old, spare] = [spare, old]; U.uNk.value = 0; }
      else { old = fit(old, w, h); copy.uniforms.t.value = out; to(copy, old); U.uNk.value = z ? 1 : 0; if (z) { const a = Math.max(8, w >> 2), b = Math.max(8, h >> 2); near1 = fit(near1, a, b); near2 = fit(near2, a, b); N1.uniforms.tZ.value = z; N1.uniforms.uPx.value.set(1 / a, 1 / b); to(N1, near1); N2.uniforms.tZ.value = near1.texture; N2.uniforms.uPx.value.set(1 / a, 1 / b); to(N2, near2); U.tNear.value = near2.texture; } }
      R.setRenderTarget(null); U.tOld.value = old.texture; exOld = ex; U.uSd.value.set(...SEEDS[turn++ % SEEDS.length]);
    },
    next(t) { U.tNew.value = t; },   // 新地方画好了
    rest() { if (spare) { spare.dispose(); spare = null; } U.tNew.value = null; },
    // 摆成某一刻的样子：t＝从开始到现在几秒、g＝亮粉聚过来几成（泡泡还没鼓起来）、b＝泡泡长到几成（0～1）、ten＝绷紧几成（快撕开了）、s＝撕开几秒（还没＝-1）；w、h＝画多大；ex＝现在的曝光
    pose({ t, g = 0, b = 0, ten = 0, s = -1, w, h, ex = 1 }) {
      const op = s >= 0, x = Math.max(0, s) / TEAR, go = (Math.hypot(w / h, 1) / 2 + 0.92 - R1) / Math.pow(TEAR - HOLD, POW), d = Math.max(sm(0, 1, b), 0.45 * g);   // go：吃到最远的角落刚好用完时间
      U.uT.value = t; U.uA.value = w / h; U.uH.value = h; U.uEx.value = 1 / ex; U.uKo.value = exOld / ex; U.uPs.value = h / 1080; U.uS.value = s; U.uGo.value = go; U.uG.value = op ? 0 : g * (1 - sm(0, 0.35, b));
      U.uB.value = RB * Math.max(0, back(Math.min(1, b))) * (1 - 0.1 * ten); U.uBk.value = op ? Math.max(0, 1 - s / 0.05) : Math.min(1, b * 4); U.uWb.value = 1 - 0.8 * sm(0.4, 1, b) + 0.9 * ten; U.uR.value = op ? tearR(s, go) : 0;
      U.uDim.value = d; U.uZo.value = 1 + 0.03 * d + (op ? 0.42 * x * x : 0); U.uLn.value = 1 / (1 + 0.17 * Math.pow(1 - Math.min(1, x), 2.2)) + (0.34 / (RB * 0.9) - 0.855) * Math.exp(-Math.max(0, s) * 10);   // uLn：洞里的画面，从泡泡里那么小很快放大成整个
    },
    draw(t) { R.setRenderTarget(t); R.render(scene, cam); },
    seed(x, y) { U.uSd.value.set(x, y); },
  };
}
