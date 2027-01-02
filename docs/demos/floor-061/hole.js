// hole.js — 王举在头上的黑洞（潮汐重壓；2026-12-25 → 重做：照真的黑洞怎么拉弯光线来算）
//   每一条视线走进来，一小步一小步被拉弯：掉进去的＝全黑；绕过去的，路上穿过发光的盘子就看到盘子（所以盘子的背面会从上下两边翻过来）、没穿过就看到后面被扭歪的大殿
//   盘子朝我们转过来的那一边比较亮、偏白蓝，转走的那一边暗、偏红（真的黑洞也这样，看起来才不会像一只眼睛）
//   长度单位 rs＝黑洞自己的半径；看起来黑的部分是它的 2.6 倍（uHO.w＝看起来黑的部分几米）
//   uHO＝在哪、多大；uHQ＝多亮、转到哪、随机、收紧几成（越紧盘子越小、越白越亮）；uHN＝盘子朝哪
export const HOLE_VS = /* glsl */`
uniform vec4 uHO; varying vec3 vP; varying vec4 vS;
void main() { vec4 c = viewMatrix * vec4(uHO.xyz, 1.0); vS = vec4(projectionMatrix[0][0], projectionMatrix[1][1], thru(uHO.xyz), -c.z); { vec2 hs = -c.z / vec2(projectionMatrix[0][0], projectionMatrix[1][1]); c.xy = uHO.w * 6.0 > -c.z * 0.8 ? position.xy * hs * 1.02 : c.xy + position.xy * uHO.w * 5.5 * 1.25; } vP = cameraPosition + transpose(mat3(viewMatrix)) * c.xyz; gl_Position = projectionMatrix * c; }`;

export const HOLE_FS = /* glsl */`
uniform vec4 uHO, uHQ, uHN; varying vec3 vP; varying vec4 vS; uniform sampler2D tGas; uniform vec4 uGas;
const float RB = 13.0;   // 离多远就当成不弯了
// 盘子上某一点：c 在哪、v 视线往哪；里面转得快、外面转得慢，所以一团团的东西会被拉成一丝丝的弧
vec3 stars(vec3 d, float n, float sd, float th, float px) {
  vec3 a = abs(d); vec2 u; float f; if (a.x >= a.y && a.x >= a.z) { u = d.yz / a.x; f = d.x > 0.0 ? 0.0 : 1.0; } else if (a.y >= a.z) { u = d.xz / a.y; f = d.y > 0.0 ? 2.0 : 3.0; } else { u = d.xy / a.z; f = d.z > 0.0 ? 4.0 : 5.0; }
  vec2 g = (u * 0.5 + 0.5) * n, ig = floor(g), fg = fract(g) - 0.5; vec3 h = h3(dot(ig, vec2(27.0, 113.0)) + f * 911.0 + sd * 77.0); float h4 = h.x * h.x * h.x * h.x, hb = h4 * h4 * h4; fg -= (h.xy - 0.5) * (0.7 - 0.4 * hb); float r0 = 0.0007 + 0.0085 * hb, r2 = max(r0, px * px * n * n * 0.16), dd = dot(fg, fg);
  return mix(vec3(1.0, 0.76, 0.92), vec3(0.50, 0.84, 1.0), step(0.86, fract(h.z * 9.0))) * ((exp(-dd / r2) * (r0 / r2) + hb * 0.10 * exp(-dd / (r2 + 0.020))) * step(th, h.z) * (0.4 + 1.6 * h.x * h.x + 3.0 * hb) * (0.65 + 0.35 * sin(uLT.x * (6.0 + 9.0 * h.y) + h.x * 50.0))); }
// 黑影里面：跟星湖挪移那颗球一样的星云、星星、中间一颗亮星，只是暗一点、越靠边越黑，而且一圈圈往中间卷
vec3 inside(vec3 C, vec3 D, float b, vec3 n, vec3 ux, vec3 uy, float pa, float tc) {
  float h = sqrt(max(6.76 - b * b, 0.0)); vec3 p = (C - D * h) / 2.6, m = normalize(p), r = refract(D, m, 0.80), c = vec3(0.0); float bb = dot(p, r), pp = dot(p, p), ch = max(-2.0 * bb, 0.0), tr = 1.0, px = pa * tc / 2.6 * 1.15, ph = uHQ.y * 0.06;
  for (int i = 0; i < 5; i++) { vec3 q = p + r * ((float(i) + 0.5) * 0.2 * ch); float q2 = dot(q, q), dn = dot(q, n), l = length(q - n * dn), an = ph + 1.3 / (0.30 + l); vec2 e0 = vec2(dot(q, ux), dot(q, uy)); vec3 w = vec3(e0.x * cos(an) - e0.y * sin(an), dn, e0.x * sin(an) + e0.y * cos(an));
    vec4 a = lairN(w.xy * 0.190 + w.z * vec2(0.071, -0.052) + 0.65, 2.0), e = lairN(w.zy * 0.520 + w.x * vec2(-0.160, 0.210) + (a.gb - 0.5) * 0.30, 2.5); float v = a.a * 0.56 + e.a * 0.44, d = smoothstep(0.495, 0.60, v) * smoothstep(1.0, 0.60, q2) * 5.2, li = 1.0 / (0.16 + 7.0 * q2), x = 1.0 - exp(-d * ch * 0.2);
    c += (mix(vec3(0.16, 0.030, 0.44), vec3(0.95, 0.13, 0.40), smoothstep(0.38, 0.62, e.r)) * (0.060 + 0.56 * li) * (0.35 + 1.5 * smoothstep(0.52, 0.68, v)) + vec3(1.0, 0.42, 0.34) * (li * li * 0.022)) * (tr * x); tr *= 1.0 - x * 0.94; }
  float ca = cos(ph * 0.5), sa = sin(ph * 0.5); vec3 rt = vec3(r.x * ca - r.z * sa, r.y, r.x * sa + r.z * ca); c += stars(rt, 34.0, 2.3, 0.40, pa * 1.2) * (1.3 * tr);
  for (int i = 0; i < 2; i++) { float ro = 0.45 + 0.30 * float(i), T = bb * bb - pp + ro * ro; if (T > 0.0) { T = sqrt(T); vec3 A = (p + r * (-bb - T)) / ro, Z = (p + r * (-bb + T)) / ro; A = vec3(A.x * ca - A.z * sa, A.y, A.x * sa + A.z * ca); Z = vec3(Z.x * ca - Z.z * sa, Z.y, Z.x * sa + Z.z * ca); c += stars(A, 11.0 + 6.0 * float(i), 3.0 + float(i), 0.42, px / ro) * 1.5 + stars(Z, 11.0 + 6.0 * float(i), 5.0 + float(i), 0.42, px / ro) * (1.2 * tr); } }
  { vec3 q = p + r * max(-bb, 0.0); float d2 = dot(q, q), d = sqrt(d2), s = 0.35 + 0.65 * tr; c += (vec3(1.0, 0.84, 0.66) * (exp(-d2 * 900.0) * 7.0 + 0.00110 / (d2 + 0.0022)) + vec3(1.0, 0.40, 0.34) * (exp(-d * 5.0) * 0.24)) * s; }
  vec3 X = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]); return spin(c, uHC.w * mix(-1.30, 0.95, smoothstep(-0.9, 0.9, (C.y * 0.75 + dot(C, X) * 0.65) / 2.6))) * smoothstep(2.6, 1.85, b); }
vec2 gasAt(vec3 c, vec3 ux, vec3 uy) { return textureLod(tGas, vec2(dot(c, ux), dot(c, uy)) * uGas.x + 0.5, 0.0).xy * uGas.y; }   // x＝多浓、y＝哪一种颜色（0～1，已经乘过浓度）
// 气的颜色：越里面越白越热，往外橘 → 玫瑰 → 紫 → 青蓝；三条气流各偏一点自己的颜色
vec3 gasC(float e, float h) {
  e = clamp(e + (h - 0.45) * 0.50, 0.0, 1.0); vec3 k = mix(mix(mix(vec3(1.0, 0.94, 0.88), vec3(1.0, 0.55, 0.42), smoothstep(0.02, 0.20, e)), vec3(0.80, 0.20, 0.98), smoothstep(0.12, 0.45, e)), vec3(0.15, 0.10, 0.90), smoothstep(0.40, 0.95, e));
  vec3 g = mix(mix(vec3(1.0, 0.95, 0.84), vec3(1.0, 0.58, 0.20), smoothstep(0.02, 0.18, e)), vec3(1.0, 0.20, 0.52), smoothstep(0.14, 0.34, e)); g = mix(mix(g, vec3(0.52, 0.17, 1.0), smoothstep(0.32, 0.58, e)), vec3(0.05, 0.60, 1.0), smoothstep(0.58, 0.95, e)); return mix(k, g, uHC.w); }
// 转过来的那边亮、转走的暗
float dopp(vec3 c, vec3 v, vec3 n, float r) { float bt = 0.64 / sqrt(max(r - 1.0, 0.6)), cs = dot(normalize(cross(n, c)), -normalize(v)); return sqrt(1.0 - bt * bt) / (1.0 - bt * cs); }
vec4 disc(vec3 c, vec3 v, vec3 n, vec3 ux, vec3 uy, float ro) {
  float r = length(c), a = atan(dot(c, uy), dot(c, ux)) / 6.2831853 - uHQ.y / (r * sqrt(r)) + uHQ.z, e = (r - 2.6) / (ro - 2.6); vec2 g = gasAt(c, ux, uy); float h = g.y / max(g.x, 0.03);
  vec4 q2 = lairN(vec2(a * 5.0 + 0.5, r * 0.45 + 0.37), 0.0), q3 = lairN(vec2(a * 11.0, r * 1.30 + 0.11), 0.0); float th = pow(max(0.0, 1.0 - abs(q3.a - 0.5) * 5.0), 2.5), I = min(g.x, 1.6) * (0.25 + 0.85 * smoothstep(0.32, 0.68, q2.a)) * (0.36 + 1.9 * th);
  float ed = smoothstep(2.30, 2.95, r) * (1.0 - smoothstep(7.4, 9.2, r)), hk = pow(2.9 / max(r, 2.4), 2.1), dl = dopp(c, v, n, r);
  vec3 k = mix(gasC(e, h), vec3(1.0, 0.92, 1.0), 0.6 * uHQ.w * clamp(1.0 - e, 0.0, 1.0)) * mix(vec3(1.10, 0.78, 0.80), vec3(0.88, 1.0, 1.16), smoothstep(0.70, 1.50, dl));
  float ab = clamp(ed * I * 0.95, 0.0, 0.94), al = 1.0 - pow(1.0 - ab, 0.35 / max(0.14, abs(dot(normalize(v), n))) + 0.5);
  return vec4(k * (I * ed * hk * pow(dl, 1.25) * (1.15 + 2.6 * uHQ.w)), al);
}
// 黑洞不是圆规画的圆：顺着盘子的方向拉长、另一边压扁、偏向一侧；三条弯弯的钩子跟着转，整颗慢慢蠕动。回传这个方向要放大几倍（全部用顺滑的波，边才不会碎）
float shapeOf(vec2 q, vec2 ax, float b, float hot) {
  float t = uLT.x, ph = atan(q.y, q.x), a0 = atan(ax.y, ax.x), x = ph + 2.4 * log(max(b, 0.5) / 2.6);
  float k = pow(0.5 + 0.5 * cos(3.0 * x - t * 2.3), 2.2) * (0.62 + 0.38 * sin(ph - t * 0.9)) + 0.45 * pow(0.5 + 0.5 * cos(2.0 * x - t * 3.4 + 1.0), 3.0);
  float d = -0.15 * cos(2.0 * (ph - a0)) + 0.06 * cos(ph - a0 - 1.9) + 0.27 * k + 0.030 * sin(5.0 * x - t * 3.1) + 0.05 * sin(2.0 * ph + t * 1.3) - 0.16; return max(0.6, 1.0 + d * (1.0 + 0.4 * hot) * exp(-b * b * 0.022)); }
void main() {
  float rs = uHO.w / 2.6, hot = uHQ.w, ro = mix(6.0, 4.7, hot), nr = spare(2.5); vec3 O = (cameraPosition - uHO.xyz) / rs, D = normalize(vP - cameraPosition), n = normalize(uHN.xyz), dD = fwidth(D), ux = normalize(cross(n, vec3(0.31, 0.02, 0.95))), uy = cross(n, ux);
  float tc = -dot(O, D), b2 = dot(O, O) - tc * tc; if (b2 > RB * RB || tc < 0.0 || nr < 0.004) discard; float b = sqrt(max(b2, 1e-4)); vec3 C = O + D * tc; { mat3 VM = mat3(viewMatrix); float z = shapeOf((VM * C).xy, (VM * n).xy + 1e-4, b, hot); C /= z; O = C - D * tc; b /= z; b2 = b * b; }
  // 一条光线怎么弯：离得越近弯得越厉害。路上最多记三次穿过盘子的地方，顺便加起来盘子旁边那层光雾
  vec3 P = O + D * max(0.0, tc - sqrt(RB * RB - b2)), V = D, H = cross(P, V), c0 = vec3(0.0), c1 = c0, c2 = c0, v0 = D, v1 = D, v2 = D; float h2 = dot(H, H), y = dot(P, n), nc = 0.0, cap = 0.0, mn = 99.0, tv = 1.0; vec3 gv = vec3(0.0);
  for (int i = 0; i < 48; i++) {
    float r2 = dot(P, P), r = sqrt(r2); mn = min(mn, r); if (r < 1.02) { cap = 1.0; break; } if (r > RB && dot(P, V) > 0.0) break;
    float ds = clamp(0.16 * (r - 0.70), 0.05, 1.1); vec3 W = V + P * (-1.5 * h2 / (r2 * r2 * r) * (1.0 - smoothstep(7.0, RB, r)) * ds), Q = P + (V + W) * (0.5 * ds); float yq = dot(Q, n);
    if (y * yq < 0.0) { vec3 k = mix(P, Q, y / (y - yq)); float rk = length(k); if (rk < 12.0 && rk > 2.0) { if (nc < 0.5) { c0 = k; v0 = W; } else if (nc < 1.5) { c1 = k; v1 = W; } else if (nc < 2.5) { c2 = k; v2 = W; } nc += 1.0; } }
    float th = 0.08 + 0.050 * r, dy = yq - y, sl = (abs(dy) > 1e-3 ? 0.886 * th * (tanh(1.22 * yq / th) - tanh(1.22 * y / th)) / dy : exp(-y * y / (th * th))) * ds;
    if (sl > 0.006 && r < 9.3 && r > 1.6 && tv > 0.03) { vec3 k = (P + Q) * 0.5; vec2 g = gasAt(k, ux, uy); float x = g.x * sl * smoothstep(1.7, 2.8, r), dl = dopp(k, W, n, r); gv += gasC((r - 2.6) / (ro - 2.6), g.y / max(g.x, 0.03)) * (tv * x * pow(dl, 1.1) * (10.0 * smoothstep(2.3, 4.2, r) / (r * r * r) + 0.026) * (1.0 + 2.0 * hot)); tv *= exp(-x * 0.55); }
    P = Q; V = W; y = yq;
  }
  vec4 a0 = vec4(0.0), a1 = a0, a2 = a0; if (nc > 0.5) a0 = disc(c0, v0, n, ux, uy, ro); if (nc > 1.5) a1 = disc(c1, v1, n, ux, uy, ro); if (nc > 2.5) a2 = disc(c2, v2, n, ux, uy, ro);
  float tr = (1.0 - a0.a) * (1.0 - a1.a) * (1.0 - a2.a) * tv, sd = 0.5 + 0.5 * dot(C / b, normalize(cross(-D, n) + 1e-5)), fr = 1.0 - cap;   // sd＝哪一边朝我们转过来（0～1）
  vec3 em = a0.rgb + (1.0 - a0.a) * (a1.rgb + (1.0 - a1.a) * a2.rgb); em = em * mix(tv, 1.0, 0.45) + gv;
  if (cap > 0.5) em += inside(C, D, b, n, ux, uy, length(dD) * 0.7, tc) * (0.95 * tr) + vec3(1.0, 0.78, 0.96) * (hot * hot * 1.6 * exp(-b * 0.9));
  // 黑影边上那圈细细的光（绕了一圈才出来的光）：朝我们转的那边亮，另一边几乎看不见
  float rm = max(mn - 1.5, 0.0); em += fr * tr * (vec3(1.0, 0.86, 0.90) * exp(-rm * 6.0) * (0.25 + 2.8 * sd * sd) + vec3(0.85, 0.34, 0.95) * exp(-rm * 1.7) * (0.06 + 0.55 * sd * sd)) * (1.0 + 2.2 * hot);
  // 收紧：四面八方的光一丝丝往里抽，横着拉出一道长长的光
  vec2 q = (mat3(viewMatrix) * C).xy / 2.6; if (hot > 0.01) { float an = atan(q.y, q.x) / 6.2831853, ln = lairN(vec2(an * 13.0, b * 0.035 + uHQ.y * 0.035), 0.0).a, l2 = lairN(vec2(an * 29.0, b * 0.05 + uHQ.y * 0.06), 0.0).a; em += vec3(0.95, 0.55, 1.0) * (hot * smoothstep(0.58, 0.80, ln * 0.6 + l2 * 0.4) * exp(-b * 0.22) * smoothstep(2.4, 4.5, b) * 2.2) + vec3(1.0, 0.74, 0.96) * (hot * hot * (exp(-abs(q.y) * 34.0) * exp(-abs(q.x) * 0.62) * 2.2 + exp(-abs(q.x) * 40.0) * exp(-abs(q.y) * 1.5) * 0.7) * smoothstep(5.0, 3.6, length(q))); }
  em += vec3(0.30, 0.10, 0.95) * (exp(-b * 0.42) * 0.10 * (1.0 + 2.0 * hot) * fr);
  float al = cap; vec3 bg = vec3(0.0);
  if (uDn.z > 0.5 && fr > 0.5) { vec3 k = (viewMatrix * vec4(uHO.xyz + rs * P + normalize(V) * 95.0, 1.0)).xyz; vec2 cu = gl_FragCoord.xy / vec2(textureSize(tDp, 0)), u = k.xy / max(-k.z, 12.0) * vS.xy * 0.5 + 0.5; u = 1.0 - abs(1.0 - mod(u + 2.0, 2.0)); al = smoothstep(0.0015, 0.014, length(u - cu)) * smoothstep(mix(RB, 8.0, hot), mix(10.5, 5.0, hot), b); bg = behind(u - cu) * mix(vec3(0.42, 0.36, 0.55), vec3(1.0), smoothstep(1.6, 4.5, mn)) * al; }
  else if (fr > 0.5) al = 0.6 * exp(-rm * 1.2);
  bg *= tr; al = max(al, 1.0 - tr); gl_FragColor = vec4((bg + soft(em, uHQ.x) * vS.z) * nr, al * nr);`;

// 一条条绕着流进去的星流：外面的是湖水的青蓝，越靠近越紫、越快，最后变成白热；一半从湖面被抽上来
//   iA＝一开始离多远（rs）、角度、离盘子多高（-1～1）、第几拍；iB＝几秒流完、多宽（米）、随机、多亮
export const FLOW_VS = /* glsl */`
uniform vec4 uHO, uHQ, uHN; attribute vec4 iA, iB; varying vec4 vF; varying vec3 vC;
vec3 at(float a, vec3 n, vec3 ux, vec3 uy) {
  float u = 1.0 - clamp(a, 0.0, 1.0), r = mix(3.1, iA.x, pow(u, 1.45)), g = iA.y + 17.0 * (inversesqrt(r) - inversesqrt(iA.x)), k = smoothstep(0.35, 1.0, u) * step(iB.z, 0.24); vec3 p = uHO.xyz + (uHO.w / 2.6) * ((ux * cos(g) + uy * sin(g)) * r + n * (iA.z * iA.x * 0.45 * pow(u, 2.0)));
  float d = 7.0 + 36.0 * fract(iB.z * 17.3); float w = iA.y + 1.6 * (1.0 - u); return mix(p, vec3(uHO.x + sin(w) * d, 0.2, uHO.z + cos(w) * d), k * k); }
void main() {
  float s = position.x, a = fract(uHQ.y / (4.2 * iB.x) + iA.w), b = a - s * 0.15; vec3 n = normalize(uHN.xyz), ux = normalize(cross(n, vec3(0.31, 0.02, 0.95))), uy = cross(n, ux), p = at(b, n, ux, uy), q = at(b + 0.012, n, ux, uy), L = normalize(uHO.xyz - cameraPosition), e = p - uHO.xyz; float z = dot(e, L);
  vec4 c = viewMatrix * vec4(p, 1.0); vec2 t = (viewMatrix * vec4(q, 1.0)).xy - c.xy; float ln = length(t); t = ln > 1e-4 ? t / ln : vec2(1.0, 0.0); float w = max(iB.y * (1.0 - 0.55 * b), -c.z * 0.0011); c.xy += vec2(-t.y, t.x) * position.y * w;
  float br = smoothstep(0.0, 0.10, b) * (1.0 - smoothstep(0.90, 1.0, a)) * (1.0 - s) * (1.0 - s) * iB.w * mix(0.40, 1.15, smoothstep(0.1, 0.8, b)) * smoothstep(16.0, 46.0, -c.z) * min(1.0, iB.y * (1.0 - 0.55 * b) / (max(-c.z, 1.0) * 0.0011));   // 贴着镜头的不画（跑到镜头背后时会变成负的亮度）
  if (z > 0.0) br *= smoothstep(1.0, 1.35, length(e - L * z) / uHO.w);   // 绕到黑影后面就看不到
  vC = mix(mix(vec3(0.16, 0.52, 1.0), vec3(0.66, 0.22, 1.0), smoothstep(0.15, 0.55, b)), vec3(1.0, 0.80, 0.94), smoothstep(0.55, 0.95, b)); vF = vec4(position.y, br * thru(p), s, 0.0); vHu = uHC.w * mix(-0.75, 0.55, smoothstep(0.05, 0.9, b)); gl_Position = br > 0.002 && b > 0.0 ? projectionMatrix * c : vec4(2.0, 2.0, 2.0, 1.0);
}`;
export const FLOW_FS = /* glsl */`
uniform vec4 uHQ; varying vec4 vF; varying vec3 vC;
void main() { float y = vF.x * vF.x; vec3 c = vC * (exp(-y * 3.0) * 0.9) + mix(vC, vec3(1.0), 0.6) * (exp(-y * 16.0) * 1.8); gl_FragColor = vec4(soft(c, 0.9 * uHQ.x) * (vF.y * (1.0 + 1.2 * uHQ.w) * spare(1.0) * smoothstep(1.0, 0.75, abs(vF.x))), 0.0);`;
