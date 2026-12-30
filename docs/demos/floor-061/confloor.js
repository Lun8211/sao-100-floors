// confloor.js — 第 61 层 針葉島的林地（2026-12-27 整座重做）：接在地面那支着色器里（map.js 的 addGroundDetail），不另外多一支材质
//   textures/cn_floor.webp（isle_src/bake/con_floor.py 先算好，一格 0.34 米）：R＝松针有多厚、G＝青苔和草、B＝踩实的土路、A＝看得到几成天空（山壁、树冠、树干脚、木屋底下都算进去）
//   贴图只说「这里大概是什么」，边在哪里由着色器照草皮的高低去切，所以走近看是一根根松针压着青苔，不是糊糊的一片
import * as THREE from 'three';
import { RKL } from './rockplan.js';

const X0 = 732, Z0 = -414, W = 348, f = (v) => Number(v).toFixed(1);
const blank = () => { const t = new THREE.DataTexture(new Uint8Array([120, 90, 0, 200]), 1, 1); t.needsUpdate = true; return t; };
export const CON_FLOOR = {
  U: { u_cnF: { value: blank() }, u_ri: { value: RKL.map((D) => new THREE.Vector3(D.x, D.z, D.R * 1.45)) } },   // u_ri＝八座无名小岛在哪、多大
  DECL: `uniform sampler2D u_cnF; uniform vec3 u_ri[8]; bool cnB = false; float cnS = 1.0, cnK = 0.0; bool cnI = false, cnA = false; vec4 cnT = vec4(0.0);
vec3 cnNdl(vec2 p, float sd, float px) {   // 一层松针：一格一根（约 10 公分长、2 毫米粗，微微弯）。回［有没有、上面还是下面、这一根的号码］
  vec2 c = p / 0.115, ci = floor(c), f = fract(c) - 0.5; float a = tHash(ci + sd), b = tHash(ci + sd + 17.3), g = tHash(ci + sd + 41.7); f -= (vec2(b, g) - 0.5) * 0.34; a *= 6.2832; float ca = cos(a), sa = sin(a); f = vec2(ca * f.x + sa * f.y, ca * f.y - sa * f.x); f.y += (b - 0.5) * 1.1 * f.x * f.x; float w = 0.017 + 0.012 * g, aa = max(px / 0.115, 0.008);
  return vec3((1.0 - smoothstep(w, w + aa, abs(f.y))) * (1.0 - smoothstep(0.30 + 0.1 * b, 0.36 + 0.1 * b, abs(f.x))) * w / (w + 0.5 * aa), sign(f.y) * ca, fract(a * 7.7 + g));
}
vec4 cnPeb(vec2 p, float s, float sd, float px) {   // 一层小石子：一格最多一颗，椭圆、大小不一。回［有没有、往哪边斜（xy）、这一颗的号码］
  vec2 c = p / s, ci = floor(c), f = fract(c) - 0.5; float a = tHash(ci + sd), b = tHash(ci + sd + 19.1), g = tHash(ci + sd + 47.3), r = mix(0.15, 0.43, b * b); f -= (vec2(a, g) - 0.5) * (1.0 - 2.1 * r); float an = 6.2832 * fract(a * 5.3 + b), ca = cos(an), sa = sin(an); vec2 h = vec2(ca * f.x + sa * f.y, ca * f.y - sa * f.x); h.y *= 1.15 + 0.6 * g; h += 0.10 * r * sin(h.yx * 9.0 / r + 6.0 * a) * 0.4; float d = length(h) / r, aa = max(px / (s * r), 0.05);
  h.y *= 1.2; return vec4((1.0 - smoothstep(1.0 - aa, 1.0 + aa, d)) * step(0.30, fract(g * 9.7 + a)), vec2(ca * h.x - sa * h.y, sa * h.x + ca * h.y) / r, fract(b * 13.7 + g * 3.1));
}
/*CNR_D*/
vec3 cnFace(vec3 P, vec3 dX, vec3 dY, vec3 w, float s, out vec3 bn) {   // 真石头照片从三个方向贴：回［深浅（1＝平均）、粗细、0］；bn＝凹凸
  vec3 c = vec3(0.0), p = P * s, dx = dX * s, dy = dY * s; bn = vec3(0.0); const vec3 L = vec3(1.05, 1.62, 1.05);
  if (w.x > 0.01) { vec3 n = textureGrad(u_faceN, p.zy, dx.zy, dy.zy).xyz; c += w.x * vec3(dot(textureGrad(u_faceD, p.zy, dx.zy, dy.zy).rgb, L), n.z, 0.0); n.xy = n.xy * 2.0 - 1.0; bn += w.x * vec3(0.0, n.y, n.x); }
  if (w.z > 0.01) { vec3 n = textureGrad(u_faceN, p.xy, dx.xy, dy.xy).xyz; c += w.z * vec3(dot(textureGrad(u_faceD, p.xy, dx.xy, dy.xy).rgb, L), n.z, 0.0); n.xy = n.xy * 2.0 - 1.0; bn += w.z * vec3(n.x, n.y, 0.0); }
  if (w.y > 0.01) { vec3 n = textureGrad(u_faceN, p.xz, dx.xz, dy.xz).xyz; c += w.y * vec3(dot(textureGrad(u_faceD, p.xz, dx.xz, dy.xz).rgb, L), n.z, 0.0); n.xy = n.xy * 2.0 - 1.0; bn += w.y * vec3(n.x, 0.0, n.y); }
  return c;
}
/*CNR_D_END*/`,
  // 紧接在 sdK（几成是沙）后面：林子里咖啡色的地不是沙
  PRE: `cnA = vTW.y > -1.0 && abs(vTW.x - ${f(X0 + W / 2)}) < ${f(W / 2 - 1)} && abs(vTW.z - ${f(Z0 + W / 2)}) < ${f(W / 2 - 1)}; if (!cnA && vTW.y > -1.0) for (int i = 0; i < 8; i++) { vec2 q8 = abs(vTW.xz - u_ri[i].xy); if (max(q8.x, q8.y) < u_ri[i].z) { cnB = true; cnA = true; break; } } cnI = cnA && vRock < 1.5 && vTW.y > 0.2;
if (cnI) { vec3 nq0 = normalize(vTN); vec2 qSl = vTW.xz - 1.6 * nq0.xz * vTW.y; if (cnB) cnT = vec4(0.5, 0.95 * smoothstep(-0.02, 0.06, vColor.g - vColor.r) , 0.0, 0.80); else cnT = textureGrad(u_cnF, (vTW.xz - vec2(${f(X0)}, ${f(Z0)})) / ${f(W)}, dFdx(vTW.xz) / ${f(W)}, dFdy(vTW.xz) / ${f(W)}); sdK *= 1.0 - smoothstep(1.9, 2.8, vTW.y + 1.1 * (tNoise(qSl * 0.45 + 3.0) - 0.5) + 0.7 * (tNoise(qSl * 2.1) - 0.5) + 0.35 * (tNoise(qSl * 9.0) - 0.5)); sdK *= 1.0 - smoothstep(0.17, 0.30, 1.0 - nq0.y); }`,
  COLOR: `if (cnI) {
  float pc = fwidth(vTW.x) + fwidth(vTW.z), c1 = 1.0 - smoothstep(0.25, 1.1, pc), c3 = 1.0 - smoothstep(0.012, 0.06, pc); vec2 q = vTW.xz, qX = sdx, qY = sdy, qS2 = vTW.xz - 1.6 * normalize(vTN).xz * vTW.y;
  { vec3 nq = normalize(vTN); if (1.0 - nq.y + 0.16 * (tNoise(q * 1.7) - 0.5) > 0.34) { bool sX = abs(nq.x) > abs(nq.z); q = (sX ? vTW.zy : vTW.xy) + 31.0; qX = sX ? gwX.zy : gwX.xy; qY = sX ? gwY.zy : gwY.xy; } }   // 陡坡：花纹从侧面贴，不然会拉成一条条
  cnK = (1.0 - rkE) * (1.0 - tPk) * (1.0 - sdK * (1.0 - step(2.8, vTW.y))) * smoothstep(1.6, 2.9, vTW.y + 1.1 * (tNoise(qS2 * 0.45 + 3.0) - 0.5) + 0.7 * (tNoise(qS2 * 2.1) - 0.5) + 0.35 * (tNoise(qS2 * 9.0) - 0.5));
  float stF = smoothstep(0.17, 0.30, 1.0 - normalize(vTN).y); cnK = max(cnK, (1.0 - rkE) * (1.0 - tPk) * stF * smoothstep(0.35, 0.8, vTW.y));
  if (cnK > 0.01) {
    mat2 r2 = mat2(0.62, -0.785, 0.785, 0.62); vec4 ta = textureGrad(uTurf, q / 1.55, qX / 1.55, qY / 1.55), tb = textureGrad(uTurf, r2 * q / 0.94 + 0.31, r2 * qX / 0.94, r2 * qY / 0.94); float mx = smoothstep(0.35, 0.65, tNoise(q * 1.3 + 9.0)), hN = mix(ta.x, tb.x, mx), n1 = tNoise(q * 0.62 + 3.0), n2 = tNoise(q * 2.7 + 21.0), n3 = tNoise(q * 9.0 + 5.0);
    // 松针：旧的灰褐、新掉的橘褐，一片一片深浅；中间夹一点碎枝和松果
    float w1 = tNoise(q * 0.19 + 71.0), w2 = tNoise(q * 0.83 + vec2(5.0, 33.0)), lf = clamp(0.5 + 1.5 * (0.6 * w1 + 0.4 * w2 - 0.5) + 0.35 * (n3 - 0.5), 0.0, 1.0), hu = smoothstep(0.60, 0.74, 0.55 * tNoise(q * 0.31 + 13.0) + 0.45 * n2 + 0.12 * (n3 - 0.5));   // lf＝新掉的多不多、hu＝露出来的黑土
    vec3 nd = mix(vec3(0.088, 0.062, 0.042), vec3(0.186, 0.112, 0.060), lf); nd = mix(nd, vec3(0.046, 0.034, 0.025), 0.75 * hu); nd *= mix(1.0, 0.62 + 0.80 * hN, c3 * 0.45 + 0.1) * (0.86 + 0.28 * n3);
    vec2 bN = vec2(0.0), bP = vec2(0.0), bM = vec2(0.0); float kN = 1.0 - smoothstep(0.0035, 0.016, pc);   // 站近了：一根根松针，六层叠着
    if (kN > 0.01) { nd *= mix(1.0, 0.62, kN); float px5 = 0.5 * pc; for (int k = 0; k < 6; k++) { float fk = float(k), an = fk * 1.047 + 0.3; vec2 u = mat2(cos(an), -sin(an), sin(an), cos(an)) * q * (1.0 + 0.07 * fk) + fk * 3.71; vec3 L = cnNdl(u, fk * 13.0, px5); float o = L.x * kN * (1.0 - 0.7 * hu) * step(0.12, L.z + 0.5 * lf); vec3 ncol = mix(vec3(0.150, 0.098, 0.058), vec3(0.330, 0.195, 0.095), fract(L.z * 5.3)) * (0.45 + 0.13 * fk) * mix(0.8, 1.15, lf); ncol = mix(ncol, vec3(0.130, 0.145, 0.050) * (0.6 + 0.1 * fk), step(0.93, L.z)); nd = mix(nd, ncol, o); bN = mix(bN, vec2(sin(an), cos(an)) * L.y * 0.9, o); } }
    { vec2 cq = r2 * q * 1.7, ci = floor(cq), cf = fract(cq) - 0.5; float h = tHash(ci), h2 = tHash(ci + 41.0); cf -= (vec2(h, h2) - 0.5) * 0.6; float an = h * 6.283; cf = mat2(cos(an), -sin(an), sin(an), cos(an)) * cf; float tw = step(0.62, h2) * (1.0 - smoothstep(0.008, 0.02, abs(cf.y + 0.05 * sin(cf.x * 9.0)))) * step(abs(cf.x), 0.16 + 0.2 * h) * c3; nd = mix(nd, vec3(0.13, 0.105, 0.085) * (0.6 + 0.8 * n3), tw * 0.85); float pn = step(h2, 0.10) * (1.0 - smoothstep(0.028, 0.045, length(cf * vec2(0.8, 1.2)))) * c3; nd = mix(nd, vec3(0.12, 0.068, 0.036) * (0.45 + 1.1 * fract(cf.x * 95.0 + cf.y * 30.0)), pn); }
    // 青苔：树荫里是绒绒的一垫一垫；透光的地方是草（留着原来的草皮）
    float mz = smoothstep(0.50, 0.66, 0.62 * tNoise(q * 0.13 + 51.0) + 0.38 * tNoise(q * 0.41 + 17.0)), slM = smoothstep(0.05, 0.15, 1.0 - normalize(vTN).y), kg = max(cnT.g, max(max(0.62 * mz, 0.60 * stF), 0.50 * slM)) + (0.42 * (0.5 - hN) + 0.34 * (n2 - 0.5) + 0.2 * (n3 - 0.5)) * mix(0.35, 1.0, c1), gk = smoothstep(0.42, 0.56, kg), sun1 = smoothstep(0.5, 0.72, cnT.a);
    vec3 ms = mix(vec3(0.030, 0.048, 0.010), vec3(0.122, 0.158, 0.034), clamp(0.5 * n2 + 0.35 * n3 + 0.3 * hN, 0.0, 1.0)) * (0.72 + 0.5 * tNoise(q * 31.0) * c3); vec3 gr1 = mix(ms, diffuseColor.rgb * 0.92, sun1 * smoothstep(0.0, 0.02, grK));
    if (kN > 0.01 && gk > 0.01) { vec3 g0 = gr1; for (int k = 0; k < 4; k++) { float fk = float(k), an = fk * 0.83 + 0.9; vec2 u = mat2(cos(an), -sin(an), sin(an), cos(an)) * q * 2.6 + fk * 5.17; vec3 L = cnNdl(u, fk * 11.0 + 60.0, 1.3 * pc); vec3 mc = g0 * mix(0.55, 1.75, (fk + L.z) * 0.22) + vec3(0.006, 0.010, 0.0) * L.z; gr1 = mix(gr1, mc, L.x * kN * 0.85); bM = mix(bM, vec2(sin(an), cos(an)) * L.y * 0.8, L.x); } gr1 *= mix(1.0, 0.92, kN); }
    vec3 c = mix(nd, gr1, gk);
    // 路：踩得发亮的土，嵌着小石子；边上松针压过来
    float kd = (1.0 - stF) * smoothstep(0.42, 0.6, cnT.b + (0.3 * (n2 - 0.5) + 0.25 * (n3 - 0.5)) * c1); vec3 dt = mix(vec3(0.115, 0.084, 0.056), vec3(0.205, 0.158, 0.108), n1 * 0.6 + 0.4 * n3) * (0.86 + 0.28 * tNoise(q * 27.0)); { vec2 gq = r2 * q; float px6 = 0.5 * pc, cl1 = smoothstep(0.35, 0.65, tNoise(q * 0.9 + 77.0)); dt *= mix(1.0, 0.80 + 0.4 * tNoise(q * 61.0), c3); for (int k = 0; k < 3; k++) { float fk = float(k), sz = k == 0 ? 0.030 : k == 1 ? 0.062 : 0.135, on = 1.0 - smoothstep(sz * 0.10, sz * 0.42, pc); if (on <= 0.0) continue; vec4 P = cnPeb(k == 1 ? gq : q + fk * 3.3, sz, fk * 23.0, px6); P.x *= on * (k == 2 ? step(0.45 - 0.2 * cl1, P.w) : step(0.25 + 0.3 * (1.0 - cl1), P.w)); vec2 nb = k == 1 ? P.yz * r2 : P.yz; float dm = clamp(dot(P.yz, P.yz), 0.0, 1.0); vec3 pc1 = mix(mix(vec3(0.135, 0.128, 0.120), vec3(0.235, 0.205, 0.168), P.w), vec3(0.165, 0.110, 0.080), step(0.86, P.w)) * (1.08 - 0.55 * dm * dm) * (0.8 + 0.4 * n3); dt = mix(dt, pc1, P.x); bP = mix(bP, nb * 1.1, P.x); } } c = mix(c, dt, kd);
    grDay = c; grDry = max(grDry, cnK); diffuseColor.rgb = mix(diffuseColor.rgb, grNight(c) * mix(1.0, mix(0.44, 0.08 + 0.80 * hN, 1.0 - smoothstep(0.02, 0.16, pc)) * mix(0.80, 1.25, gk) * (0.8 + 0.4 * n2), uGrN), cnK);
    pvTn.xy += ((mix(ta.yz, tb.yz, mx) * 2.0 - 1.0) * mix(0.9, 0.35, kd) + vec2(tNoise(q * 2.7 + vec2(20.88, 21.0)) - n2, tNoise(q * 2.7 + vec2(21.0, 20.88)) - n2) * 1.6 * c1 * (1.0 - 0.85 * smoothstep(0.010, 0.07, pc))) * cnK + (bN * (1.0 - gk) + bM * gk * kN) * (1.0 - kd) * cnK + bP * kd * cnK;
  }
  cnS = mix(1.0, 0.16 + 1.12 * cnT.a, smoothstep(1.2, 3.5, vTW.y));
}`,
  LIGHT: `if (cnA) { reflectedLight.indirectDiffuse *= cnS; reflectedLight.indirectSpecular *= cnS; }`,
  // 岩石：插在 mtmat.js 的 COLOR 最后面（hookcon.py ⑧）
  ROCK: `  if (cnA) {   // 針葉島的岩石（2026-12-27）：站近了细裂纹收一半（不然大石头像揉皱的纸）、橘黄的地衣淡一点；背阴的、朝天的地方一层绒绒的青苔
    float yS = dot(vn.xz, vec2(0.72, 0.69)) > 0.0 ? -vTW.y : vTW.y;   // 往这边倒的坡要反过来加，不然刚好抵消，青苔会拉成一条条
    float sK = 0.6 * (1.0 - smoothstep(0.02, 0.14, pxM)), ck0 = 1.0 - mtDo; rk *= mix(1.0, 1.0 / mix(0.4, 1.0, smoothstep(0.05, 0.75, mtDo)), 0.8 * sK); dn *= 1.0 - 0.8 * sK; mtDo = mix(mtDo, 1.0, 0.75 * sK);
    float og = clamp(2.2 * (rk.r - 1.35 * rk.b) / max(rk.r, 0.001), 0.0, 1.0); rk = mix(rk, vec3(0.97, 1.0, 0.88) * dot(rk, vec3(0.36, 0.5, 0.14)), 0.65 * og * (1.0 - gr));
/*CNR_R*/
    float nR = (1.0 - smoothstep(0.03, 0.22, pxM)) * (1.0 - gr);   // 站近了（一个像素不到 3 公分）：换成照片的石面；远了照旧看大裂缝
    if (nR > 0.01) {
      vec3 w3 = cgW(vn), b1, b2 = vec3(0.0), Pq = vTW + 0.55 * (vec3(tNoise(vTW.xz * 0.31 + 3.0), tNoise(vTW.zy * 0.31 + 9.0), tNoise(vTW.xy * 0.31 + 5.0)) - 0.5);   // 轻轻扭一下：看不出一格一格重复
      vec3 f1 = cnFace(Pq, mtDx, mtDy, w3, 1.0 / 3.4, b1), f2 = vec3(1.0, 0.5, 0.0); float kF = 1.0 - smoothstep(0.004, 0.03, pxM);
      if (kF > 0.0) { f2 = mix(f2, cnFace(Pq.zxy * vec3(1.0, 1.0, -1.0) + 1.7, mtDx.zxy * vec3(1.0, 1.0, -1.0), mtDy.zxy * vec3(1.0, 1.0, -1.0), w3.zxy, 1.0 / 0.83, b2), kF); b2 = vec3(b2.y, -b2.z, b2.x) * kF; }
      float B1 = tNoise(vTW.xz * 0.17 + yS * vec2(0.13, 0.09) + 21.0), B2 = tNoise(vTW.xz * 0.9 + yS * vec2(0.7, 0.5) + 2.0), ly = vTW.y - 0.085 * vTW.x + 0.06 * vTW.z, bd = tNoise(vec2(ly * 1.7 + 1.3 * B2, 3.0)) * 0.6 + tNoise(vec2(ly * 5.3 + 2.0 * B1, 9.0)) * 0.4;   // 岩层：整座岛朝同一边斜
      vec3 cl = mix(vec3(0.142, 0.139, 0.135), vec3(0.252, 0.228, 0.194), smoothstep(0.25, 0.75, 0.55 * B1 + 0.45 * bd)); cl = mix(cl, vec3(0.205, 0.158, 0.115), 0.45 * smoothstep(0.60, 0.80, 0.6 * B2 + 0.4 * bd) * smoothstep(0.35, 0.6, B1));   // 冷灰、暖灰、一点点铁锈
      float ckM = smoothstep(0.58, 0.76, tNoise(vTW.xz * 0.23 + yS * vec2(0.17, 0.21) + 61.0)), q1 = mix(max(f1.x, 0.80 + 0.22 * (f1.x - 0.80)), f1.x, 0.75 * ckM), tn = pow(clamp(q1, 0.0, 2.0), 1.7) * pow(clamp(f2.x, 0.0, 2.0), 0.9), big = clamp(0.62 + 0.5 * mtDo, 0.0, 1.12);
      cl *= tn * big * (0.84 + 0.32 * bd); float cvx = vRock > 4.5 ? clamp((vColor.b - 0.270588) * 3.69565, -1.0, 1.0) : 0.0, gd = vRock > 4.5 ? clamp(vColor.g * 3.69565, 0.0, 1.0) : 1.0; cl *= 1.0 + 0.55 * max(cvx, 0.0) + 0.5 * min(cvx, 0.0);   // 棱边磨亮、凹处暗（concarve.js 算好的）
      float lw = smoothstep(0.62, 0.72, tNoise(vTW.xz * 1.3 + yS * vec2(0.9, 1.1) + 40.0) * 0.55 + tNoise(vTW.xz * 5.7 + yS * vec2(4.1, 4.9)) * 0.45); cl = mix(cl, vec3(0.30, 0.315, 0.275) * (0.6 + 0.4 * f2.x), 0.38 * lw);   // 灰白的地衣一小片一小片
      float sv = smoothstep(0.35, 0.65, 1.0 - vn.y), hz = vTW.x * w3.z + vTW.z * w3.x, rn = smoothstep(0.55, 0.8, tNoise(vec2(hz * 0.55, vTW.y * 0.05 + 7.0)) * 0.6 + tNoise(vec2(hz * 2.3, vTW.y * 0.11)) * 0.4) * sv; cl *= mix(vec3(1.0), vec3(0.52, 0.54, 0.56), 0.7 * rn);   // 雨水往下流的黑痕
      { float gs = (1.0 - smoothstep(0.0, 1.0, gd + 0.55 * (B2 - 0.5) + 0.25 * (f1.x - 1.0))); cl = mix(cl, mix(vec3(0.060, 0.045, 0.030), vec3(0.052, 0.066, 0.022), smoothstep(0.35, 0.65, B2)) * (0.5 + 0.6 * f2.x), 0.8 * gs); mtDo *= 1.0 - 0.35 * gs; }   // 贴地那一圈：溅上来的土、爬上来的青苔
      rk = mix(rk, cl, nR); dn = mix(dn, b1 * mix(0.75, 1.2, ckM) + b2 * 0.55 + dn * 0.3 + vec3(0.0, 0.22 * (bd - 0.5) * sv, 0.0), nR); mtDo = mix(mtDo, clamp(0.35 + 0.65 * mtDo, 0.0, 1.0) * mix(0.72, 1.0, smoothstep(0.55, 0.95, f1.x)), nR);
    }
/*CNR_R_END*/    if (vRock > 4.5) { float cA = (vColor.r - 0.270588) * 3.69565, wF = clamp(vRock - 5.0, 0.0, 1.0); rk *= 1.0 + 0.55 * cA; mtDo *= 1.0 + cA; if (wF > 0.01) { wF *= 1.0 - 0.7 * gr; rk *= mix(vec3(1.0), vec3(0.40, 0.43, 0.44), wF); mtWet = 0.8 * wF; } }   // conrock.js：顶点颜色＝凹处多暗（69/255＝不变）、6＝瀑布旁边湿的
    vec4 cm = textureGrad(u_cnF, (vTW.xz - vec2(${f(X0)}, ${f(Z0)})) / ${f(W)}, mtDx.xz / ${f(W)}, mtDy.xz / ${f(W)}); float m1 = tNoise(vTW.xz * 0.42 + yS * vec2(0.31, 0.23) + 7.0), m2 = tNoise(vTW.xz * 3.3 + yS * vec2(2.1, 2.9)), m3 = tNoise(vTW.xz * 17.0 + yS * vec2(13.0, 11.0)), nk = 1.0 - smoothstep(0.004, 0.03, pxM), m4 = mix(0.5, tNoise(vTW.xz * 63.0 + yS * vec2(47.0, 53.0)), nk);
    float mo = smoothstep(0.52, 0.70, 0.10 + 0.34 * vn.y + 0.38 * (1.0 - cm.a) + 0.80 * (m1 - 0.5) + 0.46 * (m2 - 0.5) + 0.30 * (m3 - 0.5) + 0.16 * (m4 - 0.5) + 0.34 * ck0) * smoothstep(1.6, 4.2, vTW.y + 2.0 * (m2 - 0.5)) * (1.0 - gr);
    rk = mix(rk, mix(mix(vec3(0.018, 0.029, 0.007), vec3(0.092, 0.116, 0.030), clamp(0.3 * m2 + 0.42 * m3 + 0.62 * (m4 - 0.5) + 0.16 * vn.y + 0.12, 0.0, 1.0)), vec3(0.088, 0.074, 0.030) * (0.5 + m3), 0.55 * smoothstep(0.55, 0.8, m2 * 0.6 + m1 * 0.4)) * (0.75 + 0.5 * m1), 0.92 * mo); dn = mix(dn, vec3(m3 - 0.5 + 1.2 * (m4 - 0.5), 0.6 * (m2 - 0.5), m2 - 0.5 - 1.2 * (m4 - 0.5)) * 0.8, 0.6 * mo); mtDo = mix(mtDo, 0.72 + 0.5 * (m3 - 0.5) + 0.5 * (m4 - 0.5), 0.7 * mo); mtWet *= 1.0 - 0.8 * mo;
    if (!cnI) cnS = mix(1.0, 0.36 + 0.76 * cm.a, smoothstep(2.0, 6.0, vTW.y));   // 树冠底下的石头：天光也少
  }
`,
  load(renderer) { if (CON_FLOOR.on) return; CON_FLOOR.on = true; const t = new THREE.TextureLoader().load(new URL('./textures/cn_floor.webp', import.meta.url).href, () => { t.needsUpdate = true; renderer.initTexture(t); const o = CON_FLOOR.U.u_cnF.value; CON_FLOOR.U.u_cnF.value = t; o.dispose(); }, undefined, () => console.warn('針葉島：林地贴图没载到')); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; },
};
