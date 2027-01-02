// nova.js — 星湖挪移的星空球和出招前的星核：全部是大殿里真的立体东西，不是朝着镜头的贴片（2026-12-25）
//   球：每个像素从镜头射一条线（世界座标）跟球求交点 → 进球面先折一下 → 里面有无穷远的星空、三层转动的星壳、一步一步走过去的星云、球心一颗星和空间里固定方向的光芒
//   球面：玻璃（越靠边越亮、弯弯的窗光、大殿被压扁的影子）；球外面一圈把背景往外扭；碰到湖面那一圈有水沫和往外推的波纹光
//   光带：真的带子绕着球心、各自歪一个角度；每一点自己算有没有被球挡住 → 转到前面盖住球、转到后面被挡住；缩回去的时候头先进去、尾巴拖在后面
//   星屑：球里面往外射的星、光带边上甩出来的屑、碰水那一圈溅起来的水珠、星核的火丝和四面八方流进来的星，全部是真的位置
//   时间表（几秒）：0～0.10 从一点冲到 1.08 倍再弹回来，0.10～0.50 撑住，0.50～0.90 往中心塌，0.93 一颗白点一闪，1.34 结束
//   用法：const NV = buildNova({ THREE, U, shade, FADE, lo, now: () => 现在几秒 })；NV.add(x, y, z, R)＝炸开；NV.core(x, y, z, r, 几秒)＝星核；NV.off()＝收掉（NV.n、NV.A 给 starfx.js 的 off() 一起清）
//   同一时间只有一颗球、一颗星核（后面的盖掉前面的）

export function buildNova({ THREE, U, shade, FADE, lo = false, now }) {
  const { PI, sin, cos, sqrt, random, acos } = Math, TAU = PI * 2, V4 = (...a) => new THREE.Vector4(...a), rr = (a, b) => a + (b - a) * random();
  const NRAY = lo ? 9 : 12, STEP = lo ? 5 : 7, NBAND = lo ? 6 : 9, NTAIL = lo ? 3 : 6, SEG = lo ? 56 : 104, ACR = lo ? 3 : 4, NIN = lo ? 150 : 600, NFLY = lo ? 90 : 620, NFLOW = lo ? 130 : 760, NFIRE = lo ? 60 : 260, NSPL = lo ? 70 : 320;
  Object.assign(U, {
    uNA: { value: V4(0, 0, 0, 1) }, uNB: { value: V4(-999, 0, 0, 0) },   // 球：球心、半径；几秒开始、随机
    uKA: { value: V4(0, 0, 0, 1) }, uKB: { value: V4(-999, 1, 0, 0) },   // 星核：位置、多大；几秒开始、多久、随机
    uND: { value: Array.from({ length: NRAY }, () => V4(0, 1, 0, 0.5)) },   // 球心那颗星的光芒：空间里固定的方向、多长
  });

  const BALL = FADE + /* glsl */`
uniform vec4 uNA, uNB, uKA, uKB;
// 几秒 → 半径是几倍；几秒 → 塌了几成
float big(float t) { float k = clamp((t - 0.50) / 0.40, 0.0, 1.0), a = t < 0.10 ? 1.08 * sin(clamp(t / 0.10, 0.0, 1.0) * 1.5708) : 1.0 + 0.08 * exp(-(t - 0.10) * 9.0) * cos((t - 0.10) * 21.0); return a * (1.0 - k * k * (1.7 - 0.7 * k)); }
mat2 spin2(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
`, RAY = /* glsl */`
uniform vec4 uND[${NRAY}];
// 球心那颗星的光芒：视线（从 p 往 r）离每一根固定方向的光芒多近；转过去看会变短、变长
float beams(vec3 p, vec3 r, float w0, float px) {
  float s = 0.0, f = dot(p, r); for (int i = 0; i < ${NRAY}; i++) { vec3 u = uND[i].xyz; float L = uND[i].w, c = dot(u, r), q = 1.0 - c * c, a = clamp((dot(p, u) - f * c) / max(q, 0.02), 0.0, L), g = max(a * c - f, 0.0), e = max(1.0 - a / L, 0.0), w = max(w0 * (0.25 + 0.75 * e), px); vec3 v = p + r * g - u * a; s += exp(-dot(v, v) / (w * w)) * (w0 * (0.25 + 0.75 * e) / w) * e * sqrt(e) * min(1.0 / sqrt(max(q, 0.05)), 2.2) * (0.6 + 0.8 * fract(L * 91.0)); } return s; }
float grain() { return fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy) + floor(fract(uLT.x * 7.0) * 64.0) * 5.588, vec2(0.06711056, 0.00583715)))); }   // 排得很匀的细颗粒，每格换一次
`;

  // ───── 星空球 ─────
  //   画一个刚好框住球（和外面那圈扭曲）的长方形，只是为了省像素；形状全部在里面用视线算。镜头在球里面时就是整个画面
  const QUAD = new THREE.BufferGeometry(); QUAD.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); QUAD.setIndex([0, 1, 2, 0, 2, 3]);
  const BOX = /* glsl */`
float edge(float a, float p, float q) { return a < -1.54 ? -1.0 : a > 1.54 ? 1.0 : clamp(tan(a) * p - q, -1.0, 1.0); }
vec4 frame(vec3 c, float R) { vec4 b = vec4(-1.0, -1.0, 1.0, 1.0); vec2 l = vec2(length(c.xz), length(c.yz)); if (l.x > R * 1.01) { float a = atan(c.x, -c.z), w = asin(R / l.x); b.x = edge(a - w, projectionMatrix[0][0], projectionMatrix[2][0]); b.z = edge(a + w, projectionMatrix[0][0], projectionMatrix[2][0]); } if (l.y > R * 1.01) { float a = atan(c.y, -c.z), w = asin(R / l.y); b.y = edge(a - w, projectionMatrix[1][1], projectionMatrix[2][1]); b.w = edge(a + w, projectionMatrix[1][1], projectionMatrix[2][1]); } return b; }
vec3 toward(vec2 n) { return vec3((n.x + projectionMatrix[2][0]) / projectionMatrix[0][0], (n.y + projectionMatrix[2][1]) / projectionMatrix[1][1], -1.0) * mat3(viewMatrix); }
`;
  shade(QUAD, '王的星空球', BALL + BOX + /* glsl */`
varying vec3 vD; varying vec4 vS, vO;
void main() {
  float t = uLT.x - uNB.x, s = uNA.w * big(t), k = clamp((t - 0.50) / 0.40, 0.0, 1.0); bool ok = t >= 0.0 && t < 0.92 && s > uNA.w * 0.004; vec4 b = frame((viewMatrix * vec4(uNA.xyz, 1.0)).xyz, s * 1.62); vec2 n = mix(b.xy, b.zw, position.xy * 0.5 + 0.5);
  vD = toward(n); vS = vec4(s, t, k, thru(uNA.xyz)); float g = uNB.y * 6.28 + 1.5 * t + 2.6 * k * k; vO = vec4(cos(g), sin(g), cos(0.5 + 0.2 * t), sin(0.5 + 0.2 * t)); gl_Position = ok ? vec4(n, 0.0, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`, FADE + RAY + /* glsl */`
uniform vec4 uNA, uNB, uQL[3]; uniform vec3 uQC[3]; uniform highp mat4 projectionMatrix; varying vec3 vD; varying vec4 vS, vO;
vec3 turn(vec3 v) { v = vec3(v.x * vO.x - v.z * vO.y, v.y, v.x * vO.y + v.z * vO.x); return vec3(v.x * vO.z - v.y * vO.w, v.x * vO.w + v.y * vO.z, v.z); }
vec2 onto(vec3 P) { vec4 q = projectionMatrix * (viewMatrix * vec4(P, 1.0)); return q.xy / max(q.w, 0.01) * 0.5 + 0.5; }
// 某个方向上的星（六个面、一格一颗）：n＝一面几格，th＝几成有星，px＝一个像素多宽
vec3 stars(vec3 d, float n, float sd, float th, float px) {
  vec3 a = abs(d); vec2 u; float f; if (a.x >= a.y && a.x >= a.z) { u = d.yz / a.x; f = d.x > 0.0 ? 0.0 : 1.0; } else if (a.y >= a.z) { u = d.xz / a.y; f = d.y > 0.0 ? 2.0 : 3.0; } else { u = d.xy / a.z; f = d.z > 0.0 ? 4.0 : 5.0; }
  vec2 g = (u * 0.5 + 0.5) * n, ig = floor(g), fg = fract(g) - 0.5; vec3 h = h3(dot(ig, vec2(27.0, 113.0)) + f * 911.0 + sd * 77.0); float h4 = h.x * h.x * h.x * h.x, hb = h4 * h4 * h4; fg -= (h.xy - 0.5) * (0.7 - 0.4 * hb); float r0 = 0.0007 + 0.0085 * hb, r2 = max(r0, px * px * n * n * 0.16), dd = dot(fg, fg);
  return mix(vec3(1.0, 0.76, 0.92), vec3(0.50, 0.84, 1.0), step(0.86, fract(h.z * 9.0))) * ((exp(-dd / r2) * (r0 / r2) + hb * 0.10 * exp(-dd / (r2 + 0.020))) * step(th, h.z) * (0.4 + 1.6 * h.x * h.x + 3.0 * hb) * (0.65 + 0.35 * sin(uLT.x * (6.0 + 9.0 * h.y) + h.x * 50.0))); }
void main() {
  float s0 = vS.x, t = vS.y, k = vS.z, sd = uNB.y; vec3 rd = normalize(vD), o = cameraPosition - uNA.xyz; float pa = length(fwidth(rd)) * 0.7, tb = -dot(o, rd); vec3 m = o + rd * tb; float lm = length(m), b0 = lm / s0; vec3 md = m / max(lm, 0.001);
  vec4 wn = vec4(0.5), wm = wn; float we = smoothstep(0.50, 0.64, b0); if (we > 0.0) { wn = mix(wn, lairN(vec2(md.x * 0.36 + md.z * 0.23, md.y * 0.36 - md.z * 0.19) + vec2(t * 0.16, sd * 3.0), 1.5), we); wm = mix(wm, lairN(vec2(md.x * 1.05 - md.z * 0.70, md.y * 1.05 + md.z * 0.55) - vec2(sd, t * 0.30), 1.5), we); } float s = s0 * (1.0 + smoothstep(0.55, 0.95, b0) * (0.050 * (wn.a - 0.5) + 0.020 * (wm.a - 0.5))), rb = 0.10 + 1.7 * smoothstep(0.42, 0.62, wn.a * 0.45 + wm.a * 0.55);   // 半径跟着方向微微起伏；rb＝那一段边有多亮（一段亮一段暗）
  float b = lm / s, pb = max(pa * max(tb, 0.0) / s, 1e-4), hc = sqrt(max(1.0 - b * b, 0.0)) * s, t0 = tb - hc, t1 = tb + hc; bool in0 = dot(o, o) < s0 * s0;   // b＝视线离球心最近几个半径
  float ts = 1e5, tw = rd.y * cameraPosition.y < 0.0 ? -cameraPosition.y / rd.y : 1e5, st = max(t0, 0.0); vec3 fw = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]); if (uDn.z > 0.5) ts = eye(texelFetch(tDp, ivec2(gl_FragCoord.xy), 0).r) / max(dot(rd, fw), 0.05);   // ts＝看到的东西多远、tw＝水面多远
  float ed = 1.0, eo; bool hit = b < 1.0 && t1 > 0.0 && (uMir > 0.5 ? t1 > tw : (in0 || t0 < tw)) && ts > t0 - 0.01 * s; float al = 0.0, tz = tw; vec3 c = vec3(0.0), raw = vec3(0.0); bool real = uDn.z > 0.5 && textureSize(tBg, 0).x > 4;
  float cy = uNA.y / s0, rc = sqrt(max(1.0 - cy * cy, 0.0)); vec2 wv = (cameraPosition.xz + rd.xz * min(tw, 900.0) - uNA.xz) / s0; float wx = length(wv) - rc, wp = clamp(pa * tw / (s0 * max(abs(rd.y), 0.02)), 1e-4, 0.5);   // 水面上这一点离「球碰到水的那一圈」多远
  if (hit) {
    vec3 p = (o + rd * st) / s, n = p / max(length(p), 1e-3), r = rd; ${lo ? '' : 'if (!in0) r = refract(rd, n, 0.80);'} float bb = dot(p, r), pp = dot(p, p), ch = -bb + sqrt(max(bb * bb - pp + 1.0, 0.0)), tr = 1.0, px = pb * 1.15;
    // 星云：一步一步走，近的盖住远的，靠近球心的被那颗星照亮。du＝不发光的暗尘带（挡住后面的星和球心的光）、cd＝三团近处的浓云，边缘被球心照亮；tc＝走到球心以前还剩几成光
    int N = uMir > 0.5 ? 4 : ${STEP}; float dl = ch / float(N), j = 0.5 + 0.06 * (grain() - 0.5), tc = 1.0; vec3 neb = vec3(0.0);
    for (int i = 0; i < ${STEP}; i++) { if (i >= N || tr < 0.08) break; float dz = (float(i) + j) * dl; vec3 q = p + r * dz; float q2 = dot(q, q); vec3 w = turn(q); vec4 a = lairN(w.xy * 0.190 + w.z * vec2(0.071, -0.052) + sd * 5.0, 2.0), e = lairN(w.zy * 0.520 + w.x * vec2(-0.160, 0.210) + (a.gb - 0.5) * 0.30 - sd * 3.0, 2.5);
      float v = a.a * 0.56 + e.a * 0.44, ou = smoothstep(1.0, 0.72, q2), d = smoothstep(0.505, 0.60, v) * ou * 5.2, fi = exp(-sq((e.a - 0.50) / 0.030)) * smoothstep(0.42, 0.60, a.a) * smoothstep(1.0, 0.6, q2) * 2.2, li = 1.0 / (0.16 + 7.0 * q2), du = smoothstep(0.485, 0.390, a.a * 0.72 + (1.0 - e.a) * 0.28) * smoothstep(0.05, 0.30, q2) * ou * 9.0;
      vec3 b1 = w - vec3(0.50, 0.20, 0.24), b2 = w - vec3(-0.40, -0.26, 0.42), b3 = w - vec3(-0.12, 0.40, -0.52); float cg = 1.0 - min(dot(b1, b1) * 9.0, min(dot(b2, b2) * 7.0, dot(b3, b3) * 8.0)) + (e.a - 0.5) * 4.0 + (a.a - 0.5) * 2.0, cd = smoothstep(-0.10, 0.65, cg) * ou * 6.0, ce = exp(-sq((cg - 0.20) / 0.34)), al0 = d + fi + du + cd + 1e-3, x = 1.0 - exp(-al0 * dl);
      vec3 em = (d + fi) * (mix(vec3(0.16, 0.030, 0.44), vec3(0.95, 0.13, 0.40), smoothstep(0.38, 0.62, e.r)) * (0.060 + 0.56 * li) * (0.35 + 1.5 * smoothstep(0.52, 0.68, v)) + vec3(1.0, 0.42, 0.34) * (li * li * 0.022) + vec3(0.03, 0.16, 0.42) * (d * d * 0.0045)) + vec3(0.95, 0.40, 0.70) * (fi * fi * (0.05 + 0.10 * li)) + cd * (vec3(0.020, 0.005, 0.055) + mix(vec3(0.62, 0.16, 0.85), vec3(1.0, 0.50, 0.46), clamp(li * 0.55, 0.0, 1.0)) * (ce * (0.26 + 1.90 * li))) + du * vec3(0.010, 0.002, 0.018);
      neb += em * (tr * x / al0); tr *= 1.0 - x * 0.94; if (dz < -bb) tc = tr; }
    c = vec3(0.016, 0.003, 0.026) + neb;
    // 无穷远的星空（只看方向）＋三层星壳（近的那一面、远的那一面都算）
    c += stars(turn(r), 34.0, sd + 1.0, 0.40, pa * 1.2) * (1.2 * tr); ${lo ? '' : 'if (uMir < 0.5) c += stars(turn(r).zxy, 62.0, sd + 2.0, 0.35, pa * 1.2) * (0.62 * tr);'}
    for (int i = 0; i < ${lo ? 2 : 3}; i++) { if (uMir > 0.5 && i > 0) break; float fi = float(i), ro = (0.40 + 0.25 * fi) * (0.80 + 0.38 * min(t, 0.5)), D = bb * bb - pp + ro * ro; if (D > 0.0) { D = sqrt(D); vec3 A = (p + r * (-bb - D)) / ro, B = (p + r * (-bb + D)) / ro; A = i == 1 ? A.yzx : turn(A); B = i == 1 ? B.yzx : turn(B); float g = i == 0 ? 9.0 : i == 1 ? 14.0 : 19.0; if (-bb - D > 0.0) c += stars(A, g, sd + 3.0 + fi, 0.42, px / ro) * (1.5 * (in0 ? smoothstep(0.15, 0.50, -bb - D) : 1.0)); if (-bb + D > 0.0) c += stars(B, g, sd + 3.0 + fi, 0.42, px / ro) * (1.2 * tr * (in0 ? smoothstep(0.15, 0.50, -bb + D) : 1.0)); } }
    // 球心那颗星：用「视线离球心最近多远」算光晕，光芒是空间里固定的方向
    { vec3 q = p + r * max(-bb, 0.0); float d2 = dot(q, q), d = sqrt(d2), sh = 0.30 + 0.70 * tc, pl = 1.0 + 0.35 * sin(t * 36.0 + sd * 6.0) * smoothstep(0.06, 0.14, t); c += (vec3(1.0, 0.84, 0.66) * (exp(-d2 * 900.0 / pl) * 8.0 + 0.00125 / (d2 + 0.0022)) + vec3(1.0, 0.40, 0.34) * (exp(-d * 5.0) * 0.26)) * (sh * pl);
      // 从球心一波一波往外扩到球面的光（真的圆壳：视线擦着它的地方最亮，被暗尘盖住的地方就断开）
      ${lo ? 'if (false)' : 'if (uMir < 0.5)'} { vec3 qd = q / max(d, 0.001); float nb = smoothstep(0.42, 0.62, lairN(vec2(qd.x * 0.55 + qd.z * 0.37, qd.y * 0.55 - qd.z * 0.29) + sd * 2.0, 1.0).a), wv0 = 0.0; for (int i = 0; i < 3; i++) { float ro = fract(t * 2.1 + float(i) * 0.3333), z = d - ro * 0.98; wv0 += (0.55 * exp(-sq(z / (0.022 + 0.050 * ro))) + 0.40 * exp(min(z, 0.0) * 7.0) * step(z, 0.0)) * smoothstep(0.05, 0.22, ro) * (1.0 - ro) * (1.0 - ro); } c += mix(vec3(0.60, 0.26, 1.0), vec3(1.0, 0.62, 0.80), exp(-d * 2.0)) * (wv0 * (0.05 + 0.80 * nb) * sh * (1.0 - k)); }
       if (d < 0.86) c += mix(vec3(1.0, 0.46, 0.46), vec3(1.0, 0.84, 0.56), exp(-d * 2.6)) * (beams(p, r, 0.014, px * 0.9) * 1.45 * sh * pl); }
    // 球面：越靠边越亮、大殿被压扁弯过来的影子、两块弯弯的窗光
    if (!in0) { float ca = clamp(-dot(rd, n), 0.0, 1.0), f1 = 1.0 - ca, fr = f1 * f1 * f1, si = 0.35 + 0.65 * smoothstep(-0.6, 0.8, dot(n, vec3(-0.42, 0.74, 0.52))); vec3 rf = reflect(rd, n), en;
      if (real) en = behind(onto(uNA.xyz + m * ((1.0 + (1.0 - b) * 3.4) / max(b, 0.05))) - gl_FragCoord.xy / vec2(textureSize(tDp, 0))) * 1.5, en = en / (1.0 + 1.2 * max(en.r, max(en.g, en.b))); else { float ns = lairN(vec2(rf.x * 0.32 + rf.z * 0.21, rf.y * 0.30 - rf.z * 0.15) + sd, 1.5).a - 0.5; vec3 g1 = rf - vec3(-0.62, 0.42, 0.66), g2 = rf - vec3(0.80, 0.36, 0.46), g3 = rf - vec3(-0.20, 0.55, -0.80); en = mix(vec3(0.020, 0.026, 0.045), vec3(0.15, 0.14, 0.17), smoothstep(-0.2, 0.9, rf.y + ns * 0.8)) + vec3(0.55, 0.46, 0.40) * (smoothstep(-0.2, 1.0, 1.0 - dot(g1, g1) * 7.0 + ns * 3.2) * 0.75 + smoothstep(-0.2, 1.0, 1.0 - dot(g2, g2) * 9.0 + ns * 3.2) * 0.55 + smoothstep(-0.2, 1.0, 1.0 - dot(g3, g3) * 6.0 + ns * 3.2) * 0.45); }   // 手机和倒影没有背景可拿：上亮下暗，加三块被揉歪的软光斑
      vec3 sn = turn(n); float fw2 = lairN(vec2(sn.x * 0.9 + sn.z * 0.5, sn.y * 0.16) + sd * 7.0, 1.0).a, fl = smoothstep(0.42, 0.66, fw2 * 0.6 + lairN(vec2(sn.y * 0.11, sn.z * 1.7 - sn.x * 0.8) - sd * 2.0, 1.0).a * 0.4); float wl = 0.0; for (int i = 0; i < 2; i++) { vec3 L = i == 0 ? vec3(-0.52, 0.62, 0.587) : vec3(0.60, 0.50, -0.624); vec3 X = normalize(vec3(L.z, 0.0, -L.x)), Y = cross(L, X); vec2 u = vec2(dot(rf, X) / 0.17, dot(rf, Y) / 0.40); if (dot(rf, L) > 0.0) wl += smoothstep(-0.15, 0.95, 1.0 - dot(u, u) * 0.75 + (wm.a - 0.5) * 3.0 + (fw2 - 0.5) * 4.0) * (0.6 + 0.4 * clamp(u.y, -1.0, 1.0)) * (i == 0 ? 1.0 : 0.6); }
      float tk = floor(t * 17.0), el = 0.0; if (uMir < 0.5 && fract(sin(tk * 12.9 + sd * 31.0) * 437.5) > 0.58 && fl > 0.50 && f1 > 0.10) { vec4 q1 = lairN(vec2(sn.x * 0.62 + sn.z * 0.43, sn.y * 0.62 - sn.z * 0.34) + tk * 0.371 + sd, 0.0); el = exp(-sq((q1.a - 0.5) / 0.0050)) * smoothstep(0.50, 0.95, fl) * smoothstep(0.10, 0.40, f1); }   // el＝球面上窜的短电弧（一格换一次样子）
      c *= 1.0 - 0.55 * fr; c += en * (0.045 + 0.85 * fr) + vec3(1.0, 0.90, 0.97) * (wl * (0.055 + 0.40 * fr)) + vec3(0.86, 0.62, 1.0) * (el * 0.75) + mix(vec3(0.40, 0.14, 1.0), vec3(1.0, 0.72, 0.95), f1 * f1 * si) * (pow(max(f1, 0.0), 3.2) * (0.20 + 1.7 * fl) * si * (0.35 + 0.65 * rb) + fl * fl * 0.10 * f1) + vec3(1.0, 0.86, 1.0) * (exp(-sq((b - 0.988) / max(0.0022 + 0.0060 * rb, pb))) * (0.05 + 0.95 * rb * (0.4 + fl)) * si); }
    float e0, vis = uDn.z > 0.5 ? (in0 ? smoothstep(0.0, 0.7 * s, ts) : clamp((ts - st) / (0.012 * s) + 0.5, 0.0, 1.0)) : 1.0; e0 = in0 ? 1.0 : smoothstep(1.0, 1.0 - pb * 2.0, b); ed = e0; al = vis * ed * 0.985; c *= vis * ed; tz = max(st, 0.2);
  }
  eo = hit ? 1.0 - ed : 1.0;
  // 球外面一圈：背景被往外扭（像很重的东西把光拉弯），看得到球后面的墙绕出来
  if (real && eo > 0.0 && b0 < 1.42 && tb > 0.0) { float w = smoothstep(1.42, 1.05, b0), q = b0 - 0.36 * w * w / b0, on = smoothstep(1.42, 1.30, b0) * smoothstep(tb, tb + 0.35 * s0, min(ts, tw)) * eo * smoothstep(0.10, 0.22, t) * smoothstep(1.10, 1.55, length(o) / s0); if (on > 0.0) { vec2 u0 = gl_FragCoord.xy / vec2(textureSize(tDp, 0)), u1 = onto(uNA.xyz + m * (q / b0)); on *= smoothstep(tb * 0.85, tb, eye(textureLod(tDp, clamp(u1, 0.002, 0.998), 0.0).r)); vec3 P = cameraPosition + rd * min(ts, 200.0), l = vec3(0.0); for (int i = 0; i < 3; i++) if (uQL[i].w > 0.0) { vec3 L = uQL[i].xyz - P; l += uQC[i] * (0.62 / (1.0 + dot(L, L) / (uQL[i].w * uQL[i].w))); } l /= 1.0 + 0.36 * max(l.r, max(l.g, l.b)); raw = behind(u1 - u0) * (1.0 + l) * on; al += on * (1.0 - al); } }
  // 贴着球面外缘的一圈紫光（薄薄的，往外很快就没了）
  if (eo > 0.0 && tb > 0.0 && !in0) { float w = smoothstep(tb - 0.30 * s, tb - 0.05 * s, min(ts, tw)) * eo, b1 = max(b, 1.0); c += mix(vec3(0.42, 0.12, 1.0), vec3(1.0, 0.70, 0.98), exp(-(b1 - 1.0) * 40.0)) * (w * smoothstep(1.60, 1.35, b1) * (0.13 * exp(-(b1 - 1.0) * 8.0) + 0.34 * rb * exp(-(b1 - 1.0) * 46.0) + 0.95 * smoothstep(0.51, 0.70, lairN(vec2(md.x * 0.95 + md.z * 0.60, md.y * 0.95 - md.z * 0.47) + vec2(b1 * 0.40 - t * 0.75, sd * 5.0), 1.0).a) * exp(-(b1 - 1.0) * 15.0))); }
  if (uDn.z > 0.5 && b < 1.0 && !in0 && t0 > 0.0 && t0 < tw) { vec3 P = cameraPosition + rd * ts; float nz = lairN(P.xz * 0.085 + P.y * vec2(0.07, -0.05) + t * 0.10, 0.5).a * 0.5 + lairN(P.xz * 0.31 - P.y * vec2(0.11, 0.13) - t * 0.17, 1.0).a * 0.5, x = abs(ts - t0 + (nz - 0.5) * 0.10 * s0) / s0; nz = smoothstep(0.42, 0.62, nz); c += vec3(1.0, 0.80, 0.98) * ((exp(-x * 70.0) * (0.10 + 1.4 * nz) + exp(-x * 13.0) * (0.05 + 0.20 * nz)) * step(ts, t0 + 0.05 * s0)); }
  // 球照亮身边的石头和墙脚：把原来的颜色乘上紫光，离球心近的再加一点暖白
  if (real && uMir < 0.5 && al < 0.98 && ts < tw + 0.3) { float dd = length(o + rd * ts) / s0, fa = smoothstep(1.58, 0.90, dd) * smoothstep(0.0, 0.06, t) * (1.0 - 0.7 * k) * (1.0 - al); if (fa > 0.0) { vec3 L = behind(vec2(0.0)); L /= 1.0 + 3.0 * max(L.r, max(L.g, L.b)); raw += (L + 0.012) * (vec3(1.25, 0.26, 2.0) * fa + vec3(0.8, 0.45, 0.35) * (fa * smoothstep(1.15, 0.55, dd))); } }
  // 碰到水的那一圈：亮亮的水沫、往外推的细波纹
  if (uMir < 0.5 && !hit && rc > 0.05 && wx > -0.05 && tw < ts * 1.004 + 0.25) { float an = atan(wv.y, wv.x), lv = clamp(log2(wp * s0 * 60.0), 0.0, 6.0); vec4 a = lairN(wv * s0 * 0.055 + uLT.x * 0.02, lv), e = lairN(wv * s0 * 0.210 - uLT.x * 0.05, lv + 1.5); float fo = smoothstep(0.44, 0.62, a.a * 0.45 + e.a * 0.55), w = max(0.007 + 0.016 * fo, wp * 0.8), x1 = wx - 0.12 * (a.a - 0.5) - 0.07 * (e.a - 0.5), rp = 0.0; for (int i = 0; i < 4; i++) { float fi = float(i), f = fract(t * 1.25 + fi * 0.25), g = f * 0.60, q = (wx - g - (a.a - 0.5) * 0.018) / max(0.0070 + 0.016 * f, wp); rp += (exp(-q * q) - 0.45 * exp(-sq(q - 1.9))) * (0.006 / max(0.006, wp * 0.7)) * (0.30 + 1.1 * smoothstep(0.38, 0.64, a.a)) * (1.0 - f) * (0.35 + 0.65 * max(0.0, sin(an * 3.0 + fi * 2.1 + sd * 9.0) + 0.55 * sin(an * 7.0 - fi * 4.0))); }
    c += (vec3(1.0, 0.88, 0.98) * (exp(-x1 * x1 / (w * w)) * (0.12 + 2.3 * fo) + exp(-max(wx, 0.0) * 24.0) * fo * fo * 0.7) + vec3(0.74, 0.42, 1.0) * (max(rp, 0.0) * 1.35) + vec3(0.42, 0.16, 0.95) * (exp(-max(wx, 0.0) * 6.0) * (0.10 + 0.40 * e.a))) * (1.0 - k * 0.5); }
  if (al <= 0.0 && c.r + c.b + raw.r + raw.b < 0.004) discard;
  gl_FragColor = vec4(softh(c, 0.78, hueAt(cameraPosition + rd * clamp(tb, 0.0, min(ts, 300.0)))) * vS.w + raw, al); { vec4 q = projectionMatrix * (viewMatrix * vec4(cameraPosition + rd * min(tz, 500.0) * 0.996, 1.0)); gl_FragDepth = uDn.z > 0.5 ? 0.0 : clamp(q.z / q.w * 0.5 + 0.5, 0.0, 1.0); }`, 11);

  // ───── 绕着球转的光带、又长又弯的尾巴 ─────
  //   iA：转轴的两个角、从哪个角开始、绕多长；iB：离球心几倍、多宽、转多快（正负＝哪一边）、带面歪多少；iC：随机、哪一种（0 中等的带子、0.3 特别宽又透的主笔、1 细长的尾巴）、尾巴慢多少、多亮
  const ORBIT = BALL + /* glsl */`
attribute vec4 iA, iB, iC;
vec3 orbit(float s, float t, out vec3 cr) {
  float R = uNA.w, sg = sign(iB.z), tl = step(0.5, iC.y), ph = iA.y + uNB.y * 6.2832, c = clamp((t - 0.50 - (1.0 - s) * iC.z) / 0.34, 0.0, 1.0), op = t < 0.13 ? 1.12 * sin(clamp(t / 0.13, 0.0, 1.0) * 1.5708) : 1.0 + 0.12 * exp(-(t - 0.13) * 8.0) * cos((t - 0.13) * 18.0), q = max(t - 0.08, 0.0), hd = smoothstep(0.80, 1.0, s), tt = smoothstep(0.22, 0.0, s);
  vec3 k = vec3(sin(iA.x) * cos(ph), cos(iA.x), sin(iA.x) * sin(ph)), u = normalize(cross(k, vec3(0.31, 0.11, 0.94))), v = cross(k, u);
  float g = iA.z + sg * iA.w * s * smoothstep(0.0, 0.30, t) + iB.z * (t + 2.6 * q * q) + sg * 3.0 * c * c, r = R * iB.x * op * (1.0 + 0.09 * sin(g + iC.x * 40.0) + 0.030 * sin(s * 13.0 + iC.x * 90.0 + t * 5.0) + 0.013 * sin(s * 31.0 - iC.x * 33.0) + (1.0 - tl) * (0.20 * hd * hd + 0.13 * tt * tt) + tl * (1.0 - s) * (1.0 - s) * 1.15) * (1.0 - c * c * (1.5 - 0.5 * c)), f = iB.w + 0.9 * (s - 0.5) * sin(iC.x * 70.0); vec3 e = u * cos(g) + v * sin(g); cr = e * cos(f) + k * sin(f); float wg = tl * 0.075 * sin(s * 7.5 + iC.x * 60.0 + t * 4.0) + 0.018 * sin(s * 17.0 + iC.x * 21.0);
  return uNA.xyz + e * r + k * (R * (0.13 * sin(s * 3.0 + iC.x * 50.0) + wg) * op * (1.0 - c)); }
// 这一点看不看得到：视线先穿过球就看不到
float clear(vec3 P, float s, float so) { vec3 d = P - cameraPosition, o = cameraPosition - uNA.xyz; float L = length(d); d /= L; float tb = -dot(o, d), b = length(o + d * tb) / s, h = sqrt(max(1.0 - b * b, 0.0)) * s; return b > 1.0 || L < tb - h || dot(o, o) < s * s ? 1.0 : mix(1.0, 0.0, smoothstep(1.0, 1.0 - so, b) * smoothstep(0.0, 0.03 * s, L - tb + h)); }
`;
  const strip = () => { const g = new THREE.InstancedBufferGeometry(), P = [], I = []; for (let i = 0; i <= SEG; i++) for (let j = 0; j <= ACR; j++) { P.push(i / SEG, j / ACR * 2 - 1, 0); if (i < SEG && j < ACR) { const a = i * (ACR + 1) + j, b = a + ACR + 1; I.push(a, a + 1, b + 1, a, b + 1, b); } } g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); return g; };   // 横着也切几刀：带子会扭，太宽的三角形会把里面的丝画成一格一格的小波浪
  const put = (g, n, L) => { L.forEach((a, i) => g.setAttribute('i' + 'ABCD'[i], new THREE.InstancedBufferAttribute(new Float32Array(a), 4))); g.instanceCount = n; return g; };
  const NB = NBAND + NTAIL, bA = [], bB = [], bC = [], G1 = PI * (3 - sqrt(5));
  for (let i = 0; i < NB; i++) { const tl = i >= NBAND, j = tl ? i - NBAND : i, n = tl ? NTAIL : NBAND, h = (j * 0.618034 + 0.31) % 1, h2 = (j * 0.754877 + 0.17) % 1, sg = h2 < 0.36 ? -1 : 1;   // 转轴平均撒在半个球面上：从哪边看都有几条是圆的、几条是扁的
    bA.push(acos(1 - (j + 0.5) / n * 1.15), j * G1 + (tl ? 1.3 : 0), h * TAU, tl ? 1.7 + 1.5 * h2 : 2.4 + 2.6 * h2); bB.push(tl ? 1.12 + 0.35 * h : 1.14 + 0.46 * (j / n), tl ? 0.024 + 0.040 * h2 * h2 : j % 3 === 1 ? 0.23 + 0.08 * h : 0.055 + 0.120 * ((j * 0.414214 + 0.62) % 1) ** 1.6, sg * (tl ? 1.5 + 1.4 * h : 2.6 - 1.3 * (j / n) + 0.8 * h2), tl ? 0.4 : -0.3 + 1.25 * h); bC.push((h * 7.13 + h2) % 1, tl ? 1 : j % 3 === 1 ? 0.3 : 0, tl ? 0.15 : 0.12, tl ? 1.0 : 1 - 0.30 * h2); }
  shade(put(strip(), NB, [bA, bB, bC]), '王的星空球（光带）', ORBIT + /* glsl */`
varying vec4 vR, vF; varying vec3 vP, vN;
void main() {
  float t = uLT.x - uNB.x, s = position.x, tl = step(0.5, iC.y); bool ok = t >= 0.0 && t < 1.12; vec3 cr, c2, P = orbit(s, t, cr), Q = orbit(s + 0.01, t, c2); float c = clamp((t - 0.50 - (1.0 - s) * iC.z) / 0.34, 0.0, 1.0), w = uNA.w * iB.y * pow(max(sin(3.14159 * pow(max(s, 0.0), tl > 0.5 ? 1.5 : 1.15)), 0.0), 0.8) * smoothstep(0.0, 0.12, t) * (1.0 - 0.82 * c) * (0.78 + 0.26 * sin(s * 9.0 + iC.x * 50.0 + position.y * 1.3) + 0.16 * sin(s * 23.0 - iC.x * 80.0 - position.y * 2.1)); w = max(w, length(P - cameraPosition) * 0.0011 * smoothstep(0.0, 0.05, s) * smoothstep(1.0, 0.95, s));
  vN = cross(normalize(Q - P + 1e-5), cr); P += cr * (position.y * w); vP = P; vHu = hueAt(P); vR = vec4(s, position.y, iC.x, iC.y); vF = vec4(t, thru(P), iC.w * smoothstep(1.0, 0.86, c), iA.w * iB.x); gl_Position = ok ? projectionMatrix * (viewMatrix * vec4(P, 1.0)) : vec4(2.0, 2.0, 2.0, 1.0);
}`, BALL + ORBIT.slice(ORBIT.indexOf('// 这一点看不看得到')) + /* glsl */`
varying vec4 vR, vF; varying vec3 vP, vN;
void main() {
  float s = vR.x, x = vR.y, sd = vR.z, tl = step(0.5, vR.w), mn = step(0.1, vR.w) * (1.0 - tl), t = vF.x, fx = max(fwidth(x), 1e-4), fs = max(fwidth(s), 1e-5), lv = float(textureSize(uLN, 0).x); vec3 V = vP - cameraPosition; float L = length(V), R = uNA.w; V /= L; if (vP.y * cameraPosition.y < 0.0) discard;
  float se = clear(vP, max(R * big(t), 0.01), 0.012), sp = spare(0.03 * R), nr = se * sp * smoothstep(2.0, 0.30 * R, L) * smoothstep(0.0, 0.02 * R, abs(vP.y)); if (nr < 0.004) discard;
  // 毛笔刷过的样子：顺着带子拉得很长的一丝一丝，越靠边、越靠两头越破
  //   wp＝整把毛一起弯来弯去（不会是一根根平行的直线）
  float u = s * vF.w, wp = 0.10 * sin(u * 1.7 + sd * 40.0 - t * 2.0) + 0.06 * sin(u * 4.3 - sd * 17.0 + x * 0.7) + 0.03 * sin(u * 9.1 + sd * 90.0 - x), y = x + 1.1 * wp; vec2 a0 = vec2(y * 0.20 + sd * 9.0, u * 0.040 - t * 0.050), b0 = vec2(y * 0.62 - sd * 5.0, u * 0.055 - t * 0.080); float n1 = lairN(a0, max(0.5, log2(fx * 0.20 * lv))).a, n2 = lairN(b0, max(0.5, log2(fx * 0.62 * lv))).a, y3 = mix(1.6, 2.7, mn), n3 = lairN(vec2(y * y3 + sd * 3.0, u * 0.040 - t * 0.065), max(0.5, log2(fx * y3 * lv))).a, ax = abs(x), ta = smoothstep(0.0, 0.36, s) * smoothstep(1.0, 0.64, s);
  float v = n1 * 0.44 + n2 * mix(0.38, 0.30, mn) + n3 * mix(0.18, 0.26, mn), body = smoothstep(0.0, mix(0.13, 0.20, mn), v - mix(0.385, 0.395, mn) - 0.17 * ax * ax - 0.17 * (1.0 - ta)) * smoothstep(1.0, 1.0 - max(0.10, fx * 1.5), ax), fi = pow(max(0.0, 1.0 - abs(2.0 * n3 - 1.0)), 7.0), hot = smoothstep(0.47, 0.60, mix(n2 * 0.6 + n3 * 0.4, n2 * 0.35 + n3 * 0.65 - 0.012, mn)) * smoothstep(0.40, 0.54, n1 + 0.10 * (1.0 - ax)), xe = (x + 0.62) / max(0.075, fx), e1 = exp(-xe * xe) * smoothstep(0.46, 0.60, n1);
  float tail = 0.0; if (tl > 0.5) { for (int i = 0; i < 4; i++) { float fi = float(i), o = (fi - 1.5) * 0.44 + 0.16 * sin(s * (3.0 + 1.7 * fi) + sd * 40.0 + fi * 2.4), w0 = 0.055 + 0.075 * fract(sd * 37.0 + fi * 0.618), w = max(w0, fx), q = (x - o) / w; tail += exp(-q * q) * (w0 / w) * (0.35 + 1.1 * smoothstep(-0.3, 0.9, sin(s * (5.0 + 3.0 * fi) + sd * 70.0 + fi * 1.9 - t * 9.0))); } tail = tail * 0.58 + 0.32 * smoothstep(0.42, 0.62, n2 * 0.5 + n3 * 0.5) * (1.0 - x * x); }
  float I = mix(body * (0.22 + mix(1.40, 1.55, mn) * hot) + body * fi * 0.40 + e1 * body * 0.6 * (1.0 - mn), tail, tl), fc = clamp(1.0 / (abs(dot(normalize(vN), V)) + 0.22), 0.8, 1.3), dp = dot(uNA.xyz - vP, V) / R; I *= mix(0.62, 1.10, smoothstep(-1.2, 1.0, dp)) * mix(0.80, 1.05, (fc - 0.8) / 0.5);   // fc＝带子越侧着看越浓；dp＝在球前面还是后面
  float h = clamp(x * 0.5 + 0.5 + 0.30 * (n1 - 0.5), 0.0, 1.0); vec3 tint = h < 0.5 ? mix(vec3(1.0, 0.46, 0.74), vec3(0.66, 0.26, 1.0), h * 2.0) : mix(vec3(0.66, 0.26, 1.0), vec3(0.24, 0.07, 0.72), h * 2.0 - 1.0); if (tl > 0.5) tint = mix(vec3(0.46, 0.14, 1.0), vec3(0.95, 0.46, 0.95), s);
  vec3 c = tint * (0.85 * min(I, 1.3)) + mix(vec3(1.0, 0.88, 0.86), vec3(0.90, 0.72, 1.0), h) * (smoothstep(0.75, 1.65, I) * 1.25 * (1.0 - 0.45 * h)); float al = min(0.72, body * mix(0.50, 0.12 + 0.40 * hot, mn) * mix(0.6, 1.0, smoothstep(-0.2, 0.6, dp))) * (1.0 - tl); nr *= vF.z * (1.0 - mix(0.50, 0.65, tl) * smoothstep(0.35, 1.0, dp));
  gl_FragColor = vec4(soft(c, 0.86) * (vF.y * nr), al * nr);`, 11.2);

  // ───── 星屑：0 球里面往外射的星、1 光带边上甩出来的屑、2 球心的横光和最后那颗白点、3 往星核流进去的星、4 星核的横光、5 星核那团火甩出来的火丝、6 球碰到水那一圈溅起来的水珠 ─────
  //   0、3 的 iA＝往哪个方向、从几成开始；1 的 iA、iB、iC 就是那条光带的；iC.y＝10＋哪一种；iD＝四个随机数
  const pA = [], pB = [], pC = [], pD = [], dir = (i, n) => { const y = 1 - 2 * (i + 0.5) / n, q = sqrt(1 - y * y), a = i * G1 + rr(-0.4, 0.4); return [q * cos(a), y, q * sin(a)]; }, dot4 = (k, a, b, c) => { pA.push(...a); pB.push(...(b || [0, 0, 1, 0])); pC.push(...(c ? [c[0], 10 + k, c[2], c[3]] : [random(), 10 + k, 0, 1])); pD.push(random(), random(), random(), random()); };
  for (let i = 0; i < NIN; i++) dot4(0, [...dir(i, NIN), random()]); for (let i = 0; i < NFLOW; i++) dot4(3, [...dir(i, NFLOW), random()]); for (let i = 0; i < NFLY; i++) { const j = Math.floor(random() ** 1.3 * NB) * 4; dot4(1, bA.slice(j, j + 4), bB.slice(j, j + 4), bC.slice(j, j + 4)); } dot4(2, [0, 0, 0, 0]); dot4(4, [0, 0, 0, 0]); for (let i = 0; i < NFIRE; i++) dot4(5, [...dir(i, NFIRE), random()]); for (let i = 0; i < NSPL; i++) dot4(6, [0, 0, 0, random()]);
  const qg = new THREE.InstancedBufferGeometry(); qg.setAttribute('position', QUAD.getAttribute('position')); qg.setIndex(QUAD.getIndex()); const NP = pA.length / 4;
  shade(put(qg, NP, [pA, pB, pC, pD]), '王的星空球（星屑）', ORBIT + /* glsl */`
attribute vec4 iD; varying vec2 vQ; varying vec4 vK, vE; varying vec3 vC;
void main() {
  float k = floor(iC.y - 9.5), t = uLT.x - uNB.x, tk = (uLT.x - uKB.x) / uKB.y, R = uNA.w, s = R * big(t), br = 0.0, sz = 0.05; bool co0 = k > 2.5 && k < 5.5, ok = co0 ? tk >= 0.0 && tk < 1.0 : t >= 0.0 && t < 1.34; vec3 P = co0 ? uKA.xyz : uNA.xyz, P0 = P, O = cameraPosition - uNA.xyz, x3; vec2 pad = vec2(1.0); float ze = -1.0;
  if (k < 0.5) {   // 球里面：从球心附近往外冲，越外面越快、拖得越长
    float g = fract(iA.w + t * (0.65 + 0.75 * iD.x)), q = 0.04 + 0.92 * pow(g, 1.35), l = (0.004 + 0.022 * g * (0.5 + iD.y)) * (1.0 + 2.6 * smoothstep(0.45, 0.8, t)), w = (0.5 + 1.6 * iD.x) * g; vec3 tg = normalize(cross(iA.xyz, vec3(iD.y - 0.5, 0.8, iD.w - 0.5))); P += (iA.xyz * cos(w) + tg * sin(w)) * (q * s); w -= l * 1.6; P0 += (iA.xyz * cos(w) + tg * sin(w)) * ((q - l) * s); br = smoothstep(0.0, 0.12, g) * smoothstep(1.0, 0.90, g) * (0.50 + 2.2 * iD.z * iD.z); sz = R * (0.0008 + 0.0060 * pow(iD.w, 14.0)); ok = ok && t < 0.9;
    vec3 d = normalize(P - cameraPosition); float tb = -dot(O, d), h = sqrt(max(s * s - dot(O + d * tb, O + d * tb), 0.0)), t0 = tb - h; if (dot(O, O) > s * s) { br *= exp(-(length(P - cameraPosition) - t0) / s * 0.55); float y = cameraPosition.y + d.y * (uMir > 0.5 ? tb + h : t0); ok = ok && y > 0.0; ze = -(viewMatrix * vec4(cameraPosition + d * max(t0, 0.2), 1.0)).z; }   // ze＝那条视线从哪里进到球里（只要球面看得到，里面的星就看得到）
  } else if (k < 1.5) {   // 光带边上甩出来的：跟着那条带子转，越飞越开，最后一起被吸进去
    float so = sign(iD.y - 0.35), f = (0.03 + 0.42 * iD.z * iD.z) * (1.0 - exp(-t * 3.2)); vec3 cr, c0; P = orbit(iD.x, t, cr); P0 = orbit(iD.x, max(t - 0.028, 0.0), c0); float co = clamp((t - 0.50 - 0.10 * iD.w) / 0.40, 0.0, 1.0), sh = 1.0 - co * co; vec3 e = normalize(P - uNA.xyz + 1e-4), of = (cr * (so * iB.y * 0.9) + e * f + vec3(iD.w - 0.5, iD.y - 0.5, iD.z - 0.5) * 0.16) * R; P += of * sh; P0 += of * (1.0 - pow(max(co - 0.07, 0.0), 2.0));
    br = smoothstep(0.02, 0.14, t) * smoothstep(1.0, 0.86, t) * (0.6 + 1.8 * iD.w * iD.w) * (0.6 + 0.4 * sin(t * 40.0 * (0.5 + iD.y) + iD.x * 60.0)) * clear(P, max(s, 0.01), 0.01) * step(0.0, P.y * cameraPosition.y); sz = R * (0.0014 + 0.0040 * iD.z * iD.w * iD.w); ok = ok && t < 1.0;
  } else if (k < 2.5) { pad = vec2(1.6, 1.0) * R; ze = max(-(viewMatrix * vec4(P, 1.0)).z - s, 0.3); if (dot(O, O) < s * s) ze = -(viewMatrix * vec4(P, 1.0)).z; ok = ok && t < 1.12; br = 1.0; }
  else if (k < 3.5) {   // 往星核流进去：四面八方直直地来，越近越快
    float g = fract(iA.w + (uLT.x - uKB.x) * (0.34 + 0.40 * iD.x)), q = pow(max(1.0 - g, 0.0), 0.72), D = uKA.w * (3.6 + 4.6 * iD.y); P += iA.xyz * (q * D); P0 += iA.xyz * ((q + 0.012 + 0.050 * g) * D); br = smoothstep(0.0, 0.18, g) * smoothstep(1.0, 0.93, g) * smoothstep(0.0, 0.25, tk) * smoothstep(1.0, 0.97, tk) * (0.35 + 1.9 * iD.z * iD.z); sz = uKA.w * (0.0055 + 0.020 * pow(iD.w, 5.0)); br *= step(0.0, P.y * cameraPosition.y);
  } else if (k > 5.5) {   // 水珠：球碰到水的那一圈往外往上溅，各自晚一点出发，掉回水里就没了
    float t1 = 0.02 + 0.50 * iA.w * iA.w, te = t - t1, tb0 = max(te - 0.035, 0.0), an = iD.x * 6.2832, s1 = R * big(t1), cy = uNA.y / max(s1, 0.01), rc = s1 * sqrt(max(1.0 - cy * cy, 0.0)), v0 = (2.6 + 8.6 * iD.y) * (0.35 + 0.85 * abs(sin(an * 4.5 + uNB.y * 20.0) * cos(an * 2.5 - uNB.y * 33.0))), vo = 0.5 + 4.0 * iD.z; vec3 e = vec3(cos(an), 0.0, sin(an)); P = vec3(uNA.x, 0.06, uNA.z) + e * rc * 1.005; P0 = P; P += e * (vo * te) + vec3(0.0, v0 * te - 7.0 * te * te, 0.0); P0 += e * (vo * tb0) + vec3(0.0, v0 * tb0 - 7.0 * tb0 * tb0, 0.0);
    br = smoothstep(0.0, 0.05, te) * smoothstep(0.0, 0.5, P.y) * (0.7 + 1.5 * iD.w * iD.w) * step(0.0, P.y * cameraPosition.y); sz = 0.030 + 0.075 * pow(iD.w, 4.0); ok = ok && te > 0.0 && P.y > 0.0 && cy < 0.98;
  } else if (k > 4.5) {   // 火丝：从那团火外面斜斜地飘进来，一边转一边往中心收，收进去就换一条新的
    float te = uLT.x - uKB.x, g = fract(iA.w + te * (0.50 + 0.35 * iD.x)), up = smoothstep(0.0, 0.8, tk), Z = uKA.w, r1 = Z * mix(1.75, 1.35, up) * (0.62 + 0.75 * iD.y); vec3 u = iA.xyz, v = normalize(cross(u, vec3(iD.x - 0.5, 1.0, iD.z - 0.5))), w = cross(u, v); float an = iD.w * 6.2832; v = v * cos(an) + w * sin(an);
    float r0 = r1 * (1.0 - 0.80 * g * g), g0 = max(g - 0.12 - 0.12 * iD.z, 0.0), a1 = 1.1 * g, a0 = 1.1 * g0; P += (u * cos(a1) + v * sin(a1)) * r0; P0 += (u * cos(a0) + v * sin(a0)) * (r1 * (1.0 - 0.80 * g0 * g0) * 1.12); br = smoothstep(0.0, 0.22, g) * smoothstep(1.0, 0.72, g) * smoothstep(0.0, 0.10, tk) * smoothstep(1.0, 0.95, tk) * (0.55 + 0.9 * iD.x); sz = Z * (0.022 + 0.050 * iD.y * iD.w) * (1.0 - 0.45 * g); br *= mix(0.55, 1.15, smoothstep(-1.0, 1.0, dot(uKA.xyz - P, normalize(P - cameraPosition)) / Z));
  } else { pad = vec2(7.5, 0.55) * uKA.w; br = 1.0; ze = max(-(viewMatrix * vec4(P, 1.0)).z - uKA.w * 0.8, 0.3); }
  vec4 c = viewMatrix * vec4(P, 1.0), c0 = viewMatrix * vec4(P0, 1.0); if (k > 1.5 && (k < 2.5 || (k > 3.5 && k < 4.5))) c.xy += position.xy * pad; else if (k > 4.5 && k < 5.5) { vec2 a = (c.xy - c0.xy * (c.z / min(c0.z, -0.3))) * 0.5; float ln = length(a); a = ln > 1e-4 ? a / ln : vec2(1.0, 0.0); c.xy += a * (position.x * max(ln, sz) * 1.25 - ln) + vec2(-a.y, a.x) * (position.y * sz); } else { float dz = max(-c.z, 0.5), mn = dz * 0.00080; ok = ok && c.z < -0.6; br *= min(1.0, sz / mn) * smoothstep(3.0, 12.0, dz); sz = min(max(sz, mn), dz * 0.006); vec2 a = c.xy - c0.xy * (c.z / min(c0.z, -0.3)); float ln = length(a); a = ln > 1e-4 ? a / ln : vec2(1.0, 0.0); ln = min(ln, min(sz * 42.0, dz * 0.07)); br *= mix(1.0, 0.60, smoothstep(sz * 6.0, sz * 42.0, ln)); c.xy += a * (position.x * (sz * 2.2 + ln * 0.5) - ln * 0.5) + vec2(-a.y, a.x) * (position.y * sz * 2.2); }
  vQ = position.xy; vHu = 0.6 * hueAt(P); vK = vec4(k, br, iD.x, co0 ? tk : t); vE = vec4(ze, pad, 0.0); vC = mix(mix(vec3(1.0, 0.80, 0.93), vec3(0.74, 0.42, 1.0), smoothstep(0.55, 0.95, iD.y)), vec3(0.40, 0.82, 1.0), step(0.90, fract(iD.w * 7.0))) * thru(P); gl_Position = ok && br > 0.002 ? projectionMatrix * c : vec4(2.0, 2.0, 2.0, 1.0);
  if (ze > 0.0 && ok && br > 0.002) { vec4 z = projectionMatrix * vec4(0.0, 0.0, -ze, 1.0); gl_Position.z = clamp(z.z / z.w, -0.999, 0.999) * gl_Position.w; }
}`, /* glsl */`
varying vec2 vQ; varying vec4 vK, vE; varying vec3 vC;
void main() {
  vec3 c; float nr = spare(vE.x > 0.0 ? 0.5 : 0.3), t = vK.w;
  if (vK.x > 4.5 && vK.x < 5.5) {   // 一条火丝：中间亮、往外慢慢没有（没有硬边），里面被气流扯成一缕一缕
    float x = vQ.x * 0.5 + 0.5, sd = vK.z * 7.0; vec4 n = lairN(vec2(vQ.x * 0.055 - uLT.x * 0.10, vQ.y * 0.10) + sd, 1.0), m = lairN(vec2(vQ.x * 0.10 - uLT.x * 0.16, vQ.y * 0.22) - sd * 1.7, 1.5); float y = (vQ.y + (n.g - 0.5) * 1.3 * (1.0 - x)) / (0.20 + 0.36 * x), d = exp(-y * y) * smoothstep(0.0, 0.55, x) * smoothstep(1.0, 0.70, x) * smoothstep(1.0, 0.6, abs(vQ.y)) * (0.25 + 1.3 * smoothstep(0.38, 0.64, m.a * 0.6 + n.a * 0.4));
    c = (mix(vec3(1.0, 0.10, 0.40), vec3(1.0, 0.30, 0.09), smoothstep(0.1, 0.8, d)) * (d * 0.46) + vec3(1.0, 0.74, 0.46) * (d * d * 0.16)) * vK.y; }
  else if (vK.x > 1.5 && (vK.x < 2.5 || (vK.x > 3.5 && vK.x < 4.5))) {   // 镜头里拉出来的一道横光（这一道本来就是镜头的光，跟着画面走）
    vec2 q = vQ * vE.yz / vE.z; float py = max(fwidth(q.y), 1e-4), w = 0.010, f0 = (t - 0.93) / (t < 0.93 ? 0.055 : 0.085), f = vK.x < 2.5 ? exp(-f0 * f0) : 0.0, g = vK.x < 2.5 ? smoothstep(0.0, 0.05, t) * (1.0 - smoothstep(0.55, 0.85, t) * 0.6) * smoothstep(1.05, 0.95, t) + f * 1.3 : smoothstep(0.1, 0.9, t) * smoothstep(1.0, 0.97, t), d = length(q); if (abs(q.y) > 0.06 && f < 0.004) discard;
    c = vec3(1.0, 0.42, 0.84) * (exp(-abs(q.y) / max(w, py)) * (w / max(w, py)) * exp(-abs(q.x) * (vK.x < 2.5 ? 2.6 : 1.15)) * (1.0 - vQ.x * vQ.x) * (vK.x < 2.5 ? 0.8 + 1.6 * f : 1.5) * g) + (vec3(1.0, 0.92, 0.96) * (exp(-d * d * 210.0) * 24.0 + 0.0130 / (d * d + 0.0075)) + vec3(0.80, 0.34, 1.0) * (exp(-d * 5.0) * 2.0)) * (f * (1.0 - vQ.x * vQ.x) * (1.0 - vQ.y * vQ.y)); c *= vC; }
  else { float d = dot(vQ, vQ); if (d > 1.0) discard; c = vC * (exp(-d * 5.0) * 1.3 * vK.y) + mix(vC, vec3(1.0), 0.5) * (exp(-d * 22.0) * 3.4 * vK.y); }
  gl_FragColor = vec4(soft(c, 0.70) * nr, 0.0);`, 11.4);

  // ───── 星核：中间一颗越来越亮的星、光芒是空间里固定的方向（四周是一团走几步算出来的立体火；火丝、流进来的星在上面那支「星屑」里，都是真的位置）─────
  shade(QUAD, '王的星核', BALL + BOX + /* glsl */`
varying vec3 vD; varying vec4 vS;
void main() { float t = uLT.x - uKB.x, a = t / uKB.y; bool ok = a >= 0.0 && a < 1.0; vec4 b = frame((viewMatrix * vec4(uKA.xyz, 1.0)).xyz, uKA.w * 3.0); vec2 n = mix(b.xy, b.zw, position.xy * 0.5 + 0.5); vD = toward(n); vS = vec4(t, a, thru(uKA.xyz), 0.0); gl_Position = ok ? vec4(n, 0.0, 1.0) : vec4(2.0, 2.0, 2.0, 1.0); }`, RAY + /* glsl */`
uniform vec4 uKA, uKB; uniform highp mat4 projectionMatrix; varying vec3 vD; varying vec4 vS;
void main() {
  float t = vS.x, a = vS.y, sd = uKB.z, up = smoothstep(0.0, 0.80, a), g = mix(0.30, 1.0, up), Z = uKA.w; vec3 rd = normalize(vD), o = (cameraPosition - uKA.xyz) / Z; float pa = length(fwidth(rd)) * 0.7, tb = -dot(o, rd); vec3 m = o + rd * tb; float b2 = dot(m, m); if (b2 > 9.0 || tb < 0.0) discard;
  float ts = 1e5; vec3 fw = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]); if (uDn.z > 0.5) ts = eye(texelFetch(tDp, ivec2(gl_FragCoord.xy), 0).r) / max(dot(rd, fw), 0.05) / Z;
  float px = pa * tb;
  float d = sqrt(b2), g2 = g * g, vis = clamp((ts - tb) / 0.4 + 0.5, 0.0, 1.0); vec3 p = o + rd * max(tb - 3.0, 0.0);
  vec3 c = vis * (vec3(1.0, 0.90, 0.95) * (exp(-b2 * 110.0 / g2) * 7.0 * g + 0.0040 * g2 / (b2 + 0.010)) + vec3(1.0, 0.30, 0.62) * (exp(-d * 2.4 / g) * 0.34 * g) + vec3(1.0, 0.66, 0.88) * (beams(p / 2.3, rd, 0.013 * g, px / 2.3) * 1.0 * up)) * smoothstep(9.0, 5.0, b2);
  // 立体的火：在半径 1.75 倍的球里走几步；火舌长在「从中心往外的方向」上，整团往里面收
  if (b2 < 2.7) { float h = sqrt(max(2.7 - b2, 0.0)), dl = 2.0 * h / ${lo ? '5.0' : '7.0'}, j = 0.5 + 0.3 * (grain() - 0.5); vec3 fr = vec3(0.0);
    for (int i = 0; i < ${lo ? 5 : 7}; i++) { float dz = tb - h + (float(i) + j) * dl; vec3 q = o + rd * dz; float r = length(q); vec3 u = q / max(r, 0.02); vec2 w1 = vec2(u.x * 0.34 + u.z * 0.21, u.y * 0.34 - u.z * 0.19); vec4 n = lairN(vec2(q.x * 0.17 + q.z * 0.11, q.y * 0.17 - q.z * 0.09) * (1.0 + 0.15 * t) + vec2(sd * 4.0, -t * 0.05), 1.5); float en = 1.0 - smoothstep(0.30, 1.62, r / (0.45 + 0.55 * up) + (n.a - 0.5) * 2.2); if (en < 0.02) continue; vec4 e = lairN(w1 * 2.3 + (n.gb - 0.5) * 0.40 + vec2(r * 0.17 + t * 0.27, -sd * 3.0), 2.0);
      float v = n.a * 0.5 + e.a * 0.5, d = smoothstep(0.485, 0.62, v + 0.03 * (1.0 - r)) * en * step(0.0, dz) * clamp((ts - dz) / 0.3 + 0.5, 0.0, 1.0), hh = exp(-r * 1.5) + 0.6 * smoothstep(0.54, 0.68, v);
      fr += (mix(vec3(0.90, 0.10, 0.46), vec3(1.0, 0.30, 0.10), smoothstep(0.15, 0.75, hh)) + vec3(1.0, 0.66, 0.34) * (0.7 * smoothstep(0.90, 1.55, hh))) * (d * dl); }
    c += fr * (1.9 * (0.55 + 0.45 * up)); }
  c *= smoothstep(0.0, 0.08, a) * smoothstep(1.0, 0.97, a);
  gl_FragColor = vec4(soft(c, 0.80) * vS.z, 0.0); { vec4 q = projectionMatrix * (viewMatrix * vec4(cameraPosition + rd * max((tb - 1.0) * Z, 0.3), 1.0)); gl_FragDepth = uDn.z > 0.5 ? 0.0 : clamp(q.z / q.w * 0.5 + 0.5, 0.0, 1.0); }`, 11.3);

  // ───── 外面叫的 ─────
  const a0 = new Float32Array(4), b0 = new Float32Array([-999, 0, 0, 0]), sync = () => { U.uNA.value.fromArray(a0); U.uNB.value.fromArray(b0); }, row = (array) => ({ array, set needsUpdate(v) { sync(); if (b0[0] < -900) U.uKB.value.x = -999; } });
  const burst = () => { const n = NRAY, w = rr(0, TAU); U.uND.value.forEach((v, i) => { const y = 1 - 2 * (i + 0.5) / n, a = i * G1 + w + rr(-0.35, 0.35), q = sqrt(1 - y * y); v.set(q * cos(a), y, q * sin(a), i % 6 === 0 ? rr(0.52, 0.74) : rr(0.18, 0.42)); }); };   // 光芒的方向平均撒在四面八方，六根里有一根特别长
  return {
    n: 1, A: [row(a0), row(b0)], tris: 4 + NB * SEG * ACR * 2 + NP * 2,
    add(x, y, z, R) { burst(); a0.set([x, y, z, R]); b0.set([now(), random(), 0, 0]); sync(); },
    core(x, y, z, r, sec) { burst(); U.uKA.value.set(x, y, z, r); U.uKB.value.set(now(), sec, random(), 0); },
    off() { b0[0] = -999; U.uKB.value.x = -999; sync(); },
  };
}
