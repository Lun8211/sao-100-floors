// crash.js — 王从高处砸进湖里的那一下（2026-12-25）
//   · 白水：几十根水柱往四面八方喷，每根由好几团白水串起来（几十米大的水花看起来是白的，不是一片片透明的水膜）；被空气拖慢、越变越大，再破成一丝一丝掉下来
//   · 水珠：一万颗，拉成细丝，往四面八方喷
//   · 石头：湖底的石板被砸裂、翘起来一圈；碎石飞出去
//   全部在显卡上算：每一颗只记「往哪、多快、随机数」，照真的重力和空气阻力飞；只要告诉它几秒砸下来（hit）
//   水雾（haze.js）、往外冲的水墙（wave.js）、湖面的白沫和雨点（lair.js）不在这里
//   单位＝王自己的尺寸（外面整组再放大 3 倍）；光问房间（lair.js 的 LAIR_GLSL）
//   用法：const C = buildCrash({ K（王的 uKF）, room: { glsl, U }, grav, lo })；C.hit(现在几秒, x, z)；每格 C.update(现在几秒)
import * as THREE from 'three';

const TAU = Math.PI * 2, F = (x) => { const s = String(+x.toFixed(4)); return /[.e]/.test(s) ? s : s + '.0'; };
const LIFE = 9.5;   // 砸下来以后几秒全部收掉（王自己的秒数；最后走的是翘起来的石板，慢慢沉回水里）

// 后面有东西挡着就不画、快碰到的地方慢慢淡掉（soft＝几米之内）
export const NEAR = /* glsl */`
uniform highp sampler2D tDp; uniform sampler2D tHz, tBg; uniform vec4 uDn;   // tBg＝画水以前的画面（一半大小）
float eye(float d) { return uDn.x * uDn.y / (uDn.y - d * (uDn.y - uDn.x)); }
vec2 fcd() { return gl_FragCoord.xy * (uDn.w > 0.0 ? uDn.w : 1.0); }   // 细节层用 4K 画、深度图是小张的：换算回去（uDn.w＝小张是大张的几分之几）
float spare(float soft) { float k = 1.0; if (uDn.z > 0.5) k = clamp((eye(texelFetch(tDp, ivec2(fcd()), 0).r) - eye(gl_FragCoord.z)) / soft, 0.0, 1.0); return k; }
// 镜头到这里之间那一段空气的光（雾那张图是一路算到后面的墙，这里只拿前面那一段）
vec3 behind(vec2 off) { return textureLod(tBg, clamp(fcd() / vec2(textureSize(tDp, 0)) + off, 0.002, 0.998), 0.0).rgb; }   // 透过水看到的后面：被水折歪 off
vec3 veil() { vec3 c = vec3(0.0); if (uDn.z > 0.5) c = textureLod(tHz, gl_FragCoord.xy / vec2(textureSize(tDp, 0)), 0.0).rgb * pow(clamp(eye(gl_FragCoord.z) / eye(texelFetch(tDp, ivec2(gl_FragCoord.xy), 0).r), 0.0, 1.0), 0.30); return c; }
`;

export function buildCrash({ K, room, grav = 5.66, lo = false }) {
  const U = { ...room.U, uKF: K.uKF, uCR: { value: new THREE.Vector4(-99, 0, 0, 1) } }, G = new THREE.Group(); G.name = '王砸下来的水'; G.visible = false; const O = lo ? G : new THREE.Group(); O.name = '王砸下来的白水'; O.visible = false; U.tDp = { value: null }; U.tHz = { value: null }; U.tBg = { value: null }; U.uDn = { value: new THREE.Vector4(0.1, 1000, 0, 0) };   // O＝白水和水珠：电脑上另外画（bossroom.js 的 over：场景抗锯齿做完、雾加好以后才画上去，直接画在四倍抗锯齿的大图上太慢）；tDp、uDn、tHz＝那时候要自己比远近、自己加上空气的光：场景的深度图、镜头的近和远和开了没、雾的光
    // uCR＝哪一刻砸下来、x、z、多大力
  let LIFE2 = LIFE;   // 这一次几秒收掉（没有石板的小水花很快就完）
  let sd = 7; const r = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
  const HEAD = /* glsl */`
uniform vec4 uKF, uCR;
const float GR = ${F(grav)};
// 被空气拖着飞：v0 一开始多快、k 拖得多厉害、t 飞了几秒 → 走了多远；fallY 再加上往下掉
float gone(float v0, float k, float t) { return v0 * (1.0 - exp(-k * t)) / k; }
float fallY(float v0, float k, float t) { return (v0 + GR / k) * (1.0 - exp(-k * t)) / k - GR * t / k; }
float fallV(float v0, float k, float t) { return (v0 + GR / k) * exp(-k * t) - GR / k; }
`, LIT = /* glsl */`
vec3 sunAt(vec3 P) { return lairSun(P) * (lairShade(P) * 0.75); }
// 水用的光：一片水的颜色是照它中间那一点算的，直接用窗光会变成一块金一块绿、旁边全黑，像挂着的苔藓 → 往四周多问几点抹开、颜色收淡、再垫一层房间本来的亮度，水才会整片白白蓝蓝的
vec3 wetAt(vec3 P) { vec3 c = vec3(0.0); for (int i = 0; i < 5; i++) { float a = float(i) * 2.399963; c += lairSun(P + vec3(sin(a), cos(a * 1.7) * 0.6, cos(a)) * (2.0 + 2.6 * float(i))); } c *= 0.2; c = mix(vec3(dot(c, vec3(0.3333))), c, 0.25) * vec3(0.86, 1.0, 1.14); vec3 b = lairLit0(P, vec3(0.0, 1.0, 0.0), 0.0, 1.0); return (c * 0.80 + dot(b, vec3(0.3333)) * vec3(0.74, 1.0, 1.26) * 4.2) * lairShade(P); }
vec3 wetAm(vec3 P) { vec3 b = lairLit(P, vec3(0.0, 1.0, 0.0), 0.0, 1.0); return mix(vec3(dot(b, vec3(0.3333))), b, 0.35) * vec3(0.76, 1.0, 1.24) * 3.0; }
`, END = /* glsl */`
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
  const add = (g, vs, fs, name, o = {}) => { const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: vs, fragmentShader: fs + END, ...o.mat })); m.name = name; m.renderOrder = o.order || 7; m.frustumCulled = false; (o.over ? O : G).add(m); return m; };

  // ───── 白水：一根根水柱（0 往上喷的、1 贴着水面往外冲的），每根由好几团串起来，越外面越快越细；2 是中间最浓的 ─────
  //   照亮：把整团水花当成一颗大蛋，光要穿过多厚的水才到这里 → 朝着光的那边亮、里面和背面暗，才看得出一根一根
  const jets = (n) => Array.from({ length: n }, (_, j) => [(j + 0.8 * r()) / n * TAU, r(), r(), r()]), up = jets(lo ? 11 : 34), out = jets(lo ? 10 : 28), W = [], D = [];
  for (const [a, p, q, e] of up) { const L = 11 + 18 * p ** 1.3, O = 3 + 8.5 * q, n = lo ? 6 : 9; for (let k = 0; k < n; k++) { const f = (k + 0.25 + 0.75 * r()) / n; W.push([a + (r() - 0.5) * 0.18 * (1 - 0.5 * f), L * (0.20 + 0.80 * f), O * (0.35 + 0.65 * f), 0, 2.4 + 1.1 * e, (0.40 + 0.42 * (1 - f)) * (0.8 + 0.4 * r()), (2.05 - 1.15 * f) * (0.75 + 0.5 * r()), 1.5 + 0.9 * r() + 0.3 * (1 - f)]); } }
  for (const [a, p, q, e] of out) { const O = 15 + 23 * p, n = lo ? 4 : 5; for (let k = 0; k < n; k++) { const f = (k + 0.25 + 0.75 * r()) / n; W.push([a + (r() - 0.5) * 0.16, 0.9 + (1.2 + 3.4 * q) * (0.4 + 0.6 * f), O * (0.38 + 0.62 * f), 1, 3 + 1.4 * e, 0.45 + 0.35 * r(), (1.7 - 0.7 * f) * (0.75 + 0.5 * r()), 1.0 + 0.8 * r()]); } }
  for (let k = lo ? 14 : 52; k--;) W.push([r() * TAU, 3 + 9 * r(), 0.4 + 3 * r(), 2, 0.8 + 2.4 * r(), 0.9 + 0.6 * r(), 1.4 + 1.1 * r(), 1.0 + 0.7 * r()]);
  W.sort((a, b) => (a[4] + a[2]) * Math.cos(a[0] + 0.52) - (b[4] + b[2]) * Math.cos(b[0] + 0.52));   // 出场的镜头都在大门那一边：远的先画、近的后画
  const ND = lo ? 1000 : 10000; for (let i = 0; i < ND; i++) { const f = i / ND, j = f < 0.62 ? up[Math.floor(r() * up.length)] : out[Math.floor(r() * out.length)], g = (r() + r() + r() - 1.5) * 0.16; if (f < 0.62) D.push([j[0] + g, (11 + 18 * j[1] ** 1.3) * (0.30 + 1.0 * r()), (3 + 8.5 * j[2]) * (0.4 + 1.0 * r()), 0, 2.4 + 1.4 * j[3], r(), 0.45 * r(), r()]); else if (f < 0.90) D.push([j[0] + g, 1 + 7 * r(), (15 + 23 * j[1]) * (0.55 + 0.65 * r()), 1, 3.4, r(), 0.12 * r(), r()]); else D.push([r() * TAU, 12 + 20 * r(), 1 + 6 * r(), 2, 2.6, r(), 0.12 * r(), r()]); }
  const quads = (L) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(L.flatMap((q) => q.slice(0, 4))), 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(L.flatMap((q) => q.slice(4))), 4)); g.instanceCount = L.length; return g; }, NW = W.length;
  add(quads(W), /* glsl */`
${room.glsl}
${HEAD}${LIT}
attribute vec4 iA, iB; varying vec2 vQ; varying vec4 vS; varying vec3 vP, vL, vH, vAm, vSn; varying float vY; varying vec4 vF, vG;   // vG＝这一片的横、直两个方向在画面上朝哪；vF＝隔着雾变成什么样（每团算一次）；iA：往哪个方向、往上多快、往外多快、哪一种；iB：从多远出发、一开始多大、后来多大、几秒散掉
// 光从 p 往 d 走，要穿过多厚的水花（整团当成一颗半径 R 的蛋）
float thick(vec3 p, vec3 d, vec3 R) { p /= R; d /= R; float a = dot(d, d), b = dot(p, d), q = b * b - a * (dot(p, p) - 1.0), s = sqrt(max(q, 0.0)); return q > 0.0 ? max(0.0, (s - b) / a - max(0.0, (-s - b) / a)) : 0.0; }
void main() {
  float kd = iA.w, h1 = fract(sin(dot(iA.xyz, vec3(12.99, 78.23, 37.7))) * 43758.5), h2 = fract(h1 * 57.31), t = uKF.w - uCR.x - h1 * 0.05, gs = length(modelMatrix[0].xyz), k = kd > 0.5 && kd < 1.5 ? 2.3 : 1.6, vy = iA.y * uCR.w, vr = iA.z * uCR.w, life = iB.w; bool ok = t > 0.0 && t < life; t = max(t, 0.0);
  vec2 d2 = vec2(sin(iA.x), cos(iA.x)); float R = iB.x * min(1.0, uCR.w) + gone(vr, k, t), y = 0.10 + fallY(vy, k, t), e = exp(-k * t); vec3 o = vec3(d2.x * R, max(y, 0.0), d2.y * R), v = vec3(d2.x * vr * e, fallV(vy, k, t), d2.y * vr * e); vP = (modelMatrix * vec4(o + vec3(uCR.y, 0.0, uCR.z), 1.0)).xyz;
  vec4 c = viewMatrix * vec4(vP, 1.0); vec3 dv = mat3(viewMatrix) * v; float sp = length(dv.xy), s = gs * min(1.0, 0.25 + 0.75 * uCR.w) * mix(iB.y, iB.z, 1.0 - exp(-2.2 * t)); vec2 up2 = (mat3(viewMatrix) * vec3(0.0, 1.0, 0.0)).xy, fl = dv.xy * (dot(dv.xy, up2) < 0.0 ? -1.0 : 1.0), w = normalize(fl + up2 * (3.2 * (kd > 0.5 && kd < 1.5 ? 0.25 : 1.0)) + 1e-4), n = vec2(-w.y, w.x); vG = vec4(n, w);   // 顺着飞的方向拉长；飞到最高、慢下来的时候变直的，再一条条往下垂
  vec2 ex = n * position.x * s * (0.62 + 0.22 * exp(-sp * 0.25)) + w * position.y * s * (1.25 + 0.14 * min(sp, 12.0)); c.xy += ex; vY = vP.y + dot(ex, up2) - 1.2 * exp(-t * 2.5);
  vL = normalize(mat3(viewMatrix) * -uLK); vH = normalize(mat3(viewMatrix) * vec3(0.0, 1.0, 0.0)); vL = vec3(dot(vL.xy, n), dot(vL.xy, w), vL.z); vH = vec3(dot(vH.xy, n), dot(vH.xy, w), vH.z);   // 光从哪来：换成这一片自己的方向
  vec3 eg = vec3(4.0 + gone(8.0, 1.6, t), max(2.6, fallY(20.0, 1.6, t)), 0.0); eg.z = eg.x; float den = 1.0 - 0.55 * smoothstep(0.5, 2.2, t);
  vAm = wetAm(vP) * (0.24 + 0.76 * exp(-0.16 * den * thick(o, vec3(0.0, 1.0, 0.0), eg))); vSn = wetAt(vP) * exp(-0.40 * den * thick(o, -uLK, eg)); vQ = position.xy; vS = vec4(t / life, h2 * 3.0 + h1, smoothstep(0.0, 0.05, t) * smoothstep(1.0, 0.70, t / life) * smoothstep(-0.1, 0.5, y), clamp(dot(dv.xy, up2) * 0.3, -1.0, 1.0)); { vec3 f0 = lairFog(vec3(0.0), vP, cameraPosition); vF = vec4(f0, lairFog(vec3(1.0), vP, cameraPosition).g - f0.g); }
  gl_Position = ok ? projectionMatrix * c : vec4(2.0, 2.0, 2.0, 1.0);
}`, /* glsl */`
${room.glsl}
${NEAR}
varying vec2 vQ; varying vec4 vS; varying vec3 vP, vL, vH, vAm, vSn; varying float vY; varying vec4 vF, vG;
void main() {
  float nr = spare(1.8); if (nr < 0.01) discard; vec2 q = vQ, s = vS.y * vec2(7.31, 3.17); float tp = smoothstep(-0.2, 1.0, q.y * vS.w), r = q.y * q.y + q.x * q.x / mix(1.0, 0.50, tp); if (r > 1.0 || vY < 0.02) discard;   // 前面尖、后面胖；碰到水面的地方慢慢淡掉
  vec4 a = lairN(vec2(q.x * 0.150, q.y * 0.060) + s, 0.0), b = lairN(vec2(q.x * 0.43, q.y * 0.13) - s * 1.7, 0.0); if (max(a.a, b.a) + 0.28 + 0.50 * (1.0 - r) - 0.64 - 0.58 * vS.x < 0.0) discard; vec4 c = lairN(q * vec2(1.05, 0.62) + s.yx, 0.0), f = lairN(vec2(q.x * 0.66 + (a.g - 0.5) * 0.30 + (b.g - 0.5) * 0.12, q.y * 0.085) + s * 2.3, 0.0);   // f＝顺着飞的方向一丝一丝的
  float n = mix(a.a * 0.44 + b.a * 0.34 + f.a * 0.22, a.a * 0.26 + f.a * 0.54 + c.a * 0.20, smoothstep(0.1, 0.7, vS.x)), m = n + 0.50 * (1.0 - r) - 0.44 - 0.58 * vS.x - 0.16 * tp;   // m＝这里还剩多少水：边缘先破、越久越破，破成一丝一丝和一点一点
  float al = smoothstep(0.03, 0.22, m); al = max(al, smoothstep(0.56, 0.70, c.r) * smoothstep(-0.20, 0.04, m) * 0.80) * smoothstep(0.0, 1.5, vY); if (al < 0.01) discard;
  vec3 N = normalize(vec3(q.x * 1.1, q.y * 0.5, 0.0) + vec3((a.gb - 0.5) * 2.2 + (b.gb - 0.5) * 1.9 + (f.gb - 0.5) * vec2(1.6, 0.3), 0.45 + 0.5 * sqrt(1.0 - r))); float d = clamp(dot(N, vL) * 0.70 + 0.30, 0.0, 1.0), u = dot(N, vH) * 0.5 + 0.5, cr = smoothstep(0.24, 0.66, b.r * 0.5 + f.r * 0.5);   // cr＝皱褶里比较暗
  vec3 col = vAm * (0.10 + 0.66 * u) * (0.30 + 0.90 * cr) + vSn * (0.04 + 0.60 * d * d) * (0.30 + 0.90 * cr) + vec3(0.003, 0.022, 0.040) * exp(-max(vP.y, 0.0) * 0.10) * (1.0 - vS.x);
  // 透的水：后面的东西被折歪再透过来、薄薄一点青；边缘像玻璃一样亮一条；只有一丝丝的白沫是白的（2026-12-25）
  col *= 0.92 / (1.0 + 1.15 * max(col.r, max(col.g, col.b))); float ed = smoothstep(0.34, 0.05, m), fo = smoothstep(0.50, 0.74, f.r * 0.5 + c.r * 0.5) * (0.22 + 0.60 * ed) + 0.40 * exp(-vS.x * 14.0), hi = pow(max(0.0, dot(N, normalize(vL + vec3(0.0, 0.0, 1.0)))), 26.0), F = 0.04 + 0.50 * pow(1.0 - clamp(N.z, 0.0, 1.0), 3.0);
  if (uDn.z > 0.5) { vec2 off = -(vG.xy * N.x + vG.zw * N.y) * (0.030 + 0.030 * ed); vec3 bg = behind(off * vec2(0.6, 1.0)), wt = bg * mix(vec3(0.90, 0.97, 1.0), vec3(0.62, 0.84, 0.90), smoothstep(0.05, 0.55, m)) + (vAm * 0.55 * F + vSn * hi * 1.3 + (vAm * 0.25 + vSn * 0.30) * ed * 0.55) * vF.a; gl_FragColor = vec4(mix(wt, col * vF.a + vF.rgb + veil(), clamp(fo, 0.0, 1.0) * 0.80), al * vS.z * 0.96 * nr); }
  else gl_FragColor = vec4(col * vF.a + vF.rgb, al * vS.z * (0.22 + 0.60 * clamp(fo, 0.0, 1.0)) * nr);`, '白水', { order: 7, over: true });   // 最亮也不会死白

  // ───── 水珠：0 水柱尖端甩出来的、1 贴着水面往外喷的、2 冲最高的 ─────
  add(quads(D), /* glsl */`
${room.glsl}
${HEAD}${LIT}
attribute vec4 iA, iB; varying vec2 vQ; varying vec4 vC;   // iB：从多远出发、多大、晚几秒、随机
void main() {
  float a = iA.x, kd = iA.w, t = uKF.w - uCR.x - iB.z, gs = length(modelMatrix[0].xyz), k = kd < 0.5 ? 1.0 : kd < 1.5 ? 1.25 : 1.05, vy = iA.y * uCR.w, vr = iA.z * uCR.w; bool ok = t > 0.0; t = max(t, 0.0);
  vec2 d2 = vec2(sin(a), cos(a)); float R = iB.x + gone(vr, k, t), y = fallY(vy, k, t), e = exp(-k * t); ok = ok && y > -0.02 && t < 6.0;
  vec3 p = vec3(uCR.y + d2.x * R, y, uCR.z + d2.y * R), v = vec3(d2.x * vr * e, fallV(vy, k, t), d2.y * vr * e), W = (modelMatrix * vec4(p, 1.0)).xyz; vec4 c = viewMatrix * vec4(W, 1.0); vec3 dv = mat3(viewMatrix) * v; float sp = length(dv.xy); vec2 w = dv.xy / max(sp, 1e-3), n = vec2(-w.y, w.x);
  float rr = gs * (0.0035 + 0.016 * iB.y * iB.y * iB.y), mn = max(-c.z, 1.0) * 0.00058, al = min(1.0, rr / mn); rr = max(rr, mn); float ln = min(gs * 0.010 * sp, 0.55); al *= mix(1.0, 0.45, smoothstep(0.1, 0.55, ln)) * smoothstep(3.0, 11.0, -c.z); c.xy += n * position.x * rr + w * position.y * (rr + ln);   // 太远太细的：画粗一点、淡一点，才不会闪；飞很快的：拉长但变淡；贴着镜头的不画
  vec3 V = normalize(cameraPosition - W); float mu = max(0.0, dot(-V, -uLK)); vec3 col = wetAm(W) * (0.40 + 0.5 * iB.w) + wetAt(W) * (0.14 + 0.8 * pow(mu, 4.0)); col *= 1.0 / (1.0 + 0.7 * max(col.r, max(col.g, col.b))); col += mix(vec3(0.06, 0.26, 1.0), vec3(0.12, 0.95, 1.0), iB.w) * step(0.90, iB.y) * 0.4 * exp(-t * 0.8);
  vC = vec4(lairFog(col, W, cameraPosition), al * 0.85 * smoothstep(0.0, 0.3, y + 0.02)); vQ = position.xy; gl_Position = ok ? projectionMatrix * c : vec4(2.0, 2.0, 2.0, 1.0);
}`, NEAR + 'varying vec2 vQ; varying vec4 vC; void main() { float a = vC.a * smoothstep(1.0, 0.35, dot(vQ, vQ)) * spare(0.2); if (a < 0.01) discard; gl_FragColor = vec4(vC.rgb + veil(), a);', '水珠', { order: 8, over: true });

  // ───── 石头：前面几块是翘起来的石板，后面是飞出去的碎石 ─────
  const NS = lo ? 14 : 26, NC = lo ? 24 : 80, P = [], I = [], E = lo ? 7 : 10; for (let i = 0; i < E; i++) { const a = (i / E + 0.05 * Math.sin(i * 5.1)) * TAU; for (let k = 0; k < 3; k++) P.push(Math.sin(a), 0.5 - k * 0.5, Math.cos(a)); } P.push(0, 0.5, 0, 0, -0.5, 0);
  for (let i = 0; i < E; i++) { const j = (i + 1) % E, a = i * 3, b = j * 3; I.push(E * 3, a, b, E * 3 + 1, b + 2, a + 2); for (let k = 0; k < 2; k++) I.push(a + k, a + k + 1, b + k + 1, a + k, b + k + 1, b + k); }
  const g = new THREE.InstancedBufferGeometry(), A = [], B = []; g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); for (let i = 0; i < NS + NC; i++) { const s = i < NS; A.push(s ? (i + 0.6 * r()) / NS * TAU * 2 : r() * TAU, r(), r(), s ? 0 : 1); B.push(r(), r(), r(), r()); } g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(A), 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(B), 4)); g.instanceCount = NS + NC;
  add(g, /* glsl */`
${HEAD}
attribute vec4 iA, iB; varying vec3 vP, vO; varying vec2 vR;
float edge(float k) { return fract(sin(k * 12.9898 + iB.w * 78.233 + iB.x * 37.7) * 43758.5453); }
mat3 turn(vec3 u, float a) { float c = cos(a), s = sin(a), q = 1.0 - c; return mat3(c + u.x * u.x * q, u.y * u.x * q + u.z * s, u.z * u.x * q - u.y * s, u.x * u.y * q - u.z * s, c + u.y * u.y * q, u.z * u.y * q + u.x * s, u.x * u.z * q + u.y * s, u.y * u.z * q - u.x * s, c + u.z * u.z * q); }
void main() {
  float a = iA.x, t = uKF.w - uCR.x; vec2 d2 = vec2(sin(a), cos(a)); vec3 q = position, c; bool ok = t > 0.0; { float n = floor(float(gl_VertexID) / 3.0), k = float(gl_VertexID) - n * 3.0; q.xz *= (0.80 + 0.42 * edge(n)) * (1.0 - (k > 0.5 ? 0.16 * edge(n + k * 17.0) : 0.0)); q.y += k > 0.5 && k < 1.5 ? 0.5 * edge(n + 5.0) - 0.25 : 0.0; }   /* 每一块的边都断得不一样，断面也不是直的 */ vR = vec2(iB.w, iA.w); t = max(t, 0.0);
  if (iA.w < 0.5) {   // 石板：里面那边被压下去、外面那边翘起来；最后慢慢沉回水里
    float in2 = step(6.2832, a), R = mix(2.7, 4.1, in2) + 0.7 * iA.y, u = clamp(t / (0.10 + 0.05 * iA.z), 0.0, 1.0), up = u * (2.0 - u) * (1.0 + 0.22 * exp(-5.0 * t) * sin(t * 24.0)), sink = smoothstep(5.2 + 1.6 * iB.x, 8.6 + 0.8 * iB.x, t); q *= vec3(0.62 + 0.42 * iB.y, 0.16, 0.50 + 0.36 * iB.z) * (1.0 - 0.15 * in2); vO = q;
    q = turn(vec3(d2.y, 0.0, -d2.x), -(0.30 + 0.62 * iB.w) * mix(1.0, 0.62, in2) * up) * turn(vec3(0.0, 1.0, 0.0), a + iB.x) * q; c = vec3(d2.x * R, -0.32 + (0.30 + 0.16 * iA.z) * up - 1.1 * sink, d2.y * R); ok = ok && sink < 0.999;
  } else {   // 碎石：打着转飞出去
    float vy = 4.0 + 12.5 * iA.y, vr = 3.0 + 15.0 * iA.z, y = fallY(vy, 0.18, t); if (position.y > 0.0) q.xz = q.xz * (0.35 + 0.45 * iB.z) + (iB.yw - 0.5) * 0.7; q *= (0.04 + 0.17 * iB.x * iB.x) * vec3(1.0, 1.0 + 0.6 * iB.w, 0.62 + 0.4 * iB.y); vO = q; q = turn(normalize(iB.xyz - 0.48), t * (6.0 + 14.0 * iB.y)) * q; c = vec3(d2.x * (3.0 + gone(vr, 0.18, t)), y, d2.y * (3.0 + gone(vr, 0.18, t))); ok = ok && y > -0.3;
  }
  vO *= length(modelMatrix[0].xyz); vP = (modelMatrix * vec4(vec3(uCR.y, 0.0, uCR.z) + c + q, 1.0)).xyz; gl_Position = ok ? projectionMatrix * viewMatrix * vec4(vP, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`, /* glsl */`
${room.glsl}
${LIT}
const float TS = ${lo ? '8.0' : '9.0'};   // 石头那张图有多大（2 的几次方，跟 lair.js 一样）
varying vec3 vP, vO; varying vec2 vR;
#define PICK(o) (M.y > 0.7 ? (o).xz : M.x > M.z ? (o).zy : (o).xy)
void main() {
  // 花纹照石板自己的位置取：石板翘起来、沉下去，花纹都黏在上面；上面、断面各从自己的方向贴
  vec3 p1 = dFdx(vP), p2 = dFdy(vP), o1 = dFdx(vO), o2 = dFdy(vO), N = normalize(cross(p1, p2)), E = cameraPosition - vP, V = normalize(E), M = abs(normalize(cross(o1, o2))); if (dot(N, V) < 0.0) N = -N;
  vec2 u = PICK(vO) + vR.x * 31.0, u1 = PICK(o1), u2 = PICK(o2); float top = step(0.7, M.y) * step(vR.y, 0.5), dist = length(E), fp = max(length(u1), length(u2)), ld = 0.25 * log2(max(dot(u1, u1), 1e-12) * max(dot(u2, u2), 1e-12)) + TS + uLod;
  vec4 a = lairN(u * 0.1, ld - 3.3), b = lairN(u * 0.425 + 0.37, ld - 1.2), d = lairN(u * 1.9 + 0.11, ld + 0.9); float h = a.r * 0.5 + b.r * 0.35 + d.r * 0.15;
  // 朝上那面＝原本的湖底石板（细裂缝、一滩滩青苔）；断面＝新断开的石头，粗、带一层层的纹；泡过水的下半截比较暗
  float crack = (1.0 - smoothstep(0.0, 0.012, abs(a.a - 0.5 - (vR.x - 0.5) * 0.12))) * smoothstep(0.42, 0.60, b.a) * smoothstep(0.050, 0.012, fp) * top, moss = top * smoothstep(0.50, 0.68, a.a * 0.55 + b.a * 0.5), bed = lairN(vec2(vO.y * 1.1 + a.r * 0.10, u.x * 0.05), 2.0).a;
  vec3 alb = mix(vec3(0.118, 0.110, 0.096) * (0.18 + 1.25 * d.r * (0.45 + b.r)) * (0.60 + 0.80 * bed), mix(vec3(0.125, 0.126, 0.118), vec3(0.232, 0.226, 0.206), vR.x) * (0.22 + 0.80 * h + 0.55 * d.r) * mix(1.0, 0.42, smoothstep(0.50, 0.72, a.a)), top);
  alb *= 1.0 - 0.82 * crack; alb = mix(alb, vec3(0.030, 0.047, 0.028) * (0.4 + 1.2 * b.r), moss * 0.72); alb *= mix(0.46, 1.0, smoothstep(-0.1, 1.5, vP.y + (b.a - 0.5) * 0.9));
  vec2 g = (a.gb - 0.5) * 0.9 + (b.gb - 0.5) * mix(1.9, 1.2, top) + (d.gb - 0.5) * mix(1.9, 0.9, top) * smoothstep(45.0, 8.0, dist); vec3 q1 = cross(p2, N), q2 = cross(N, p1), T = q1 * u1.x + q2 * u2.x, B = q1 * u1.y + q2 * u2.y; float iv = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20)); N = normalize(N - (T * g.x + B * g.y) * iv);
  float ao = 0.45 + 0.75 * h; vec3 s = sunAt(vP), H = normalize(V - uLK), c = alb * (lairLit(vP, N, 0.0, 1.0) * ao + s * max(0.0, dot(N, -uLK)));
  c += (s * pow(max(0.0, dot(N, H)), 46.0) * 0.42 + lairLit(vP, reflect(-V, N), 0.0, 1.0) * 0.085 * pow(1.0 - max(0.0, dot(N, V)), 3.0)) * (0.15 + 1.1 * d.r * d.r) * (1.0 - 0.6 * moss);   // 湿的石头会反光（粗的地方不亮）
  if (vR.y > 0.5) { vec3 w = alb * 2.4 + vec3(0.060, 0.058, 0.052); c = c * 1.8 + w * wetAm(vP) * (0.75 + 0.45 * N.y) * (0.6 + 0.9 * h); }   // 飞在空中的：四周都是白水，光会弹到它身上
  gl_FragColor = vec4(lairFog(c, vP, cameraPosition), 1.0);`, '砸裂的石板', { order: 1, mat: { transparent: false, depthWrite: true } });

  // 再来一份：形状和光共用，只有「哪一刻、砸在哪」是自己的（整根柱子倒进湖里也用这套，不会把王的那一份抢走）
  const twin = () => {
    const uCR = { value: new THREE.Vector4(-99, 0, 0, 1) }, copy = (g) => { const q = new THREE.Group(); q.name = g.name + '（柱子）'; q.visible = false; for (const m of g.children) { const a = m.material, u = a.uniforms; a.uniforms = {}; const b = a.clone(); a.uniforms = u; b.uniforms = { ...u, uCR }; b.name = a.name; const o = m.clone(false); o.material = b; o.name = m.name + '（柱子）'; q.add(o); } return q; }, g2 = copy(G), o2 = lo ? g2 : copy(O); let life = LIFE;
    return { group: g2, over: lo ? null : o2, uCR, get on() { return g2.visible || o2.visible; }, hit(t, x, z, p = 1, rock = true) { uCR.value.set(t, x, z, p); g2.visible = rock || lo; o2.visible = true; life = rock ? LIFE : 3.4; }, off() { g2.visible = o2.visible = false; }, update(t) { if ((g2.visible || o2.visible) && (t - uCR.value.x > life || t < uCR.value.x)) g2.visible = o2.visible = false; } };
  };
  return { twin, group: G, over: lo ? null : O, U, tris: NW * 2 + ND * 2 + (NS + NC) * I.length / 3, hit(t, x, z, p = 1, rock = true) { U.uCR.value.set(t, x, z, p); G.visible = rock || lo; O.visible = true; LIFE2 = p > 1 ? LIFE : rock ? LIFE : 3.4; }, off() { G.visible = O.visible = false; }, update(t) { if ((G.visible || O.visible) && t - U.uCR.value.x > LIFE2) G.visible = O.visible = false; } };
}
