// suckbolt.js — 潮汐重壓：黑洞打开以后，大殿四周的雷一道道被它吸进去（2026-12-26）
//   一道雷：从穹顶、墙、断柱、水面冲向黑洞（0.05 秒就到）→ 0.2 秒里重复闪两三下 → 整条顺着自己的路被抽走：越靠近洞的先走、越快、拉得越长，绕着洞边转一段、亮一下就没了
//   形状：每一格算一次「离洞多远」，照离洞多远决定绕了几度（跟盘子的气同一个方向转）；歪歪扭扭是五层大小不同的折线叠起来，跟着那一小段雷一起走，所以抽进去的时候看得出是同一条在动
//   画法：一小段一小段的光，每个点算「这一段线发的光照到这里有多少」，加起来接缝看不见；芯子一层、外面那层紫蓝的光一层
//   在洞后面的：光被洞弯到旁边绕过去、钻到黑的后面就看不到；在前面的：直接从黑洞前面过
//   iA：从哪里、几秒开始；iB：绕着哪个方向转、随机；iC：闪几秒、抽走几秒、多粗（1＝大的）、1＝贴着水面爬过来的；iD：从主干几成的地方分叉（0＝主干）、往哪边、多长、多亮
export function buildSuck({ THREE, many, FADE, lo, U, now, live, LP, DS, lamp, wet, eyeAt }) {
  const { PI, sin, cos, max, min, floor, random, hypot } = Math, TAU = PI * 2, rr = (a, b) => a + (b - a) * random(), clamp = (x) => min(1, max(0, x));
  Object.assign(U, { uSB: { value: new THREE.Vector4(1e9, 0, 0, 0) } });   // x＝几秒开始收紧（之后剩下的全部一口气抽光）
  const strip = (n) => { const P = [], I = [], k = 64 / n; for (let i = 0; i < n; i++) { for (const [u, v] of [[0, -1], [1, -1], [1, 1], [0, 1]]) P.push(i * k, u, v); const a = i * 4; I.push(a, a + 1, a + 2, a, a + 2, a + 3); } return [P, I]; };
  const VS = (k, seg) => FADE + /* glsl */`
uniform vec4 uHO, uSB; attribute vec4 iA, iB, iC, iD; varying vec4 vL; varying vec3 vB;
vec2 jag(float i, float r) { vec2 o = vec2(0.0); float a = 1.0, f = 0.0625; for (int k = 0; k < 5; k++) { float q = i * f, j = floor(q + 0.001); o += (mix(h3(j + r).xy, h3(j + 1.0 + r).xy, clamp(q - j, 0.0, 1.0)) - 0.5) * a; a *= 0.66; f *= 2.0; r += 23.7; } return o; }   // 每一层的折角都刚好落在点上，转弯才是尖的
float rE, r0, dr, hot; vec3 E, N, B;
// 第 i 点（0＝最外面、64＝洞边）现在在哪；w＝那里多亮
vec3 on(float i, out float w) {
  bool br = iD.x > 0.0; float g = i / 64.0, m = br ? iD.x + g * iD.z : g, s = 1.0 - pow(1.0 - min(m, 1.0), 1.30), ra = mix(r0, rE, s), q = ra * ra - dr * (r0 * r0 - rE * rE) * 1.02, r = sqrt(max(q, rE * rE)), ov = max(rE * rE - q, 0.0) / (r0 * r0);   // 越里面掉得越快：整条被拉长
  float rs = max(uHO.w, 0.8) / 2.6, an = (6.0 + 4.0 * fract(iB.w * 7.7)) * rs * (1.0 / r - 1.0 / r0) + 1.9 * (1.0 - exp(-ov * 5.0)), c = cos(an), d = sin(an); vec3 er = E * c + B * d, et = B * c - E * d, p = er * r;
  float sq = r / ra, far = clamp((r - rE) / (r0 * 0.45), 0.0, 1.0), am = r0 * 0.150 * max(sq, 0.26) * (0.44 + 0.56 * far) * (1.0 - 0.30 * dr), wt = 1.0; vec2 j = jag(br ? iD.x * 64.0 : i, iB.w * 97.0) * smoothstep(0.0, 0.05, br ? iD.x : g);
  if (br) { float L = r0 * iD.z * 0.62 * sq * (0.15 + 0.85 * far) * pow(g, 0.85); j = j * (1.0 - 0.6 * g) + jag(i, iB.w * 97.0 + 211.0 + iD.y * 9.0) * (2.1 * iD.z * smoothstep(0.0, 0.05, g)); p += (N * sin(iD.y) + et * cos(iD.y)) * L; }
  p += (N * j.x + et * j.y) * am; if (!br) { vec2 z = jag(i * 4.0, iB.w * 61.0 + floor((uLT.x - iA.w) * 26.0) * 3.3); p += (N * z.x + er * z.y) * (uHO.w * 0.30 * smoothstep(3.4, 1.5, r / rE) * mix(0.42, 1.0, smoothstep(1.0, 1.12, r / rE))); }   // 快到洞边的那段一直噼啪乱跳，才不会像一条光滑的灯管
  p += uHO.xyz; if (iC.w > 0.5) { float up = smoothstep(0.34, 0.80, 1.0 - (r - rE) / max(r0 - rE, 1.0)); p.y = 0.35 + (p.y - 0.35) * up * up + abs(j.x + j.y) * am * 0.22 * (1.0 - up); wt = mix(0.42, 1.0, up); } p.y = max(p.y, 0.30);
  w = wt * (br ? iD.w * pow(1.0 - g, 0.7) : mix(1.0, 0.80, g)) * exp(-ov * 7.0) * (0.70 + 0.60 * h3(floor(i * 0.25) + iB.w * 53.0).y) * (1.0 + 1.3 * hot * smoothstep(1.7, 1.0, r / rE)); return p; }
// 在洞后面的光会被弯到旁边（离得越后面弯得越多），钻到黑的后面就不见
vec3 bend(vec3 p, inout float w, out vec4 sd) {
  vec3 e = (viewMatrix * vec4(p, 1.0)).xyz, c = (viewMatrix * vec4(uHO.xyz, 1.0)).xyz; sd = vec4(0.0); float zc = length(c); vec3 L = c / zc; float z = dot(e, L), k = z - zc; if (k > 0.0) { vec3 v = e - L * z; float b = max(length(v) * zc / z, 0.01), te = uHO.w * 1.16 * sqrt(clamp(k / (uHO.w * 2.2 + 1.0), 0.0, 1.0)), b2 = 0.5 * (b + sqrt(b * b + 4.0 * te * te)); e = L * z + v * (b2 / b); sd = vec4(v / max(length(v), 1e-4), 1.0); w *= mix(1.0, smoothstep(0.98, 1.14, b2 / max(uHO.w, 0.1)), smoothstep(0.0, uHO.w * 0.30 + 0.1, k)); } return e; }
void main() {
  float t = uLT.x - iA.w, td = max(0.0, (t - iC.x * 0.72) / iC.y), T = iC.x + iC.y; dr = td * td * (0.35 + 0.65 * td); { float x = max(0.0, (uLT.x - uSB.x) / 0.17); if (uLT.x > uSB.x) dr = dr + x * x * 1.05; } hot = smoothstep(0.05, 0.6, dr); bool ok = ${k ? 'uMir < 0.5 && ' : ''}t >= 0.0 && t < T + 0.06 && dr < 1.35 && iC.z > 0.0 && uHO.w > 0.05; gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vL = vec4(0.0); vB = vec3(0.0); if (!ok) return;
  vec3 e0 = iA.xyz - uHO.xyz; r0 = length(e0); E = e0 / r0; N = normalize(iB.xyz - E * dot(iB.xyz, E)); B = cross(N, E); rE = max(uHO.w * 1.10, 0.5); if (r0 < rE * 1.3) return;
  // 重复闪两三下：第一下最亮，之后分叉就暗了（真的雷也这样）
  vec3 h = h3(iB.w * 311.0); float t1 = 0.034, t2 = t1 + 0.048 + 0.040 * h.x, t3 = t2 + 0.045 + 0.050 * h.y, fl = step(t1, t) * exp(-(t - t1) * 30.0) + (0.55 + 0.35 * h.z) * step(t2, t) * exp(-(t - t2) * 26.0) + step(0.35, h.x) * 0.62 * step(t3, t) * exp(-(t - t3) * 22.0); fl = (0.13 + 1.10 * fl) * (iD.x > 0.0 ? mix(1.0, 0.45, smoothstep(t1 + 0.03, t2, t)) : 1.0); fl = mix(fl, 0.62, hot) * smoothstep(1.35, 1.0, dr);
  float i = position.x, w0, w1; vec3 p0 = on(i, w0), p1 = on(i + ${seg.toFixed(1)}, w1); float hd = t / 0.040, im = iD.x > 0.0 ? iD.x + i / 64.0 * iD.z : i / 64.0; if (im > hd) return; w0 *= mix(1.0, 2.2, smoothstep(0.12, 0.0, hd - im) * step(hd, 1.1));   // 冲过来的那一头最亮
  vec4 s0, s1; vec3 a = bend(p0, w0, s0), b = bend(p1, w1, s1); if (a.z > -2.5 || b.z > -2.5 || (s0.w * s1.w > 0.5 && dot(s0.xyz, s1.xyz) < 0.6)) return;   // 从洞的正后面穿过去的那一段：光分到两边，中间不能连成一条直线
  w0 *= smoothstep(6.0, 20.0, -a.z) * thru(p0); w1 *= smoothstep(6.0, 20.0, -b.z) * thru(p1);
  vec2 A = a.xy / -a.z, Q = b.xy / -b.z, d = Q - A; float ln = length(d), px = (uMir > 0.5 ? 2.4 : 1.0) * ${lo ? '2.0' : '1.0'} * 2.0 / (projectionMatrix[1][1] * 2160.0); d = ln > 1e-6 ? d / ln : vec2(1.0, 0.0); vec2 n = vec2(-d.y, d.x);
  float wm = ${k ? '0.95' : '0.150'} * (0.45 + 0.55 * iC.z) * (iD.x > 0.0 ? 0.62 : 1.0), g0 = min(wm / -a.z, ${k ? '0.0150' : '0.0032'}), g1 = min(wm / -b.z, ${k ? '0.0150' : '0.0032'}), m0 = max(g0, px * ${k ? '5.0' : '1.4'}), m1 = max(g1, px * ${k ? '5.0' : '1.4'}); w0 *= fl * (0.30 + 0.70 * g0 / m0); w1 *= fl * (0.30 + 0.70 * g1 / m1);
  float R = max(m0, m1) * ${k ? '4.5' : '7.0'}, x = position.y > 0.5 ? ln + R : -R, y = position.z * R, u = position.y; vec2 v = A + d * x + n * y; vL = vec4(x, y, ln, R); vB = vec3(m0, m1, 0.0); float sc = (0.55 + 0.45 * iC.z); vK = vec2(w0, w1) * sc; vHu = 0.22 * hueAt(p0) - 0.10 * uHC.w;
  float z = mix(-a.z, -b.z, u); vec4 cp = projectionMatrix * vec4(v * z, -z, 1.0); gl_Position = vec4(cp.xyz / cp.w, 1.0);   // 除好再交出去：线的宽窄才不会被远近拉歪
}`.replace('varying vec3 vB;', 'varying vec3 vB; varying vec2 vK;');
  const FS = (k) => /* glsl */`
varying vec4 vL; varying vec3 vB; varying vec2 vK;
void main() {
  float x = vL.x, y = vL.y, ln = vL.z, ox = max(max(-x, x - ln), 0.0), w = (y * y + ox * ox) / (vL.w * vL.w); if (w > 1.0) discard; w = (1.0 - w) * (1.0 - w);
  float u = clamp(x / max(ln, 1e-7), 0.0, 1.0), a = mix(vB.x, vB.y, u), q = y * y + a * a, l = 0.5 * a * a / q * ((ln - x) / sqrt((ln - x) * (ln - x) + q) + x / sqrt(x * x + q)) * w, br = mix(vK.x, vK.y, u);   // 一段直线发的光照到这个点有多少（接起来没有接缝）
  ${k ? 'vec3 c = mix(vec3(0.17, 0.14, 1.0), vec3(0.46, 0.34, 1.0), l) * (l * 0.72);' : 'vec3 c = vec3(0.33, 0.27, 1.0) * (l * 3.4) + vec3(0.95, 0.95, 1.0) * (l * l * 10.0);'}
  gl_FragColor = vec4(soft(c, ${k ? '0.9' : '1.0'}) * (br * spare(${k ? '3.0' : '0.6'})), ${k ? '0.0' : 'min(0.7, l * br * 0.8) * spare(0.6)'});`;
  const [P1, I1] = strip(lo ? 32 : 64), [P2, I2] = strip(16), CO = many(P1, I1, lo ? 7 : 20, 4, '被黑洞吸進去的雷', VS(0, lo ? 2 : 1), FS(0), 12.4), BR = many(P2, I2, lo ? 24 : 150, 4, '被黑洞吸進去的雷（分叉）', VS(0, 4), FS(0), 12.4), GL = many(P2, I2, lo ? 7 : 20, 4, '被黑洞吸進去的雷（外面的光）', VS(1, 4), FS(1), 11.4);   // 芯子也画在一般那层：搬去 4K 的细节层，满画面的细线会让显卡每格多花两毫秒（2026-12-26 量到的），拼成 4K 以后看起来差不多
  // 放进第一个空位；只画到最后一个还亮着的为止（没在用的也要算每个点，几万个点就是两毫秒）
  const put = (M, end, ...rows) => { const T = M.T || (M.T = new Array(M.n).fill(-1)), t = now(); let k = 0; for (let i = 0; i < M.n; i++) { if (T[i] < t) { k = i; break; } if (T[i] < T[k]) k = i; } T[k] = end; M.set(k, ...rows); let n = M.n; while (n > 1 && T[n - 1] < t) n--; M.m.geometry.instanceCount = n; M.end = max(M.end, end); M.m.visible = true; };

  // 雷从哪里来：断柱、断桥的顶；其他的是穹顶、墙、水面，现场挑
  const TIPS = [[-100, 18, 42], [103, 30, -20], [-97, 11, -62], [93, 8, 74], [-50, 73, 47], [50, 73, 47], [-50, 73, 0], [50, 73, 0], [-50, 73, -47], [50, 73, -47], [-50, 73, -94], [50, 73, -94]]; let due = 0, said = 0, lit = 0, last = -9;
  const nw = new THREE.Vector3(), cd = new THREE.Vector3();
  const strike = (x, y, z, k, w) => {   // k＝多大（0～1）、w＝1 贴着水面
    const C = U.uHO.value, n = U.uHN.value, t = now(), e = eyeAt(), sd = random(), tf = rr(0.15, 0.23), td = rr(0.26, 0.40) * (0.85 + 0.3 * k); cd.set(e.x - C.x, e.y - C.y, e.z - C.z).normalize(); if (cd.x * n.x + cd.y * n.y + cd.z * n.z < 0) cd.negate(); nw.set(n.x * 0.7 + cd.x + rr(-0.8, 0.8), n.y * 0.7 + cd.y + rr(-0.8, 0.8), n.z * 0.7 + cd.z + rr(-0.8, 0.8)).normalize();   // 转的方向跟盘子一样，再朝镜头歪一点才看得出在绕
    const A = [x, y, z, t], N = [nw.x, nw.y, nw.z, sd], Q = [tf, td, 0.35 + 0.65 * k, w]; const end = t + tf + td + 0.1; put(CO, end, A, N, Q, [0, 0, 1, 1]); put(GL, end, A, N, Q, [0, 0, 1, 1]);
    for (let i = lo ? 1 : floor(3.5 + 6 * k + random()); i > 0; i--) put(BR, end, A, N, Q, [floor(rr(0.03, 0.66) * 64) / 64, rr(0, TAU), rr(0.10, 0.32), rr(0.45, 0.95)]); if (!lo) for (let i = 0; i < 2; i++) put(BR, end, A, N, Q, [(2 + i) / 64, rr(0, TAU), rr(0.05, 0.10), 0.6]);   // 后面两根：碰到石头、水面的地方散开的小根
    for (let i = lo ? 2 : 8; i > 0; i--) DS.add([C.x, C.y, C.z, t + rr(0.02, 0.2)], [x - C.x + rr(-3, 3), max(0.2, y + rr(-2, 2)) - C.y, z - C.z + rr(-3, 3), rr(0.45, 0.8)], [rr(0.05, 0.13), 2, random(), 1.6]);   // 一点点火星跟着被吸走
    if (w) { LP.add([x, z, 15 + 13 * k, t], [0.34, 0.17 + 0.20 * k, random(), 0]); LP.add([x + (C.x - x) * 0.28, z + (C.z - z) * 0.28, 13 + 9 * k, t + 0.03], [0.42, 0.13 + 0.13 * k, random(), 0]); } else if (y < 40) LP.add([x, z, 20, t], [0.30, 0.22 * k, random(), 0]);
    if (k > 0.62 && t - lit > 0.13) { lit = t; const f = w ? 0.10 : 0.16; lamp(x + (C.x - x) * f, max(4, y + (C.y - y) * f), z + (C.z - z) * f, 24 + 14 * k, 2.0 * k, 1.6 * k, 4.4 * k, 0.24, 0.05); } live(tf + td + 0.1); };
  const pick = (e, first) => {   // 挑一个看得到的地方（e＝镜头）：水面、断柱断桥、远远的墙和穹顶、从镜头两边上面过来
    const C = U.uHO.value, q = first ? 0.7 : random(), a0 = Math.atan2(C.x - e.x, C.z - e.z); if (q < 0.30) { for (let i = 0; i < 8; i++) { const a = a0 + rr(-0.80, 0.80), d = rr(26, 120), x = e.x + sin(a) * d, z = e.z + cos(a) * d; if (hypot(x, z) < 124 && hypot(x - C.x, z - C.z) > 38 && wet(x, z)) return [x, 0.35, z, 1]; } }
    if (q < 0.48) { const T = TIPS[floor(random() * TIPS.length)], a = Math.atan2(T[0] - e.x, T[2] - e.z) - a0; if (cos(a) > 0.35) return [T[0] + rr(-2, 2), T[1] + rr(0, 3), T[2] + rr(-2, 2), 0]; }
    if (q < 0.66) { const s = random() < 0.5 ? -1 : 1, a = a0 + s * rr(0.75, 1.35), d = rr(48, 95), x = e.x + sin(a) * d, z = e.z + cos(a) * d, r = hypot(x, z), f = min(1, 138 / r); return [x * f, rr(34, 105), z * f, 0]; }
    const a = a0 + rr(-0.95, 0.95), h = rr(30, 215), R = h > 170 ? 135 : 146; return [sin(a) * R, h, cos(a) * R, 0]; };
  return { CO, BR, GL, tris: CO.n * (lo ? 64 : 128) + (BR.n + GL.n) * 32,
    // 黑洞开着的每一格都叫：g＝洞长到几成、dt＝这一格几秒、hit(x, z, 多大, 是不是水面, 要不要出声)＝外面负责波纹和声音
    storm(g, dt, hit) {
      const t = now(), e = eyeAt(); if (t - last > 0.3) { due = 1; U.uSB.value.x = 1e9; } last = t; due += dt * (3.2 + 15 * g * g) * (lo ? 0.45 : 1);
      for (let n = 0; due >= 1 && n < 3; n++) { due -= rr(0.7, 1.3); const [x, y, z, w] = pick(e, g < 0.02), k = clamp(random() ** 1.5 * 0.95 + 0.08 + (random() < 0.12 ? 0.3 : 0)), far = hypot(x - e.x, y - e.y, z - e.z), snd = t - said > 0.16 && (k > 0.42 || random() < 0.25); if (snd) said = t; strike(x, y, z, k, w); hit(x, z, k, w, snd ? clamp(k * 1.05 - far / 420) : -1); } },
    gulp() { U.uSB.value.x = now(); last = now(); }, get gone() { return now() - U.uSB.value.x; },   // 收紧：剩下的一口气抽光
    off() { U.uSB.value.x = 1e9; last = -9; for (const M of [CO, BR, GL]) { if (M.T) M.T.fill(-1); M.m.geometry.instanceCount = 1; const a = M.A[0].array; for (let i = 0; i < M.n; i++) a[i * 4 + 3] = -999; M.A[0].needsUpdate = true; } } };
}
