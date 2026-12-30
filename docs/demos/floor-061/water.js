// 海（2026-12-24 整个重做的第二版）
//   做法（给以后的人）：
//   ① 真的浪：三组浪（长浪 50～8 米、中浪 8～1.5 米、细浪 1.5～0.2 米），一共一百多道，每一道照自己的长短走自己的速度。
//      显卡每一格画面把它们加起来，画成三对可以无缝拼接的贴图：一张是「水面往上、往旁边推多少」（tD），一张是「斜多少」（tS）。只算一次绘制。
//      水面的网格跟着镜头走（近的密、远的疏），照 tD 真的隆起来；浪尖会往前挤，所以尖尖的、浪谷宽宽的
//   ② 白沫：浪尖挤得太紧的地方翻白，留在水面上几秒慢慢散（tD0 的透明那格，上一格画面留下来的）；样子是一张泡泡围成的蕾丝图
//   ③ 拍岸：开网页时算好每个地方离岸几米。浪照水深变慢，一道道推向岸边，变高、翻白、冲上沙滩，再退回去；沙子湿一圈、会反光
//   ④ 水深：把真正的地形从正上方拍成高度图（整层一张、主岛和广场各一张细的），水边跟看得到的地形完全对得上
//   ⑤ 颜色：光走进水里，红的最先被吃掉 → 浅处看得到沙石、往外是亮的蓝绿，再往外变深；浪尖逆着光会透亮
//   ⑥ 倒影：照反射角的公式（菲涅耳），站低像镜子、往下看比较透；水面越皱倒影越往下拉长（灯火变成一条条）
//   船要跟着浪摇：wave(x, z, 水深, 船长) 用同一批浪在处理器上算
import * as THREE from 'three';
import { SAND_U, SAND_LIGHT } from './sand.js';

const rngW = (s) => () => { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const DEEP = -27, TAU = Math.PI * 2;   // DEEP＝湖底高度（没有地形的地方）
const FULL = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

// 各时段（颜色照看到的样子写，three.js 自己换算）：scat＝深水自己的颜色、skyH / skyZ＝没有真倒影时用的天空（贴地平线 / 高处）、sun＝光路的颜色和多亮、
//   sea＝三组浪各多大（1＝原本）、surf＝[拍岸的浪多高, 几秒一波, 白沫几成, 冲上沙滩几米]、white＝浪尖翻白几成、foam＝白沫颜色、bedK＝湖底多亮、sss＝浪尖透出来的光、glint＝一颗颗闪光几成
const LOOK = {
  day: { scat: '#115B7C', skyH: '#CFE1EF', skyZ: '#6F9FD2', sun: ['#FFF0D2', 2.6], sea: [1.0, 1.0, 1.0], surf: [0.38, 6.6, 1.0, 2.6], white: 1.0, foam: '#F4F7F5', bedK: 1.12, sss: ['#2FCBB6', 0.62], glint: 1.0 },
  dusk: { scat: '#2A3A48', skyH: '#F6B071', skyZ: '#83434A', sun: ['#FFA04A', 1.9], sea: [0.85, 0.86, 1.0], surf: [0.32, 6.6, 1.0, 2.4], white: 0.55, foam: '#F0C9A6', bedK: 0.7, sss: ['#C98B52', 0.4], glint: 1.0 },
  night: { scat: '#0B1C2B', skyH: '#2D3D5E', skyZ: '#131C31', sun: ['#9FB6E6', 0.3], sea: [0.58, 0.54, 0.68], surf: [0.24, 6.6, 0.9, 2.0], white: 0.25, foam: '#5C6B86', bedK: 0.5, sss: ['#1B3550', 0.2], glint: 0.8 },
};

// 三组浪：L＝贴图一格几米、a～b＝浪长从几米到几米、n＝几道、k＝平均多斜、sp＝方向散多开、q＝浪尖多尖
const SEA = [{ L: 171, a: 48, b: 8, n: 40, k: 0.062, sp: 0.6, q: 1 }, { L: 33, a: 8, b: 1.45, n: 40, k: 0.072, sp: 1.0, q: 0.8 }, { L: 6.1, a: 1.45, b: 0.22, n: 36, k: 0.085, sp: 1.6, q: 0 }];
const WIND = 0.6435, LPK = 19, S2 = 1.31, RA = [0.7986, 0.6018];   // 风往哪吹（弧度，从 +x 往 +z）、最高的浪多长、第二份浪放大几倍、转多少度（cos, sin）——两份叠起来看不出一格一格重复
function makeWaves(n0) {
  const R = rngW(6124);
  return SEA.map((S, g) => {
    const n = Math.round(S.n * n0), W = [];
    for (let i = 0; i < n; i++) {
      const lam = S.a * Math.pow(S.b / S.a, i / (n - 1)) * (0.93 + 0.14 * R()), th = WIND + (R() + R() + R() - 1.5) * S.sp * 1.1, K = S.L / lam;
      let x = Math.round(Math.cos(th) * K), z = Math.round(Math.sin(th) * K); if (!x && !z) x = 1;   // 整数＝一格里刚好走完几圈，才接得起来
      const k = (TAU * Math.hypot(x, z)) / S.L, l = TAU / k; W.push({ x, z, k, w: Math.sqrt(9.81 * k), s: (0.6 + 0.8 * R()) * (g ? 1 : Math.exp(-0.62 * (l / LPK) ** 2)), p: R() * TAU });
    }
    const nrm = S.k / Math.sqrt(W.reduce((a, w) => a + (w.s * w.s) / 2, 0)); for (const w of W) w.a = (w.s * nrm) / w.k; return W;
  });
}
// 把一组浪加起来：D＝(往 x 推, 往上, 往 z 推, 白沫)、S＝(x 方向斜多少, z 方向斜多少, 多高, 斜的平方——远处贴图糊掉时还知道这里其实多皱)
const simFS = (cnt) => { let i = 0; const st = cnt.map((n) => { const a = i; i += n; return a; }); return `precision highp float; ${cnt.map((n, b) => `layout(location = ${2 * b}) out vec4 oD${b}; layout(location = ${2 * b + 1}) out vec4 oS${b};`).join(' ')}
varying vec2 vUv; uniform vec4 uW[${i}]; uniform sampler2D tPrev; uniform vec3 uFo;
${cnt.map((n, b) => `void band${b}(out vec4 D, out vec4 S, out float fold) {
  vec3 p3 = vec3(0.0), j = vec3(0.0); vec2 s = vec2(0.0);
  for (int i = ${st[b]}; i < ${st[b] + n}; i++) { vec4 w = uW[i]; float p = 6.2831853 * dot(w.xy, vUv) + w.w, c = cos(p), n = sin(p), l = length(w.xy), k = 6.2831853 * l / ${SEA[b].L.toFixed(2)}; vec2 h = w.xy / l; p3 += w.z * vec3(-h.x * n, c, -h.y * n); s -= h * (k * w.z * n); j += vec3(h.x * h.x, h.y * h.y, h.x * h.y) * (k * w.z * c); }
  fold = j.x + j.y; j *= ${SEA[b].q.toFixed(2)}; p3.xz *= ${SEA[b].q.toFixed(2)}; float a = max(1.0 - j.x, 0.35), b = max(1.0 - j.y, 0.35), dt = max(a * b - j.z * j.z, 0.15); s = vec2(b * s.x + j.z * s.y, a * s.y + j.z * s.x) / dt;   // 浪尖被往前挤：斜度照挤过的样子算
  D = vec4(p3, 0.0); S = vec4(s, p3.y, dot(s, s));
}`).join('\n')}
void main() { float f; ${cnt.map((n, b) => `band${b}(oD${b}, oS${b}, f);${b ? '' : ' oD0.a = clamp(max(texture(tPrev, vUv).a * uFo.z, smoothstep(uFo.x, uFo.y, f)), 0.0, 1.0);'}`).join(' ')} }`; };

// 小工具：乱数、泡泡格（离最近两颗多远）、平滑噪声，都接得起来
const FN = `vec2 h2(vec2 p, float n, float k) { p = mod(p, n) + k; return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
vec4 vor(vec2 p, float n, float k) { vec2 c = floor(p), f = fract(p); float a = 9.0, b = 9.0; vec2 id = vec2(0.0); for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(float(i), float(j)), o = h2(c + g, n, k), r = g + 0.15 + 0.7 * o - f; float d = length(r); if (d < a) { b = a; a = d; id = o; } else b = min(b, d); } return vec4(a, b, id); }
float vn(vec2 p, float n, float k) { vec2 c = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(c, n, k).x, h2(c + vec2(1, 0), n, k).x, f.x), mix(h2(c + vec2(0, 1), n, k).x, h2(c + vec2(1, 1), n, k).x, f.x), f.y); }`;
// 湖底：沙、小石子、卵石（一格 9 米）；透明那格放水底光网
const BED_FS = `varying vec2 vUv;
${FN}
// 一颗卵石：转一个角度、压扁、带一点棱角、边上高低不平；回传离边多远（1＝中心、0＝边、负＝外面），q＝石头自己的座标
float peb(vec2 r, vec2 o, vec2 o2, float R, out vec2 q) {
  float a = 6.2831853 * o2.x, ca = cos(a), sa = sin(a); q = vec2(ca * r.x + sa * r.y, ca * r.y - sa * r.x) / vec2(R, R * (0.56 + 0.4 * o2.y));
  float th = atan(q.y, q.x), w = 1.0 + 0.1 * sin(th * 2.0 + o.x * 19.0) + 0.08 * sin(th * 3.0 + o.y * 31.0) + 0.035 * sin(th * 5.0 + o2.y * 47.0), e = 2.2 + 1.6 * o.y; return 1.0 - pow(pow(abs(q.x), e) + pow(abs(q.y), e), 1.0 / e) / w;
}
void main() {
  vec2 u = vUv; float n1 = vn(u * 6.0, 6.0, 1.0), n2 = vn(u * 24.0, 24.0, 5.0), n3 = vn(u * 150.0, 150.0, 9.0), n4 = vn(u * 420.0, 420.0, 13.0);
  float rip = sin(6.2831853 * (u.y * 26.0 + 0.55 * n1 * 2.0 + 0.35 * n2));
  vec3 c = mix(vec3(0.46, 0.38, 0.27), vec3(0.66, 0.57, 0.42), 0.45 * n1 + 0.35 * n2 + 0.2 * n3) * (1.0 + 0.07 * rip) * (0.92 + 0.16 * n4);
  for (int k = 0; k < 4; k++) {
    float big = float(k), n = k == 0 ? 118.0 : k == 1 ? 66.0 : k == 2 ? 37.0 : 15.0; vec2 p = u * n, cc = floor(p), f = fract(p); float best = 0.0, shd = 0.0; vec2 id = vec2(0.0), i2 = vec2(0.0), bq = vec2(0.0);
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j)), o = h2(cc + g, n, 20.0 + big * 7.0), o2 = h2(cc + g, n, 90.0 + big * 11.0), r = f - g - 0.5 - 0.42 * (o - 0.5), q, uc = (cc + g + 0.5) / n; float zone = smoothstep(0.34, 0.7, 0.6 * vn(uc * 6.0, 6.0, 1.0) + 0.4 * vn(uc * 24.0, 24.0, 5.0));   // 石子一片一片聚在一起；照石头中心算，才不会切掉半颗
      if (o2.y * 0.55 + zone * (k == 3 ? 0.42 : 0.62) < (k == 3 ? 0.8 : 0.44 + 0.06 * big)) continue;   // 这一格有没有石头：聚在一起的地方多、空的沙地少
      float R = (k == 3 ? 0.2 : 0.3) + 0.24 * o.x, d = peb(r, o, o2, R, q); vec2 q2; shd = max(shd, smoothstep(-0.12, 0.35, peb(r - vec2(0.05, -0.08) * (0.7 + R), o, o2, R, q2)));
      if (d > best) { best = d; id = o; i2 = o2; bq = q; }
    }
    c *= 1.0 - 0.42 * shd;   // 影子只落在背光那一边（不是整圈黑边）
    if (best > 0.0) {
      float a = 6.2831853 * i2.x; vec2 nq = bq * (0.35 + 0.65 * dot(bq, bq)), nw = vec2(cos(a) * nq.x - sin(a) * nq.y, sin(a) * nq.x + cos(a) * nq.y); float lit = clamp(0.8 + 0.42 * dot(nw, normalize(vec2(-0.5, 0.8))), 0.35, 1.3), h = fract(id.x * 7.31 + i2.y * 3.7);
      vec3 st = h < 0.34 ? vec3(0.40, 0.39, 0.37) : h < 0.55 ? vec3(0.52, 0.45, 0.35) : h < 0.72 ? vec3(0.27, 0.27, 0.28) : h < 0.86 ? vec3(0.42, 0.30, 0.22) : vec3(0.68, 0.65, 0.58);
      st *= (0.78 + 0.44 * fract(id.y * 13.7)) * (0.84 + 0.2 * n3 + 0.16 * n4) * (1.0 + 0.045 * sin(bq.x * 6.0 + bq.y * 3.0 + id.y * 40.0) * step(0.7, i2.y)) * lit; st = mix(st, c * 1.1, 0.22 * (1.0 - smoothstep(0.0, 0.3, best)));   // 边上沾一点沙
      c = mix(c, st, smoothstep(0.0, k == 3 ? 0.035 : 0.09, best));
    }
  }
  vec2 w = u + 0.035 * vec2(sin(6.2831853 * (u.y * 3.0 + u.x)), sin(6.2831853 * (u.x * 3.0 - u.y * 2.0)));
  vec4 q = vor(w * 9.0, 9.0, 70.0); float ed = q.y - q.x, ca = pow(1.0 - smoothstep(0.0, 0.42, ed), 2.4);
  gl_FragColor = vec4(sqrt(c), ca);
}`;
// 白沫的样子：大小泡泡挤在一起，泡泡之间的边是白的（蕾丝）；数字越大的地方越晚散掉
const FOAM_FS = `varying vec2 vUv; ${FN}
void main() {
  vec2 u = vUv + 0.018 * vec2(sin(6.2831853 * (vUv.y * 2.0 + 0.3)), sin(6.2831853 * (vUv.x * 3.0 + vUv.y))); float e = 0.0, w = 0.5, sm = 0.0;
  for (int k = 0; k < 4; k++) { float n = k == 0 ? 7.0 : k == 1 ? 17.0 : k == 2 ? 39.0 : 91.0; vec4 q = vor(u * n, n, 11.0 + float(k) * 17.0); e += w * (1.0 - smoothstep(0.0, 0.46, q.y - q.x)) * (0.55 + 0.9 * q.w); sm += w; w *= 0.7; }
  float big = 0.6 * vn(u * 5.0, 5.0, 3.0) + 0.4 * vn(u * 13.0, 13.0, 7.0); gl_FragColor = vec4(clamp(e / sm * 0.8 + big * 0.42 - 0.04, 0.0, 1.0), vn(u * 160.0, 160.0, 5.0), 0.0, 1.0);
}`;
const NOISE_FS = `varying vec2 vUv;
vec4 h4(vec2 p, float n) { p = mod(p, n) + 3.0; return fract(sin(vec4(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)), dot(p, vec2(419.2, 371.9)), dot(p, vec2(71.7, 157.3)))) * 43758.5453); }
vec4 vn(vec2 p, float n) { vec2 c = floor(p), f = fract(p); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0); return mix(mix(h4(c, n), h4(c + vec2(1, 0), n), f.x), mix(h4(c + vec2(0, 1), n), h4(c + vec2(1, 1), n), f.x), f.y); }
void main() { vec4 a = vec4(0.0); float w = 0.5, n = 6.0; for (int i = 0; i < 5; i++) { a += w * vn(vUv * n, n); w *= 0.55; n *= 2.0; } gl_FragColor = clamp((a / 1.055 - 0.5) * 2.1 + 0.5, 0.0, 1.0); }`;
// 每个地方离岸几米：先找出水和地的交界，再一圈一圈往外传「最近的岸在哪」（跳着传，64、32、16…格）
const SEED_FS = `varying vec2 vUv; uniform sampler2D tH; uniform vec2 uPx;
void main() { float h = texture2D(tH, vUv).r; vec2 b = vec2(99.0); for (int i = 0; i < 4; i++) { vec2 o = i == 0 ? vec2(1, 0) : i == 1 ? vec2(-1, 0) : i == 2 ? vec2(0, 1) : vec2(0, -1); float q = texture2D(tH, vUv + o * uPx).r; if ((h > 0.0) != (q > 0.0)) { o *= h / (h - q); if (dot(o, o) < dot(b, b)) b = o; } } gl_FragColor = vec4(b, 0.0, 1.0); }`;
const JUMP_FS = `varying vec2 vUv; uniform sampler2D tS; uniform vec2 uPx; uniform float uStep;
void main() { vec2 b = texture2D(tS, vUv).xy; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 o = vec2(float(i), float(j)) * uStep, u = vUv + o * uPx; if (u.x < 0.0 || u.y < 0.0 || u.x > 1.0 || u.y > 1.0) continue; vec2 c = texture2D(tS, u).xy; if (c.x > 98.5) continue; c += o; if (dot(c, c) < dot(b, b) && c.x < 98.0) b = c; } gl_FragColor = vec4(b, 0.0, 1.0); }`;
// 合成一张：(地面多高, 离石头边多近, 离岸几米——陆地上是负的, 是不是平缓的沙滩)
// 地形网格到边就没有了的地方（主岛的方框到水门外 40 米为止，那里才 10 米深）：找最近的地形，照四成的坡度继续斜下去，不要突然变 30 米
const HAS_FS = `varying vec2 vUv; uniform sampler2D tH; void main() { gl_FragColor = vec4(texture2D(tH, vUv).g > 0.5 ? vec2(0.0) : vec2(99.0), 0.0, 1.0); }`;
const FILL_FS = `varying vec2 vUv; uniform sampler2D tH, tS; uniform vec2 uPx; uniform float uTx;
void main() { vec2 h = texture2D(tH, vUv).rg, o = texture2D(tS, vUv).xy; if (h.g < 0.5 && o.x < 98.0) h.r = max(${DEEP.toFixed(1)}, texture2D(tH, vUv + o * uPx).r - 0.4 * length(o) * uTx); gl_FragColor = vec4(h, 0.0, 1.0); }`;
const DIST_FS = `varying vec2 vUv; uniform sampler2D tH, tSol, tS; uniform vec2 uPx; uniform float uTx, uHasS;
void main() {
  float h = texture2D(tH, vUv).r, s = 0.0, w = 0.0; vec2 o = texture2D(tS, vUv).xy; bool no = o.x > 98.5; vec2 q = vUv + (no ? vec2(0.0) : o) * uPx;
  if (uHasS > 0.5) { for (int j = -3; j <= 3; j++) for (int i = -3; i <= 3; i++) { float k = exp(-float(i * i + j * j) * 0.16); s += k * texture2D(tSol, vUv + vec2(float(i), float(j)) * uPx).g; w += k; } s /= w; }
  vec2 g = vec2(texture2D(tH, q + vec2(2.0, 0.0) * uPx).r - texture2D(tH, q - vec2(2.0, 0.0) * uPx).r, texture2D(tH, q + vec2(0.0, 2.0) * uPx).r - texture2D(tH, q - vec2(0.0, 2.0) * uPx).r) / (4.0 * uTx);
  gl_FragColor = vec4(h, s, (h > 0.0 ? -1.0 : 1.0) * (no ? 99.0 : length(o) * uTx), 1.0 - smoothstep(0.24, 0.46, length(g)));
}`;

// 从正上方拍地形：近的留下＝最高的；拍实心的东西（码头、广场的石头边）：只看水面以上，最低那一面朝上就表示脚下是实心
const TOP_VS = `uniform vec4 uRect; uniform float uSolid; varying float vY;
void main() { vec4 w = vec4(position, 1.0);
#ifdef USE_INSTANCING
  w = instanceMatrix * w;
#endif
  w = modelMatrix * w; vY = w.y; gl_Position = vec4((w.x - uRect.x) * uRect.z * 2.0 - 1.0, 1.0 - (w.z - uRect.y) * uRect.w * 2.0, uSolid > 0.5 ? w.y * 0.02 - 1.0 : -w.y / 2000.0, 1.0); }`;
const TOP_FS = 'uniform float uSolid; varying float vY; void main() { gl_FragColor = uSolid > 0.5 ? vec4(0.0, gl_FrontFacing ? 1.0 : 0.0, 0.0, 1.0) : vec4(clamp(vY, -30.0, 30.0), 1.0, 0.0, 1.0); }';
const COMMON = `uniform sampler2D tBed, tNoiseW, tRefl, tH0, tH1, tH2, tD0, tD1, tS0, tS1, tS2, tFoam;
uniform vec4 uR0, uR1, uR2, uSurf; uniform float uT, uReflK, uBedK, uWhite, uGlint, uNightK; uniform mat4 uReflMat;
uniform vec4 uWL[8]; uniform float uWLK, uWarm; uniform vec4 uWmD; uniform vec3 uWmC, uWmG; uniform vec3 uSea, uScat, uSkyH, uSkyZ, uSunC, uSunW, uFoamC, uBedSun, uBedSky, uSssC;
const mat2 R1 = mat2(${RA[0]}, ${RA[1]}, -${RA[1]}, ${RA[0]}); const float S2 = ${S2};
// 这里的地面多高（x）、离石头边多近（y）、离岸几米（z，陆地上是负的）、是不是平缓的沙滩（w）：广场、主岛用细的，其他地方用整层那张
vec4 ground(vec2 a) {
  vec2 u = vec2((a.x - uR2.x) * uR2.z, 1.0 - (a.y - uR2.y) * uR2.w), e = abs(u - 0.5); float m = max(e.x, e.y); vec4 r = vec4(0.0);
  if (m < 0.45) r = textureLod(tH2, u, 0.0);
  else {
    vec2 v = vec2((a.x - uR1.x) * uR1.z, 1.0 - (a.y - uR1.y) * uR1.w); e = abs(v - 0.5); float n = max(e.x, e.y);
    if (n < 0.465) r = textureLod(tH1, v, 0.0);
    else { r = textureLod(tH0, vec2((a.x - uR0.x) * uR0.z, 1.0 - (a.y - uR0.y) * uR0.w), 0.0); if (n < 0.497) r = mix(textureLod(tH1, v, 0.0), r, smoothstep(0.465, 0.497, n)); }   // 两张图的交界慢慢换
    if (m < 0.497) r = mix(textureLod(tH2, u, 0.0), r, smoothstep(0.45, 0.497, m));
  }
  return r;   // 只有一个出口（中间提早 return 的话，显卡编译器会警告「可能没给值」）
}
float shelt(vec4 g) { return mix(0.12, 1.0, smoothstep(0.5, 6.5, -g.x)) * (1.0 - 0.5 * g.y); }   // 岸边、码头边浪比较小
// ---- 拍岸的浪：浅的地方浪走得慢，所以越靠岸一道道越密；同一道浪从远到近是同一个编号，每一道大小不同 ----
float surfN(vec2 a) { return textureLod(tNoiseW, a / 211.0, 1.0).r * 1.9 + textureLod(tNoiseW, a / 47.0, 1.0).g * 0.24; }   // 一道浪不是一条直线，有的地方先到
float surfR(float id) { return 0.42 + 0.58 * fract(sin(id * 12.9898 + 4.1) * 43758.5453); }
float surfP(float f) { return f < 0.3 ? smoothstep(0.08, 0.3, f) : exp(-(f - 0.3) * 4.6); }   // 前面陡、后面缓；0.3＝浪头
vec4 surf(float sd, float b, float nz) {   // x 多高、y 往外一米斜多少、z 白沫、w 浪走到哪（0～1）
  float q = sqrt(max(sd, 0.0) + 0.3), ph = (uT + 2.02 * q) / uSurf.y + nz + 0.3, id = floor(ph), f = ph - id, am = surfR(id), A = uSurf.x * am * mix(0.22, 1.0, b) * smoothstep(38.0, 9.0, sd) * smoothstep(-0.2, 2.0, sd);
  float br = smoothstep(8.5, 3.0, sd / (0.5 + 0.8 * am)), fo = br * max(smoothstep(0.17, 0.26, f) * (1.0 - smoothstep(0.33, 0.45, f)), step(0.3, f) * exp(-(f - 0.3) * 3.3) * 0.74);
  return vec4(A * surfP(f), A * (surfP(min(f + 0.015, 1.0)) - surfP(max(f - 0.015, 0.0))) / 0.03 * 1.01 / (q * uSurf.y), fo * mix(0.3, 1.0, b) * uSurf.z, f);
}
vec3 swash(float nz) { float ph = (uT + 1.106) / uSurf.y + nz + 0.3, id = floor(ph), g = ph - id - 0.3, am = surfR(id); return vec3(uSurf.w * am * smoothstep(-0.03, 0.17, g) * (1.0 - smoothstep(0.19, 0.68, g)), g, am); }   // 水冲上沙滩几米、浪头到了多久、这一道多大
vec3 skyAt(vec3 R) { float s = max(dot(normalize(vec3(R.x, max(R.y, 0.0) * 0.6, R.z)), uSunW), 0.0); return mix(uSkyH, uSkyZ, pow(clamp(R.y, 0.0, 1.0), 0.55)) + uSunC * (0.05 * pow(s, 6.0) + 0.1 * pow(s, 40.0)); }
`;
// 水面往哪推：两份叠（第二份转 37 度、放大 1.31 倍）。c＝网格一格几米：太密的浪网格画不出来，用糊过的那级，免得锯齿
const DISP = `
float gustV(vec2 a) { vec2 wa = vec2(0.8 * a.x + 0.6 * a.y, -0.6 * a.x + 0.8 * a.y); vec4 n0 = textureLod(tNoiseW, wa * vec2(1.0 / 2100.0, 1.0 / 900.0) - uT * vec2(0.0016, 0.0), 1.0), n1 = textureLod(tNoiseW, wa * vec2(1.0 / 420.0, 1.0 / 150.0) + 0.06 * n0.xy - uT * vec2(0.0062, 0.0004), 1.0); return smoothstep(0.22, 0.85, 0.55 * n0.r + 0.45 * n1.g); }
vec3 disp(vec2 a, float c, float sh) {
  float l0 = log2(max(c * 1.5 / (${SEA[0].L.toFixed(1)} / float(NS)), 1.0)), l1 = log2(max(c * 1.5 / (${SEA[1].L.toFixed(1)} / float(NS)), 1.0));
  vec3 p = textureLod(tD0, a / ${SEA[0].L.toFixed(1)}, l0).xyz, q = textureLod(tD0, R1 * a / (${SEA[0].L.toFixed(1)} * S2), l0).xyz * S2, o; q.xz = q.xz * R1; o = (p + q) * uSea.x;
#ifndef LITE
  if (l1 < 5.0) { p = textureLod(tD1, a / ${SEA[1].L.toFixed(1)}, l1).xyz; q = textureLod(tD1, R1 * a / (${SEA[1].L.toFixed(1)} * S2), l1).xyz * S2; q.xz = q.xz * R1; o += (p + q) * uSea.y * mix(0.5, 1.15, gustV(a)); }
#endif
  return o * 0.7071 * sh;
}`;
const WATER_VS = COMMON + DISP + `uniform vec4 uFan; uniform vec3 uFanC, uEdge; varying vec3 vP, vA;
#include <fog_pars_vertex>
void main() {
  vec2 a; float c = 1e3;
  if (uFanC.z > 0.5) {   // 跟着镜头的扇形网格：position＝(第几条, 第几圈)
    float th = uFan.x + position.x * uFan.y, r = position.y < 0.5 ? 0.0 : uFan.z * pow(uFan.w, position.y - 1.0); vec2 dr = vec2(cos(th), sin(th)), o = uFanC.xy - uEdge.xy;
    float b = dot(o, dr); r = min(r, -b + sqrt(max(b * b - dot(o, o) + uEdge.z * uEdge.z, 0.0))); a = uFanC.xy + dr * r; c = r * max(uFan.y, uFan.w - 1.0);
  } else a = (modelMatrix * vec4(position, 1.0)).xz;
  vec3 w = vec3(a.x, 0.0, a.y); float nud = 0.0;
  if (c < 26.0) {
    vec4 g = ground(a); vec3 D = disp(a, c, shelt(g)); w += D;
    if (g.z < 38.0 && uSurf.x > 0.0) {
      float k = 1.0 - smoothstep(0.7, 2.2, c), op = 1.0 - g.y; w.y += surf(g.z, g.w, surfN(a)).x * op * (1.0 - smoothstep(1.5, 5.0, c));
      float on = step(-7.5, g.z) * (1.0 - smoothstep(0.6, 1.6, g.z)) * step(0.15, g.w) * k * op, dv = 1.0 - smoothstep(-4.6, -3.0, g.z); w.y = mix(w.y, max(w.y, g.x + 0.03 - 0.4 * dv), on); nud = 0.1 * on * (1.0 - dv);   // 冲上沙滩的那层薄水：贴着沙子走
    }
  }
  vP = w; vA = vec3(a, w.y); vec4 mvPosition = viewMatrix * vec4(w, 1.0); mvPosition.xyz *= 1.0 - nud / max(length(mvPosition.xyz), 1.0); gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`;
const WATER_FS = COMMON + `varying vec3 vP, vA;
#include <fog_pars_fragment>
// 一组浪加进来：斜度 s、看不清的粗糙 v、高低 hh（L＝贴图一格几米、k＝多大）
void add(sampler2D t, vec2 p, float L, float k, inout vec2 s, inout float v, inout float hh) {
  vec4 x = texture2D(t, p / L);
#ifdef LITE
  s += k * x.xy; v += k * k * max(x.w - dot(x.xy, x.xy), 0.0); hh += k * x.z;
#else
  vec4 y = texture2D(t, R1 * p / (L * S2)); s += k * 0.7071 * (x.xy + y.xy * R1); v += 0.5 * k * k * (max(x.w - dot(x.xy, x.xy), 0.0) + max(y.w - dot(y.xy, y.xy), 0.0)); hh += k * 0.7071 * (x.z + y.z * S2);
#endif
}
vec3 mirror(vec3 R, float D, float lod, vec3 sky) {
  vec4 q = uReflMat * vec4(vP + R * D, 1.0); vec2 u = q.xy / max(q.w, 1e-3), e = abs(u - 0.5);
  vec3 c = textureLod(tRefl, clamp(u, 0.004, 0.996), lod).rgb; c *= min(1.0, 1.15 / max(max(c.r, c.g), max(c.b, 1e-3)));   // 太亮的灯收一点，留住灯的颜色
  return mix(c, sky, smoothstep(0.47, 0.62, max(e.x, e.y)) * step(0.0, q.w));
}
float h12(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
// 一颗颗闪光：水面分成小格，每格偶尔对准太阳亮一下；格子跟着远近变大，永远有两三个像素
float spark(vec2 p, float px) {
  float L = log2(max(px * 2.6, 0.03)), l0 = floor(L), fr = L - l0, o = 0.0;
  for (int i = 0; i < 2; i++) { float c = exp2(l0 + float(i)); vec2 q = p / c, id = floor(q) + 17.0 * (l0 + float(i)), f = fract(q) - 0.5; float h = h12(id), h2 = h12(id + 61.7); f += 0.3 * (vec2(h2, fract(h * 17.0)) - 0.5); o += (i == 0 ? 1.0 - fr : fr) * step(0.6, h) * pow(max(sin(uT * (1.7 + 4.0 * h2) + h * 90.0), 0.0), 14.0) * smoothstep(0.42, 0.1, length(f)); }
  return o;
}
void main() {
  vec2 a = vP.xz, b0 = vA.xy; vec3 V = cameraPosition - vP; float d = length(V); V /= d; float cv = max(V.y, 0.015); vec2 vh = V.xz / max(length(V.xz), 1e-4);
  vec4 g0 = ground(a); float dep = max(-g0.x, 0.0), fw = fwidth(g0.x) + 1e-3, sd = g0.z, fs = min(fwidth(sd), 2.0) + 1e-3, px = max(length(dFdx(b0)), length(dFdy(b0)));
  // ---- 风：顺着风向拉长的一阵阵；风过的地方细波密、颜色糊，没风的地方像镜子 ----
  vec2 wa = vec2(0.8 * a.x + 0.6 * a.y, -0.6 * a.x + 0.8 * a.y);
  vec4 n0 = texture2D(tNoiseW, wa * vec2(1.0 / 2100.0, 1.0 / 900.0) - uT * vec2(0.0016, 0.0));
  vec4 n1 = texture2D(tNoiseW, wa * vec2(1.0 / 420.0, 1.0 / 150.0) + 0.06 * n0.xy - uT * vec2(0.0062, 0.0004)), n3 = texture2D(tNoiseW, a / 9.0 - uT * vec2(0.004, 0.007));
  float gust = smoothstep(0.22, 0.85, 0.55 * n0.r + 0.45 * n1.g), calm = smoothstep(0.0, 1.6, dep);   // 岸边背风，水比较静，倒影清楚
  // ---- 三组浪 ----
  float sh = shelt(g0); vec2 s = vec2(0.0); float v = 0.0, hh = 0.0;
  add(tS0, b0, ${SEA[0].L.toFixed(1)}, uSea.x * sh, s, v, hh); add(tS1, b0, ${SEA[1].L.toFixed(1)}, uSea.y * sh * mix(0.5, 1.15, gust), s, v, hh); add(tS2, b0, ${SEA[2].L.toFixed(1)}, uSea.z * mix(0.4, 1.2, gust) * mix(0.35, 1.0, calm), s, v, hh);
  float wc = texture2D(tD0, b0 / ${SEA[0].L.toFixed(1)}).a, lace = 0.62 * texture2D(tFoam, b0 / 3.9 + 0.1 * s + 0.05 * n3.rg).r + 0.38 * texture2D(tFoam, R1 * b0 / 1.27 + 0.1 * n3.ba).r;
#ifndef LITE
  wc = max(wc, texture2D(tD0, R1 * b0 / (${SEA[0].L.toFixed(1)} * S2)).a);
#endif
  wc *= 0.8 * uWhite * smoothstep(0.35, 0.9, gust + 0.3 * n1.b) * smoothstep(3.0, 9.0, dep) * (1.0 - 0.6 * smoothstep(200.0, 900.0, d)) * (0.45 + 0.8 * n3.b);
  // ---- 拍岸的浪、冲上沙滩的水、湿沙 ----
  float sfo = 0.0, film = 0.0, wet = 0.0; vec3 w3 = vec3(0.0);
  if (sd < 38.0 && sd > -6.0 && uSurf.x > 0.0) {
    float nz = surfN(a), op = 1.0 - g0.y; vec4 sf = surf(sd, g0.w, nz) * vec4(op, op, op, 1.0); vec2 gs = vec2(ground(a + vec2(1.3, 0.0)).z, ground(a + vec2(0.0, 1.3)).z) - sd; gs /= max(length(gs), 0.4);
    s += sf.y * gs * (1.0 - smoothstep(60.0, 260.0, d)); hh += sf.x; sfo = sf.z;
    if (sd < 6.0) w3 = swash(nz);
    if (g0.w > 0.15 && sd < 3.5) {
      float jn = 0.55 * (n3.r - 0.5) + 0.22 * (lace - 0.4), e = sd + w3.x + jn, up = 1.0 - smoothstep(0.1, 0.26, w3.y); film = smoothstep(0.0, 0.03 + fs, e) * g0.w;
      sfo = max(sfo, film * max((1.0 - smoothstep(0.03, 0.34 + 0.5 * up, e)) * mix(0.42, 1.0, up), exp(-max(w3.y, 0.0) * 5.0) * 0.72 * step(-0.03, w3.y)) * smoothstep(3.5, 1.5, sd) * uSurf.z);   // 水头一圈白沫，退回去时留下一片蕾丝
      wet = smoothstep(-uSurf.w * 0.96 - 0.35, -uSurf.w * 0.7 + 0.1, sd + 1.1 * jn) * g0.w;
    }
    float sR = sd - (2.6 + 1.5 * (n1.r - 0.5)) * smoothstep(-930.0, -975.0, a.y) * (1.0 - g0.w), nR = smoothstep(-930.0, -975.0, a.y);   // 北岸
    if (g0.w < 0.85 && sd > -0.6 && sR < 6.0) {   // 岩石、墙脚：浪一到就翻起一圈白，慢慢退成蕾丝
      float hit = smoothstep(-0.05, 0.04, w3.y) * exp(-max(w3.y, 0.0) * 4.2) * w3.z, r1 = (1.0 - smoothstep(0.1, 0.45 + 1.3 * nR + 2.4 * hit, sR)) * (0.62 + 0.5 * hit), r2 = (0.62 + 0.2 * nR) * exp(-max(sR, 0.0) * 0.55) * exp(-max(w3.y, 0.0) * 2.4) * step(-0.05, w3.y); sfo = max(sfo, max(r1, r2) * (1.0 - g0.w) * op);
    }
  }
  float var = v + 0.0005 + 0.0016 * gust * uSea.z, sig = sqrt(var);
  vec3 N = normalize(vec3(-s.x, 1.0, -s.y)); float cN = clamp(dot(N, V), 0.0, 1.0);
  // ---- 反光多强：越斜着看越像镜子；水面越皱越弱 ----
  float F = 0.03 + 0.97 * pow(1.0 - max(cN, cv * 0.5), 5.0 * exp(-2.69 * sig)) / (1.0 + 22.7 * pow(sig, 1.5));
  // ---- 水里：看进去的光线折一下，走过多深就被吃掉多少 ----
  float wmK = uWarm * (1.0 - smoothstep(0.10, 0.46, cv));   // 平着看才橘红（夕阳铺在水上）；从高处往下看是深水的颜色，不然像一片红土
  vec3 col = mix(uScat, vec3(0.2384, 0.0513, 0.0137), wmK) * (0.86 + 0.3 * n0.g + 0.1 * n1.r) * (1.0 + 1.3 * dot(s, uSunW.xz)); float alpha = 1.0;
  if (dep < 18.0) {
    vec3 Td = refract(-V, normalize(vec3(-s.x * 0.6, 1.0, -s.y * 0.6)), 0.75); vec2 off = Td.xz / max(-Td.y, 0.3); float d2 = dep + max(hh, 0.0);
#ifndef LITE
    d2 = clamp(-ground(a + off * min(dep, 7.0)).x, dep * 0.4, dep * 1.8 + 0.2);
#endif
    vec2 b = a + off * d2; vec4 bt = texture2D(tBed, b / 9.0), n2 = texture2D(tNoiseW, b / 63.0); vec3 alb = bt.rgb * bt.rgb;
#ifndef LITE
    vec3 bt2 = texture2D(tBed, vec2(b.y, -b.x) / 13.0 + 0.3).rgb; alb = mix(alb, bt2 * bt2, smoothstep(0.35, 0.65, n2.r));   // 两种大小叠着用，看不出一格一格
#endif
    alb *= mix(vec3(0.42, 0.5, 0.36), vec3(1.0), smoothstep(0.16, 0.56, n2.g + 0.25 * exp(-d2)));   // 一片片深色的水草
    float ca = min(texture2D(tBed, b / 6.1 + uT * vec2(0.021, 0.013)).a, texture2D(tBed, vec2(-b.y, b.x) / 7.3 + uT * vec2(-0.017, 0.019)).a);
    vec3 lit = uBedSky + uBedSun * (0.72 + 2.6 * ca * smoothstep(0.1, 0.9, d2) * exp(-d2 * 0.16) * (1.0 - smoothstep(60.0, 260.0, d)));
    vec3 ab = vec3(0.27, 0.07, 0.074), T = exp(-ab * d2 * (1.0 + 1.0 / max(-Td.y, 0.5))) * (1.0 - smoothstep(12.0, 18.0, dep));
    col = mix(col, alb * lit * uBedK * mix(0.62, 1.0, smoothstep(0.0, 0.5, dep)), T);
    alpha = max(smoothstep(0.02, 0.34, dep), 0.38 * g0.w);
  }
  // ---- 浪尖薄，光穿得过去：逆着光看最亮，平常也透一点点 ----
  float bk = pow(max(-dot(V, normalize(vec3(uSunW.x, uSunW.y * 0.4, uSunW.z))), 0.0), 3.0), cr = max(hh, 0.0) * (0.35 + 0.65 * clamp(length(s) * 5.0, 0.0, 1.0));
  col += mix(uSssC, vec3(0.4715, 0.0725, 0.0144), wmK) * cr * (0.22 + 2.6 * bk) * (1.0 - 0.7 * F);
  // ---- 倒影：照波纹的坡度拿天空、岛、灯火；皱的地方上下拉长 ----
  float fk = smoothstep(90.0, 800.0, d), sg = sig * mix(1.0, 0.14, fk); vec2 sr = s * mix(1.0, 0.28, fk);   // 远处收拢一点：远远看，还认得出岛的影子
  float lean = sg * 0.75 * (1.0 - smoothstep(0.05, 0.6, cv)); vec3 R0 = reflect(-V, normalize(vec3(-sr.x + vh.x * lean, 1.0, -sr.y + vh.y * lean))); R0.y = abs(R0.y) + 0.002;
  vec3 sky = skyAt(R0), rc = sky; float lit = 1.0, jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;   // jit：每个像素错开一点，看不出一层一层
#ifndef LITE
  if (uReflK > 0.0) {
    float D = clamp(d * 0.45, 9.0, 700.0), lod = clamp(log2(1.0 + sg * 26.0), 0.0, 2.2), W = 0.0; rc = vec3(0.0);
    for (int i = 0; i < 5; i++) { float t = (float(i) - 2.0 + jit) * 0.62, w = exp(-t * t * 0.8); vec3 n = normalize(vec3(-sr.x + vh.x * (lean + t * sg), 1.0, -sr.y + vh.y * (lean + t * sg))), R = reflect(-V, n); R.y = abs(R.y) + 0.002; rc += w * mirror(R, D, lod, sky); W += w; }
    rc /= W; float L = dot(rc, vec3(0.2126, 0.7152, 0.0722)), Ls = dot(uSkyH, vec3(0.2126, 0.7152, 0.0722)); lit = smoothstep(0.16, 0.55, L / max(Ls, 1e-3)) * (1.0 - uNightK * smoothstep(0.85, 1.25, rc.r / max(rc.b, 1e-3)));   // 倒影里是山、是房子的地方，太阳照不到这个角度，不闪
  }
#endif
  vec3 body = col; col = mix(col, rc, F);
  if (uWarm > 0.001) { float wd = uWarm * (1.0 - smoothstep(uWmD.x, uWmD.y, dot(-vh, uSunW.xz) / max(length(uSunW.xz), 1e-4))) * (1.0 - smoothstep(0.10, 0.46, cv)); col = mix(col, uWmC * dot(col, vec3(0.2126, 0.7152, 0.0722)), 0.86 * wd); }   // 广场的黄昏：离太阳的方向越远，水越沉成暗红
  // ---- 太阳（夜里月亮）的光路：有多少小波面刚好把太阳折到眼睛里；近处散成一颗颗闪光 ----
  vec3 H = normalize(V + uSunW); vec2 hs = -H.xz / H.y - s; float vv = var * 0.5 + 0.00022, h2 = dot(hs, hs), vw = var * 1.3 + 0.0016, gl = 0.75 * exp(-h2 / (2.0 * vv)) / (6.2831853 * vv) + 0.25 * exp(-h2 / (2.0 * vw)) / (6.2831853 * vw);   // 两层：中间一颗颗亮的、外面一圈淡淡的
  float FH = 0.02 + 0.98 * pow(1.0 - max(dot(V, H), 0.0), 5.0), sp = gl * FH / (4.0 * max(cv, 0.09) * H.y * H.y * H.y * H.y); sp = sp / (1.0 + sp / 1.5) * lit;
  vec2 hw = vec2(dot(hs, vh), dot(hs, vec2(-vh.y, vh.x)) * mix(1.0, uWmD.z, uWarm)); float wide = exp(-dot(hw, hw) / 0.075) * FH / (4.0 * max(cv, 0.12)) * lit, occ = 1.0;
  if (sp > 0.004 || wide > 0.004) {   // 山、岛、城墙、迷宫区大柱子挡住太阳（月亮）的地方不闪：往太阳那边走十二步，越远边缘越柔
    float up = uSunW.y / max(length(uSunW.xz), 1e-3), t = 20.0; vec2 l2 = normalize(uSunW.xz + 1e-5), pq = vec2(1919.0, -560.0) - a;
    for (int i = 0; i < 12; i++) { if (up * t > 340.0) break; float g = ground(a + l2 * t).x; if (g > 0.5) occ *= 1.0 - smoothstep(-2.0, 12.0 + 0.05 * t, g + 12.0 * smoothstep(3.0, 7.0, g) - up * t); t *= 1.5; }
    occ *= 1.0 - step(0.0, dot(pq, l2)) * (1.0 - smoothstep(156.0, 186.0, abs(pq.x * l2.y - pq.y * l2.x)));
  }
  sp *= occ; wide *= occ; float sk = uGlint * spark(b0 + s * 0.6, px) * (1.0 - smoothstep(500.0, 1500.0, d));
  col += mix(uSunC, uWmG, 0.75 * uWarm) * (sp * (1.0 + 2.4 * sk) * (1.0 - 0.52 * uWarm) + sk * min(wide * 34.0, 1.6) * (1.0 + uWmD.w * uWarm));
  // ---- 岸边的灯：每盏一条碎碎的金光，从灯脚一直拉到眼前 ----
  if (uWLK > 0.001) for (int i = 0; i < 8; i++) {
    if (uWL[i].w <= 0.001) continue; vec3 L = uWL[i].xyz - vP; float l2 = dot(L, L), dl = sqrt(l2); L /= dl; vec3 Hl = normalize(V + L); if (Hl.y < 0.2) continue;
    vec2 q = -Hl.xz / Hl.y - s * 0.9; float v1 = var * 0.55 + 0.0005, v2 = var * 1.6 + 0.004, q2 = dot(q, q), g = 0.6 * exp(-q2 / (2.0 * v1)) / (6.2831853 * v1) + 0.4 * exp(-q2 / (2.0 * v2)) / (6.2831853 * v2);
    float Fl = 0.02 + 0.98 * pow(1.0 - max(dot(V, Hl), 0.0), 5.0), e = g * Fl / (4.0 * max(cv, 0.07) * Hl.y * Hl.y * Hl.y * Hl.y) * uWL[i].w * 3.1 / (l2 + 20.0);
    if (e > 0.002) { vec2 h2 = normalize(L.xz + 1e-5); float up = L.y / max(length(L.xz), 1e-3), t = 1.5, oc = 1.0, far2 = length(uWL[i].xz - a) - 1.2; for (int k = 0; k < 6; k++) { if (t > far2) break; float gd = ground(a + h2 * t).x; oc *= 1.0 - smoothstep(0.0, 0.6, gd - up * t); t *= 1.9; } e *= oc; }   // 码头挡住的地方没有
    e = e / (1.0 + e / 0.8); col += mix(vec3(1.0, 0.3, 0.045), vec3(1.0, 0.46, 0.12), min(e, 1.0)) * e * (1.0 + 1.6 * sk) * uWLK;
    col += vec3(0.05, 0.028, 0.012) * uWL[i].w * L.y / (l2 + 6.0) * uWLK;   // 灯下的水面淡淡亮一片
  }
  // ---- 白沫：浪尖、拍岸、石头边；碎碎的蕾丝，越散洞越大 ----
  float lap = 0.05 * sin(uT * 0.7 + 9.0 * n1.r + a.x * 0.05) + 0.05 + 0.5 * max(hh, 0.0), far = 1.0 - smoothstep(250.0, 900.0, d), stp = 1.0 - g0.w;
  float near = max(1.0 - smoothstep(0.0, 0.2 + 1.5 * fw, abs(dep - lap)), 0.38 * (1.0 - smoothstep(0.0, 0.16 + 1.5 * fw, abs(dep - 0.42 - 2.0 * lap)))) * mix(0.35, 1.0, stp), edge = smoothstep(0.1, 0.5, g0.y);
  float cov = clamp(max(max(wc, sfo), max(near * step(0.004, dep) * 0.62, edge * (0.4 + 1.5 * max(hh, 0.0) + 0.16 * sin(uT * 0.9 + 6.2831853 * n3.b))) * far), 0.0, 1.0), sf1 = smoothstep(0.02, 0.4, px), th = 1.0 - 0.86 * cov, on = smoothstep(0.0, 0.1, cov);
  float thin = smoothstep(th - 0.1, th + 0.12 + 0.2 * sf1, lace) * on, thick = smoothstep(th + 0.1, th + 0.5, lace + 0.1 * cov) * on, fine = texture2D(tFoam, b0 / 0.61 + 0.12 * n3.ba).r, fm = clamp(0.5 * thin * (0.7 + 0.5 * fine) + 0.62 * thick, 0.0, 0.97);
  vec3 fcol = uFoamC * (0.5 + 0.42 * clamp(dot(normalize(N + vec3(0.9 * (lace - 0.45), 0.0, 0.9 * (fine - 0.45))), uSunW), 0.0, 1.0)) * mix(vec3(0.82, 0.9, 0.95), vec3(1.0), thick) * (0.8 + 0.34 * fine);   // 薄的地方透出一点水色
  col = mix(col * (1.0 - 0.3 * edge * (1.0 - F)), fcol, fm);
  alpha = max(max(alpha * mix(1.0, 0.82, edge), F * smoothstep(0.0, 0.05, dep)), fm);
  if (g0.x > -0.02) {   // 岸上：只剩薄薄一层水、湿沙的反光、白沫
    float aw = 0.38 * wet, af = max(0.38, min(F * 1.25, 0.85)), k = max(film, 1.0 - smoothstep(-0.02, 0.0, g0.x)); vec3 cw = mix(vec3(0.03, 0.023, 0.014), rc, min(F * 0.9, 0.6)), cf = mix(body, rc, F);
    col = mix(mix(cw, cf, k), fcol, fm); alpha = max(mix(aw + 0.4 * wet * F, max(af, aw), k), fm * max(film, 0.0));
    if (g0.w < 0.15 || sd < -4.2) alpha = fw < 1.0 ? 0.0 : alpha;
  }
  gl_FragColor = vec4(max(col, 0.0), alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

// 船的尾浪：贴在水面上的一片（跟着浪起伏）。船尾一条慢慢散开的白沫，两边是斜着往外的一排排短浪（越远越淡、越宽），没有直线
const WAKE_VS = COMMON + DISP + `varying vec2 vM; varying float vL; varying vec2 vA;
#include <fog_pars_vertex>
void main() { mat4 M = modelMatrix * instanceMatrix; vec4 w = M * vec4(position, 1.0); vL = length(M[2].xyz); vM = vec2(position.x * length(M[0].xyz), position.z * vL); vA = w.xz; float dc = length(w.xyz - cameraPosition); if (dc < 400.0) w.xyz += disp(w.xz, max(0.7, dc * 0.02), shelt(ground(w.xz))); vec4 mvPosition = viewMatrix * w; mvPosition.xyz *= 1.0 - 0.12 / max(dc, 1.0) - 0.0012; gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`;
const WAKE_FS = `uniform sampler2D tNoiseW, tBed; uniform float uT; uniform vec3 uFoamC, uScat, uSkyH; varying vec2 vM, vA; varying float vL;
#include <fog_pars_fragment>
void main() {
  if (vL < 1.0) discard;
  float y = vM.y, x = abs(vM.x), k = y / vL, end = (1.0 - smoothstep(0.35, 1.0, k)) * smoothstep(0.0, 0.35, y);
  vec4 n = texture2D(tNoiseW, vA / 13.0), m = texture2D(tNoiseW, vA / 41.0); x += 0.7 * (m.r - 0.5) * (0.4 + k);
  float lace = texture2D(tNoiseW, vA / 3.7 + 0.05 * n.rg).g;
  float mid = exp(-pow(x / (0.42 + 0.055 * y), 2.0)) * exp(-y * 0.11);                                   // 船尾翻起来的白沫
  float arm = x - 0.55 - 0.235 * y, wd = 0.3 + 0.075 * y, env = exp(-arm * arm / (wd * wd)) * exp(-y * 0.055);   // 两边往外斜的浪
  float cr = sin((x * 0.82 + y * 0.57) * 6.2831853 / (1.15 + 0.03 * y) + 3.0 * m.g), crest = env * cr;
  float fine = texture2D(tNoiseW, vA / 1.15 + 0.2 * n.rg).a; float foam = mid * smoothstep(0.45, 1.05, 0.45 * lace + 0.55 * n.b + 0.5 * fine) * 0.85 + env * smoothstep(0.2, 1.0, cr) * smoothstep(0.35, 0.95, 0.6 * n.g + 0.4 * fine) * 0.26 * exp(-y * 0.07);
  float up = max(crest, 0.0) * 0.26, dn = max(-crest, 0.0) * 0.3, A = clamp(foam + up + dn, 0.0, 1.0);
  vec3 c = (uFoamC * foam + mix(uScat, uSkyH, 0.55) * up + uScat * 0.45 * dn) / max(A, 1e-3);
  gl_FragColor = vec4(c, A * end);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

// 一次准备好全部：half＝手机（贴图减半、少取几次样、不画真倒影）
//   rects＝[整层, 主岛, 广场]，每个 [左, 上, 宽, 长]（米）；terrain()＝全部地形网格；solids()＝站在水里的石头东西；disc＝整片湖的圆盘网格（从很高看、拍俯视照片时用）
// 提早编译的清单
export const earlyWater = (renderer, half) => { const B = Math.min(3, Math.floor(renderer.getContext().getParameter(0x8824) / 2)); return [[FULL, simFS(makeWaves(half ? 0.7 : 1).slice(0, B).map((w) => w.length)), { glslVersion: THREE.GLSL3 }], ...[FOAM_FS, BED_FS, NOISE_FS, HAS_FS, FILL_FS, SEED_FS, JUMP_FS, DIST_FS].map((q) => [FULL, q]), [TOP_VS, TOP_FS, { side: THREE.DoubleSide }]]; };
export function buildWater({ renderer, half = false, rects, terrain, solids, tRefl, disc }) {
  disc.deleteAttribute('normal'); disc.deleteAttribute('uv');   // 大圆盘和扇形网格轮流用：都只留位置，着色器才是同一份（以前第一次换时间会重编一次，卡半秒）
  const cam = new THREE.Camera(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), qs = new THREE.Scene(); quad.frustumCulled = false; qs.add(quad);
  const target = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: half ? 2 : 8, ...o });
  const draw = (sc, t, clear) => { const old = renderer.getRenderTarget(), cc = renderer.getClearColor(new THREE.Color()).clone(), ca = renderer.getClearAlpha(), ac = renderer.autoClear, sm = renderer.shadowMap.needsUpdate; renderer.shadowMap.needsUpdate = false; if (clear) renderer.setClearColor(clear, 1); renderer.autoClear = true; renderer.setRenderTarget(t); renderer.clear(); renderer.render(sc, cam); renderer.setRenderTarget(old); renderer.setClearColor(cc, ca); renderer.autoClear = ac; renderer.shadowMap.needsUpdate = sm; };
  const pass = (fs, uniforms = {}, o = {}) => { const m = new THREE.ShaderMaterial({ vertexShader: FULL, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false, ...o }); return { m, run(t, v = {}) { for (const k in v) uniforms[k].value = v[k]; quad.material = m; draw(qs, t); return t.texture; }, done() { m.dispose(); } }; };
  const bake = (fs, t, uniforms = {}) => { const p = pass(fs, uniforms), r = p.run(t); p.done(); return r; };
  const N = half ? 256 : 512, HF = THREE.HalfFloatType, NS = half ? 128 : 256;
  const WV = makeWaves(half ? 0.7 : 1), B = Math.min(3, Math.floor(renderer.getContext().getParameter(0x8824) / 2)), cnt = WV.slice(0, B).map((w) => w.length), arr = WV.slice(0, B).flat().map(() => new THREE.Vector4());   // 0x8824＝一次最多能画几张图
  const SIM = [0, 1].map(() => { const t = target(NS, NS, { count: 2 * B, type: HF, anisotropy: half ? 2 : 6 }); t.textures.forEach((x, i) => { if (i % 2 === 0) x.anisotropy = 1; }); return t; });
  const sg = SEA[0].k, simU = { uW: { value: arr }, tPrev: { value: null }, uFo: { value: new THREE.Vector3(2.5 * sg, 3.7 * sg, 0.98) } }, sim = pass(simFS(cnt), simU, { glslVersion: THREE.GLSL3 });
  const U = {
    tD0: { value: null }, tD1: { value: null }, tS0: { value: null }, tS1: { value: null }, tS2: { value: null }, tFoam: { value: bake(FOAM_FS, target(N, N)) },
    tBed: { value: bake(BED_FS, target(2 * N, 2 * N)) }, tNoiseW: { value: bake(NOISE_FS, target(N, N, { anisotropy: 2 })) },
    tRefl: { value: tRefl }, uReflMat: { value: new THREE.Matrix4() }, uReflK: { value: 0 }, uT: { value: 0 }, tH0: { value: null }, tH1: { value: null }, tH2: { value: null },
    uSea: { value: new THREE.Vector3(1, 1, 1) }, uSurf: { value: new THREE.Vector4(0.3, 6.4, 1, 2.6) }, uWhite: { value: 1 }, uGlint: { value: 1 }, uNightK: { value: 0 }, uWetR: { value: 0.42 }, uFan: { value: new THREE.Vector4() }, uFanC: { value: new THREE.Vector3() }, uEdge: { value: new THREE.Vector3(rects[0][0] + rects[0][2] / 2, rects[0][1] + rects[0][3] / 2, rects[0][2] / 2) },
    uWL: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }, uWLK: { value: 0 }, uWarm: { value: 0 }, uWmD: { value: new THREE.Vector4(0.80, 0.985, 0.42, 1.6) }, uWmC: { value: new THREE.Vector3(1.0, 0.30, 0.22) }, uWmG: { value: new THREE.Vector3(1.9, 0.98, 0.26) }, uBedK: { value: 1 }, uSssC: { value: new THREE.Color() }, uScat: { value: new THREE.Color() }, uSkyH: { value: new THREE.Color() }, uSkyZ: { value: new THREE.Color() }, uSunC: { value: new THREE.Color() }, uFoamC: { value: new THREE.Color() },
    uBedSun: { value: new THREE.Color() }, uBedSky: { value: new THREE.Color() }, uSunW: { value: new THREE.Vector3(0, 1, 0) },
  };
  rects.forEach((r, i) => { U['uR' + i] = { value: new THREE.Vector4(r[0], r[1], 1 / r[2], 1 / r[3]) }; });
  // ---- 水深图、离岸几米 ----
  const SZ = rects.map(([, , w, h], i) => { const m = [2048, 2048, 512][i] / (half ? 2 : 1), k = Math.max(w, h); return [Math.round((m * w) / k), Math.round((m * h) / k)]; });
  const HT = (size, o = {}) => target(size[0], size[1], { type: HF, format: THREE.RGFormat, generateMipmaps: false, minFilter: THREE.LinearFilter, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping, anisotropy: 1, ...o });
  const stamp = (list, rect, size, solid) => {
    const mat = new THREE.ShaderMaterial({ vertexShader: TOP_VS, fragmentShader: TOP_FS, side: THREE.DoubleSide, uniforms: { uRect: { value: new THREE.Vector4(rect[0], rect[1], 1 / rect[2], 1 / rect[3]) }, uSolid: { value: solid ? 1 : 0 } } }), sc = new THREE.Scene();
    for (const o of list) { o.updateWorldMatrix(true, false); const m = o.isInstancedMesh ? new THREE.InstancedMesh(o.geometry, mat, 1) : new THREE.Mesh(o.geometry, mat); if (o.isInstancedMesh) { m.instanceMatrix = o.instanceMatrix; m.count = o.count; } m.matrixAutoUpdate = false; m.matrix.copy(o.matrixWorld); m.frustumCulled = false; sc.add(m); }
    const t = HT(size, { depthBuffer: true }), c = new THREE.Color(); c.setRGB(solid ? 0 : DEEP, 0, 0, THREE.LinearSRGBColorSpace); draw(sc, t, c); mat.dispose(); return t;
  };
  const distOf = (h, s, size, rect) => {   // 水深图 h ＋ 石头图 s → 一张四格的
    const NR = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }, px = new THREE.Vector2(1 / size[0], 1 / size[1]), v = (x) => ({ value: x }); let a = HT(size, NR), b = HT(size, NR);
    const J = pass(JUMP_FS, { tS: v(null), uPx: v(px), uStep: v(1) }), jump = () => { for (const st of [64, 32, 16, 8, 4, 2, 1]) { J.run(b, { tS: a.texture, uStep: st }); [a, b] = [b, a]; } };
    bake(HAS_FS, a, { tH: v(h.texture) }); jump(); { const f = HT(size); bake(FILL_FS, f, { tH: v(h.texture), tS: v(a.texture), uPx: v(px), uTx: v(rect[2] / size[0]) }); h.dispose(); h = f; }
    bake(SEED_FS, a, { tH: v(h.texture), uPx: v(px) }); jump(); J.done();
    const o = HT(size, { format: THREE.RGBAFormat }); bake(DIST_FS, o, { tH: v(h.texture), tSol: v(s ? s.texture : h.texture), tS: v(a.texture), uPx: v(px), uTx: v(rect[2] / size[0]), uHasS: v(s ? 1 : 0) }); a.dispose(); b.dispose(); h.dispose(); if (s) s.dispose(); return o.texture;
  };
  let wide = null;
  function shore() {   // 水深图（第一次用到才拍）
    if (!wide) {
      const L = terrain(), S = solids ? solids() : []; wide = distOf(stamp(L, rects[0], SZ[0], false), null, SZ[0], rects[0]);
      for (const i of [1, 2]) U['tH' + i].value = distOf(stamp(L, rects[i], SZ[i], false), stamp(S, rects[i], SZ[i], true), SZ[i], rects[i]);
    }
    U.tH0.value = wide;
  }
  // ---- 水面的网格：以镜头为中心一圈圈往外、近密远疏；只画镜头看得到的那几条（转头时格子不跟着转，浪才不会抖）----
  const fan = (nc, nr) => {
    const p = new Float32Array((nc + 1) * (nr + 1) * 3), ix = new Uint32Array(nc * nr * 6); let k = 0;
    for (let j = 0; j <= nc; j++) for (let i = 0; i <= nr; i++) { const q = (j * (nr + 1) + i) * 3; p[q] = j; p[q + 1] = i; }
    for (let j = 0; j < nc; j++) for (let i = 0; i < nr; i++) { const a = j * (nr + 1) + i, b = a + nr + 1; ix[k++] = a; ix[k++] = b; ix[k++] = a + 1; ix[k++] = b; ix[k++] = b + 1; ix[k++] = a + 1; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setIndex(new THREE.BufferAttribute(ix, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); return { g, nc, nr, dth: TAU / nc };
  };
  const FANS = half ? [null, fan(120, 84)] : [fan(300, 220), fan(150, 110)], v3 = new THREE.Vector3(), fw = new THREE.Vector3(); let flat = false;
  function grid(mesh, c) {
    const h = c.position.y, E = U.uEdge.value; if (flat || h < -0.5 || h > 160 || Math.hypot(c.position.x - E.x, c.position.z - E.y) > E.z - 6) { mesh.geometry = disc; U.uFanC.value.z = 0; return; }
    c.getWorldDirection(fw); const az = Math.atan2(fw.z, fw.x); let hf = 0; v3.set(c.position.x, h - 1, c.position.z).project(c); const e = c.matrixWorld.elements;
    let full = Math.abs(fw.y) > 0.96 || (fw.y < 0 && Math.abs(v3.x) < 1.15 && Math.abs(v3.y) < 1.15);
    if (!full) for (let i = 0; i < 24; i++) { const t = ((i % 6) / 6) * 2 - 1, sd = i / 6 | 0, x = sd === 0 ? t : sd === 1 ? 1 : sd === 2 ? -t : -1, y = sd === 0 ? 1 : sd === 1 ? -t : sd === 2 ? -1 : t; v3.set(x, y, 0.5).unproject(c).sub(c.position); let q = Math.atan2(v3.z, v3.x) - az; q -= Math.round(q / TAU) * TAU; hf = Math.max(hf, Math.abs(q)); }
    if (hf > 2.6) full = true; const G = (full || h > 26 ? null : FANS[0]) || FANS[1], n = full ? G.nc : Math.min(G.nc, Math.ceil((2 * hf) / G.dth) + 3), r0 = Math.max(0.45, h * 0.3), j0 = full ? 0 : Math.floor((az - hf) / G.dth) - 1;
    mesh.geometry = G.g; G.g.setDrawRange(0, n * G.nr * 6); U.uFan.value.set(j0 * G.dth, G.dth, r0, Math.pow((2.05 * E.z) / r0, 1 / (G.nr - 1))); U.uFanC.value.set(c.position.x, c.position.z, 1);
  }
  let cur = 0, last = -1;
  function waves() {   // 把这一刻的浪画出来（一次绘制）
    const t = U.uT.value; if (t === last) return; let i = 0; for (const W of WV.slice(0, B)) for (const w of W) arr[i++].set(w.x, w.z, w.a, (w.p - w.w * t) % TAU);
    simU.uFo.value.z = Math.exp(-Math.min(0.2, Math.max(0, t - last)) / 1.9); simU.tPrev.value = SIM[cur].textures[0]; cur ^= 1; last = t; sim.run(SIM[cur]); const T = SIM[cur].textures, q = (b) => 2 * Math.min(b, B - 1);
    U.tD0.value = T[0]; U.tD1.value = T[q(1)]; U.tS0.value = T[1]; U.tS1.value = T[q(1) + 1]; U.tS2.value = T[q(2) + 1];
  }
  waves();
  const fogU = () => THREE.UniformsUtils.clone(THREE.UniformsLib.fog), DEF = { NS, ...(half ? { LITE: 1 } : {}) };
  const mat = new THREE.ShaderMaterial({ name: 'lake', uniforms: Object.assign(fogU(), U), defines: { ...DEF }, vertexShader: WATER_VS, fragmentShader: WATER_FS, transparent: true, fog: true });
  const wake = new THREE.ShaderMaterial({ name: 'wake', uniforms: Object.assign(fogU(), U), defines: { ...DEF }, vertexShader: WAKE_VS, fragmentShader: WAKE_FS, transparent: true, depthWrite: false, fog: true });
  return {
    U, mat, wake, shore, fans: FANS.filter(Boolean).map((f) => f.g),   // fans＝近处的水面网格（开网页时先传给显卡）
    tick(mesh, c, seen) { grid(mesh, c); if (seen) waves(); },   // 每一格画面：摆好网格、算这一刻的浪（看不到湖就不算）
    flat(mesh, on) { flat = on; if (on) { mesh.geometry = disc; U.uFanC.value.z = 0; } },
    // 船跟着浪：在 (x, z) 这里水面多高、往 x 和 z 各斜多少；len＝船多长（比船短很多的浪，船不会跟着动）
    wave(x, z, dep, len) {
      const t = U.uT.value, q = Math.min(1, Math.max(0, (dep - 0.5) / 6)), sh = (0.12 + 0.88 * q * q * (3 - 2 * q)) * U.uSea.value.x * 0.7071; let y = 0, sx = 0, sz = 0;
      for (let c = 0; c < 2; c++) {
        const k0 = c ? S2 : 1, px = (c ? RA[0] * x - RA[1] * z : x) / k0, pz = (c ? RA[1] * x + RA[0] * z : z) / k0; let gx = 0, gz = 0;
        for (const w of WV[0]) { const f = Math.exp(-(((w.k / k0) * len) ** 2) / 26); if (f < 0.03) continue; const p = (TAU * (w.x * px + w.z * pz)) / SEA[0].L + w.p - w.w * t, n = Math.sin(p) * f * w.a * w.k, l = Math.hypot(w.x, w.z); y += Math.cos(p) * f * w.a * k0; gx -= (w.x / l) * n; gz -= (w.z / l) * n; }
        sx += c ? RA[0] * gx + RA[1] * gz : gx; sz += c ? -RA[1] * gx + RA[0] * gz : gz;
      }
      return [y * sh, sx * sh, sz * sh];
    },
    setTime(name, T) {   // T＝map.js 的 TIMES 那一格：湖底被照多亮照太阳和天光算
      const P = LOOK[name] || LOOK.day, g = T.moon || T.glow || T.dir;
      U.uScat.value.set(P.scat); U.uSkyH.value.set(P.skyH); U.uSkyZ.value.set(P.skyZ); U.uSunC.value.set(P.sun[0]).multiplyScalar(P.sun[1]); U.uFoamC.value.set(P.foam); U.uSssC.value.set(P.sss[0]).multiplyScalar(P.sss[1]);
      U.uSea.value.set(...P.sea); U.uSurf.value.set(...P.surf); U.uWhite.value = P.white; U.uGlint.value = P.glint; U.uBedK.value = P.bedK; U.uNightK.value = name === 'night' ? 1 : 0; U.uWetR.value = name === 'night' ? 0.62 : 0.42; U.uSunW.value.set(g[0], g[1], g[2]).normalize();
      const y = T.dir[1] / Math.hypot(...T.dir); U.uBedSun.value.set(T.sun).multiplyScalar((T.sunI * y) / Math.PI); U.uBedSky.value.set(T.hs).multiplyScalar(T.hi / Math.PI);
    },
  };
}

// 岸边一圈湿沙：给地形的材质加一小段（接在它原来的后面，不改原来的）
export function wetShore(mat, U) {
  const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey;
  mat.onBeforeCompile = function (sh, r) {
    if (prev) prev.call(this, sh, r);
    Object.assign(sh.uniforms, SAND_U); sh.uniforms.uLapT = U.uT; sh.uniforms.uWetR = U.uWetR || { value: 0.42 };   // 不用贴图（地形的材质贴图格快满了），高低不齐用正弦波算
    sh.vertexShader = 'varying vec3 vWetP;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vWetP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = 'varying vec3 vWetP; uniform float uLapT, uWetR, uSndR;\n' + sh.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>' + String.fromCharCode(10) + SAND_LIGHT)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        { float wn = 0.5 + 0.28 * sin(vWetP.x * 0.31 + 1.4 * sin(vWetP.z * 0.23)) + 0.22 * sin(vWetP.z * 0.83 + 1.7 * sin(vWetP.x * 0.57)), wetK = 1.0 - smoothstep(0.1, 0.34, vWetP.y - 0.34 * wn - 0.03 * sin(uLapT * 0.7 + vWetP.x * 0.05)); diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.56, 0.54, 0.52), vec3(0.94), sndW), wetK); roughnessFactor = mix(roughnessFactor, uWetR, wetK * smoothstep(-0.05, 0.02, vWetP.y) * (1.0 - sndS)); roughnessFactor = mix(roughnessFactor, uSndR, max(sndF, 0.45 * sndW * sndS)); }`);
  };
  mat.customProgramCacheKey = function () { return (key ? key.call(this) : '') + '|wet1'; };
}
