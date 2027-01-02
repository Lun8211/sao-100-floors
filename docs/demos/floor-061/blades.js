// 第 61 层：一根根真的草（2026-12-25）
//   以前一丛草是「一张立着的草的照片」：平视还行，从楼梯上往下看就是一条条平片，直直的边都露出来。
//   现在一丛＝好几根真的叶片：从根往上长、越到尖越往外弯、两头细中间宽，每根的高矮、深浅、往哪倒都不同；风吹过来一起伏下去。
//   哪里长、长多高照旧由 hill.js 决定（避开路、墙、花盆、门口…），这里只管「一丛长什么样、怎么受光」
//   精细度：脚边（一根三节）、近（两节）、近的远处（一节）、中（十几米外，一丛一米宽；两节 → 一节）、远（一丛三米宽）。远一点的叶片画宽一点，盖住的地方才一样多，也不会一闪一闪
//   草里的小花（雏菊、毛茛、三叶草、矢车菊）也是真的：细茎＋一朵七边的小花
import * as THREE from 'three';
import { NZ_U, NZ_GLSL } from './noise.js';
import { ZONE, HILL_N } from './grass.js';

const NL = '\n', { sin, cos, sqrt, PI } = Math;
const rng = (s) => { let a = s >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

// 一丛的网格：nb 根、一根 ns 节。position＝(左 -1 右 1 尖 0, 从根到尖 0～1, 第几根 × 8 ＋ 第几个点)
//   aR＝(根离丛心：横, 直, 高几成, 宽几成)；aS＝(往哪倒, 倒多少, 扭多少, 深浅)。同一颗种子＝同一丛，节数不同也长得一样（换级看不出来）
function clump(nb, ns, seed, keep = nb) {   // keep＝只要前几根（样子跟整丛的前几根一模一样）
  const R = rng(seed), P = [], A = [], B = [], I = [], T = ns === 3 ? [0, 0.36, 0.72, 1] : ns === 2 ? [0, 0.5, 1] : [0, 1], K = [];
  for (let k = 0; k < nb; k++) {
    const a = k * 2.39996 + (R() - 0.5) * 0.9, r = Math.min(1, sqrt((k + 0.5) / nb) * (0.8 + 0.4 * R())), q = R(), v = [cos(a) * r, sin(a) * r, (0.6 + 0.52 * R()) * (1 - 0.2 * r), 0.78 + 0.5 * R(), a + (R() - 0.5) * 2.6, 0.16 + 0.62 * q * q + 0.2 * r, (R() - 0.5) * 1.5, R()];
    K.push(k >= 3 && k < 6 ? [...K[k - 3].slice(0, 7), v[7]] : v);   // 第 3～5 根跟第 0～2 根同一个根：长花的那几丛，前三根是花、后三根是它们的茎；没花的丛在着色器里转到对面去
  }
  K.slice(0, keep).forEach((v, k) => {
    const b = P.length / 3; let n = 0;
    for (let j = 0; j <= ns; j++) for (const e of j < ns ? [-1, 1] : [0]) { P.push(e, T[j], k * 8 + n++); A.push(v[0], v[1], v[2], v[3]); B.push(v[4], v[5], v[6], v[7]); }
    for (let j = 0; j < ns; j++) { const q = b + j * 2; if (j < ns - 1) I.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); else I.push(q, q + 1, q + 2); }
  });
  return { P, A, B, I, n: ns * 2 + 1 };
}

// ZG＝石板边那条公式（hill.js 的 VS_EDGE）
// far＝慢慢换成少一节的样子：多出来的那个点拉到直线上，根放宽、中间收窄（盖住的面积一样；uGZm＝镜头拉近几倍，拉近时跟着推远）→ 换完了 hill.js 才真的换网格，看不到跳
//   MORPH＝[从几米, 到几米]：脚边三节 → 两节、近的两节 → 一节、中间那层两节 → 一节（2026-12-28：以前只有中间那层有，14～20 米。那时候一根草才十几二十点高，弯的那一点点不到三点）
export const MORPH = [[2.4, 3.8], [6.5, 9.5], [9.5, 13.5]];
// 远处根数减半：[从几米, 到几米, 留几根, 留下的宽几倍]；中间那层 15 → 8 根、远的那层 18 → 9 根（那么远一根只有一个像素宽，少一半、宽一倍，盖住的地方一样多）
export const THIN = [[36, 50, 8, 1.875], [85, 115, 9, 2]];
const VERT = (nv, far, few) => [   // few＝手机版（没有「根数减半」那两种）
  '{ vec3 P = iA.xyz; vec2 p = P.xz; vec4 z = grZone(p); float tl = floor(iB.w * 255.0 + 0.5), ly = floor(tl / 4.0), typ = tl - ly * 4.0, weed = step(0.9, iD.z), rr = iD.z * 1.275 * (1.0 - weed), y = position.y, y0 = y; int li = int(ly + 0.5); vec4 gl = uGL[li], gs = uGS[li];',
  '  vec3 V0 = uGE - P; float d = length(V0), f = (1.0 - smoothstep(0.68, 1.0, d / (gl.x * iC.w))) * smoothstep(gl.y, gl.z, d);',   // 远了慢慢变矮；中、远两层在前一层变稀的地方慢慢长出来
  '  float nE = eN(p * 0.55 + 17.0) * 0.6 + eN(p * 2.3 + 5.0) * 0.4, vq = iC.y * 1.25 + (nE - 0.5) * 0.3 + (eN(p * 8.0 + 3.0) - 0.5) * 0.06;',
  '  float e = mix(1.0 - smoothstep(0.5, 0.56, vq), iC.x < 0.1 ? 0.5 * (1.0 - smoothstep(0.62, 0.78, vq)) : 0.0, step(0.52, vq)); e = mix(e, 1.0, weed);',   // 石板上不长；只有边上少少几丛从缝里冒出来
  '  if (rr > 0.02) { float rq = rr + (gN(p * 0.055 + 3.0) * 0.5 + gN(p * 0.21 + 7.0) * 0.27 + gN(p * 0.9) * 0.14 + gN(p * 3.3 + 1.0) * 0.09 - 0.5) * 0.6; e *= 1.0 - smoothstep(0.31, 0.4, rq); }',   // 露出来的岩石上不长（跟地形着色器的 rkQ 同一条）
  '  float bare = smoothstep(0.34, 0.66, z.z) * (1.0 - weed); float h = iA.w * gs.w * f * e * (1.0 - (0.45 + 0.35 * step(0.3, iC.x)) * bare) * (0.76 + 0.44 * z.y + 0.12 * z.x);',
  '  h *= 1.0 - 0.08 * z.w * (1.0 - weed); if (h < 0.014) h = 0.0;',
  // ---- 第几根、根在哪 ----
  '  float kb = floor(position.z / 8.0 + 0.01), vi = position.z - kb * 8.0, a = iB.x * 6.28318, ca = cos(a), sa = sin(a), mr = iC.x > 0.5 ? -1.0 : 1.0; bool fl = typ > 0.5 && typ < 1.5, hd = fl && kb < 2.5, st = fl && kb > 2.5 && kb < 5.5;',
  '  float bk = !fl && kb > 2.5 && kb < 5.5 ? -1.0 : 1.0; vec2 q = vec2(aR.x * mr, aR.y) * bk; q = vec2(q.x * ca - q.y * sa, q.x * sa + q.y * ca);',
  '  vec2 l2 = vec2(cos(aS.x) * mr, sin(aS.x)) * bk; l2 = vec2(l2.x * ca - l2.y * sa, l2.x * sa + l2.y * ca);',
  '  float kh = st ? kb - 3.0 : kb, rad = iB.z * gl.w * gs.y, hr = fract(iD.w * 7.31 + kh * 0.618), hb = h * aR.z * (0.84 + 0.32 * hr) * (fl && !hd && !st ? 0.62 : 1.0);',
  far || nv !== 3 || few ? '  const float wd = 1.0;' : `  float tk = ly > 1.5 ? smoothstep(${THIN[1][0]}.0 * uGZm, ${THIN[1][1]}.0 * uGZm, d) : ly > 0.5 ? smoothstep(${THIN[0][0]}.0 * uGZm, ${THIN[0][1]}.0 * uGZm, d) : 0.0, wd = 1.0; if (kb > (ly > 1.5 ? ${THIN[1][2]}.0 : ${THIN[0][2]}.0) - 0.5) hb *= 1.0 - tk; else wd = mix(1.0, ly > 1.5 ? ${THIN[1][3].toFixed(3)} : ${THIN[0][3].toFixed(3)}, tk);`,
  '  vec3 N = vec3(iD.x * 2.0 - 1.0, 0.0, iD.y * 2.0 - 1.0); N.y = sqrt(max(0.05, 1.0 - dot(N.xz, N.xz))); vec3 up = normalize(mix(N, vec3(0.0, 1.0, 0.0), 0.6));',
  '  vec2 ro = q * rad; vec3 B0 = P + vec3(ro.x, -(N.x * ro.x + N.z * ro.y) / max(N.y, 0.4), ro.y) - up * 0.01, ld = normalize(vec3(l2.x, 0.0, l2.y) - N * dot(vec3(l2.x, 0.0, l2.y), N));',
  // ---- 风：从西边来，一阵一阵扫过草地（一道道波，走得比人快一点），草尖伏下去再弹回来；另外每根自己细细地抖 ----
  '  float t = uDTime, wv = sin(dot(p, vec2(0.42, 0.13)) - t * 1.25 + 2.6 * gN(p * 0.09 + 5.0)) * 0.5 + 0.5, slow = 0.35 + 0.65 * smoothstep(0.25, 0.8, gN(p * 0.018 - vec2(t * 0.09, 0.0)));',
  '  float gu = wv * wv * slow, bd = 0.06 + 0.5 * gu + 0.055 * sin(t * 4.3 + iC.x * 40.0 + kh * 2.1) * (0.4 + gu); if (ly > 0.5) bd *= 0.75;',
  // ---- 叶片：先往上，越到尖越往外弯（长度不变） ----
  '  vec3 be = ld * (aS.y * (st || hd ? 0.35 : 1.0) + (iB.y - 0.5) * 0.3) + vec3(1.0, 0.0, 0.28) * bd; float bl = min(length(be), 1.5), ty = hd ? 1.0 : y;',
  !far ? '  const float mf = 0.0;' : nv === 7 ? `  float mf = smoothstep(${MORPH[0].map((v) => v.toFixed(1) + ' * uGZm').join(', ')}, d); if (y0 > 0.1 && y0 < 0.5) y = mix(y, 0.5, mf); if (!hd) ty = y;`   // 三节 → 两节：第一个点移到一半高，第二个点（下面）移到一半高和尖的正中间
    : `  float mf = ly < 0.5 ? smoothstep(${MORPH[1].map((v) => v.toFixed(1) + ' * uGZm').join(', ')}, d) : ly < 1.5 ? smoothstep(${MORPH[2].map((v) => v.toFixed(1) + ' * uGZm').join(', ')}, d) : 0.0;`,
  far && nv === 7 ? '  vec3 pB = up * ty * (1.0 - 0.36 * bl * ty) + be * ty * ty * 0.92; if (!hd && y0 > 0.5 && y0 < 0.9) pB = mix(pB, up * (0.75 - 0.225 * bl) + be * 0.575, mf);' : '  vec3 pB = mix(up * ty * (1.0 - 0.36 * bl * ty) + be * ty * ty * 0.92, (up * (1.0 - 0.36 * bl) + be * 0.92) * ty, mf);',
  '  gPos = B0 + pB * hb; vec3 tg = normalize(up * (1.0 - 0.72 * bl * ty) + be * 1.84 * ty + up * 0.02);',
  '  vec3 vd = uGE - gPos; float dv = length(vd); vd /= dv; float ct = cos(aS.z), sw = sin(aS.z); vec3 fc = normalize(ld * ct + cross(up, ld) * sw), sd = normalize(cross(tg, fc)), sv = cross(vd, tg); float sl = length(sv); if (sl > 0.05) { sv /= sl; sd = normalize(sd + sv * (dot(sv, sd) < 0.0 ? -0.75 : 0.75)); }',   // 侧面对着镜头的叶片往镜头转一点：不会细成一条线，也不会一闪一闪
  '  float pf = (0.7 + 0.3 * min(1.0, y * 3.2)) * (1.0 - pow(y, 2.3)); if (typ > 2.5 && kb < 1.5) pf = y > 0.6 && y < 0.9 ? 1.15 : 0.32 * (1.0 - step(0.95, y)); if (st) pf = 0.42;',
  far && nv === 7 ? '  if (mf > 0.0 && y0 > 0.5 && y0 < 0.9) { float hp = st ? 0.21 : typ > 2.5 && kb < 1.5 ? 0.16 : 0.39858; pf = mix(pf, hp, mf); y = mix(y, 0.75, mf); }' : far ? '  if (mf > 0.0) { vec2 ab = st ? vec2(0.42) : typ > 2.5 && kb < 1.5 ? vec2(0.32) : vec2(0.7, 0.797); float ar = 0.5 * ab.x + ab.y; pf = mix(pf, y < 0.25 ? ar : 0.5 * ar, mf); }' : '',   // 野草：有一两根抽穗（细茎、靠近尖的地方鼓起来）
  '  float wb = gs.x * aR.w * (0.8 + 0.4 * hr) * (1.0 + gs.z * smoothstep(0.25, 1.0, d / gl.x)); wb = max(wb, dv * uGPx * 0.85) * wd * step(0.001, h);',
  '  vec3 fn = normalize(cross(sd, tg)); if (dot(fn, N) < 0.0) fn = -fn;',
  '  vTU = vec4(position.x, fract(aS.w + iD.w * 3.7), typ > 2.5 && kb < 1.5 ? 0.9 : step(0.9, fract(hr * 5.3 + z.x * 0.12)), 0.0);',
  `  if (hd) { float id = vi < 0.5 ? 0.0 : vi > ${(nv - 1.5).toFixed(1)} ? ${(nv - 1) / 2}.0 : mod(vi, 2.0) < 0.5 ? vi * 0.5 : ${nv}.0 - (vi + 1.0) * 0.5, an = (id + hr) * ${(2 * PI / nv).toFixed(5)}, gw = ${far || nv > 3 ? '1.0' : 'ly < 0.5 ? 1.35 : 1.0'};${!far ? '' : nv === 7 ? ' an = mix(an, (floor(id * 0.714286 + 0.5) + hr) * 1.256637, mf);' : ' an = mix(an, (floor(id * 0.6 + 0.5) + hr) * 2.094395, mf); gw = 1.0 + 0.35 * mf;'} vec3 fN = normalize(up * 0.75 + tg * 0.35 + vd * 0.55), u1 = normalize(cross(fN, vec3(0.31, 0.2, 0.93))), v1 = cross(fN, u1); float rf = max((0.012 + 0.008 * hr) * (0.6 + 0.4 * f), dv * uGPx * 1.4) * step(0.001, h); vec2 c7 = vec2(cos(an), sin(an)) * gw; gPos += (u1 * c7.x + v1 * c7.y) * rf; fn = fN; vTU = vec4(c7, hr, 1.0 + floor(fract(iD.w * 5.7) * 3.999)); }`,   // 小花：同样的点排成一朵朝天的小圆花
  '  else gPos += sd * position.x * wb * pf * 0.5;',
  '  gUp = normalize(mix(N, up, 0.3) + fn * 0.34 + sd * position.x * 0.4 * (1.0 - 0.5 * min(ly, 1.0)) + vec3(0.18 * gu * y, 0.0, 0.0)); vG = vec4(y, gu, 1.0 - smoothstep(3.0, 9.0, dv), d);',
  // 颜色＝脚下那块地：同一条公式，连地面一丛丛的明暗也跟着
  '  float cl = gN(p * 1.45 + 60.0) * 0.6 + gN(p * 4.3 + 14.0) * 0.4; vGTone = grTone(p, z, iC.z) * (0.76 + 0.48 * smoothstep(0.2, 0.8, cl)) * (0.86 + 0.28 * iD.w); if (iD.w > 0.93) vGTone = mix(vGTone, vec3(0.2, 0.175, 0.08), 0.5);',
  '  vGW = gPos; }',
  'vec3 objectNormal = gUp;'].join(NL);

const FRAG = [
  '{ float y = vG.x; gTip = smoothstep(0.04, 0.95, y); float s = vTU.x, tn = vTU.y; vec3 k;',
  '  if (vTU.w < 0.5) {',
  '    k = vGTone * mix(0.46, 2.0, gTip * (0.6 + 0.4 * gTip)) * (0.8 + 0.42 * tn) * mix(vec3(0.94, 1.0, 1.07), vec3(1.1, 1.01, 0.84), fract(tn * 7.3)) * (1.0 + 0.12 * s);',   // 草根暗、草尖亮；一根一根深浅不同
  '    k *= 1.0 + (0.26 * (1.0 - smoothstep(0.04, 0.24, abs(s))) - 0.06) * vG.z;',   // 近看有一条中脉
  '    k = mix(k, dot(k, vec3(0.3, 0.6, 0.1)) * vec3(1.55, 1.12, 0.5), 0.8 * vTU.z * (0.4 + 0.6 * gTip)); k *= 1.0 + 0.16 * vG.y * gTip;',   // 几根枯的
  '  } else {',   // 小花：雏菊、毛茛、三叶草、矢车菊
  '    float r = length(vTU.xy), an = atan(vTU.y, vTU.x), w = vTU.w; gTip = 1.0; float pt = 0.5 + 0.5 * cos(an * (w < 1.5 ? 11.0 : w < 2.5 ? 5.0 : 9.0)), ed = 1.0 - 0.4 * (1.0 - pt) * smoothstep(0.35, 0.9, r);',
  '    k = w < 1.5 ? mix(vec3(0.62, 0.36, 0.03), vec3(0.74, 0.73, 0.69) * ed, smoothstep(0.32, 0.42, r)) : w < 2.5 ? vec3(0.7, 0.47, 0.03) * (0.65 + 0.45 * smoothstep(0.1, 0.5, r)) * ed : w < 3.5 ? mix(vec3(0.5, 0.2, 0.36), vec3(0.66, 0.46, 0.6), r) * (0.75 + 0.4 * pt) : mix(vec3(0.16, 0.12, 0.36), vec3(0.2, 0.28, 0.66), smoothstep(0.1, 0.6, r)) * ed; k *= 0.9 + 0.2 * tn;',
  '  }',
  '  gDay = k; diffuseColor = vec4(grNight(k), 1.0); }'].join(NL);

// LY＝hill.js 的三层 [{ R, CAP, WS, IN }]；EDGE＝石板边公式的文字；night＝路灯照得到（map.js 的 addNightGround）
//   回 { M: [{ g, A, cap, n, mesh }] 近、近的省面版、中、远；U 要更新的数 }
export function buildBlades({ scene, camera, renderer, LY, EDGE, clock, half, night }) {
  // 一根多宽（米）、丛的半径＝宽几成、最远那头再宽几成、高几成
  const GS = [[0.0082, 0.34, 0.9, 1.0], [0.0150, 0.52, 1.0, 0.9], [0.040, 0.55, 0.8, 0.6]], SH = half ? [[6, 2], [6, 2], [9, 1], [9, 1]] : [[12, 3], [12, 2], [15, 2], [18, 1], [15, 1], [12, 1], [15, 1, THIN[0][2]], [18, 1, THIN[1][2]]], CAPS = half ? [1600, LY[0].CAP, LY[1].CAP, LY[2].CAP] : [6500, LY[0].CAP, LY[1].CAP, LY[2].CAP, LY[1].CAP, LY[0].CAP, LY[1].CAP, LY[2].CAP];   // 第 5、6 种＝中间那层、近的那层换完一节以后；最后两种＝中间、远的那层根数减半以后
  const U = { ...NZ_U, ...HILL_N, uDTime: clock, uGL: { value: LY.map((l) => new THREE.Vector4(l.R, l.IN[0], l.IN[1], l.WS)) }, uGS: { value: GS.map((v) => new THREE.Vector4(...v)) }, uGE: { value: new THREE.Vector3() }, uFs: { value: 0.1 }, uGA: { value: new THREE.Vector2(1, 1) }, uGPx: { value: 0.0006 }, uGZm: { value: 1 } };
  const mats = new Map(), matOf = (nv) => {   // 一根几个点决定小花怎么排，所以两节、三节各一支着色器
    if (mats.has(nv)) return mats.get(nv);
    const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>' + NL + 'attribute vec4 iA, iB, iC, iD, aR, aS; uniform float uDTime, uFs, uGPx, uGZm; uniform vec4 uGL[3], uGS[3]; uniform vec3 uGE; varying vec3 vGW, vGTone; varying vec4 vG, vTU; vec3 gUp, gPos;' + NL + ZONE + NL + EDGE)
        .replace('#include <beginnormal_vertex>', VERT(nv, !half && nv > 3, half)).replace('#include <begin_vertex>', 'vec3 transformed = gPos;')
        .replace('#include <shadowmap_vertex>', '#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0' + NL + 'worldPosition.xyz += gUp * uFs;' + NL + '#endif' + NL + '#include <shadowmap_vertex>');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>' + NL + 'varying vec3 vGW, vGTone; varying vec4 vG, vTU; vec3 gDay; float gTip; uniform vec2 uGA; uniform float uGrN;' + NL + 'vec3 grNight(vec3 c) { return mix(c, dot(c, vec3(0.3, 0.6, 0.1)) * vec3(0.76, 0.99, 1.06), 0.6 * uGrN) * (1.0 - 0.63 * uGrN); }')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>' + NL + 'reflectedLight.indirectDiffuse *= uGA.x; reflectedLight.directDiffuse *= uGA.y;')
        .replace('#include <map_fragment>', FRAG)
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>' + NL + 'normal = normalize(vNormal);')
        // 灯光：跟地面一样照「地的朝向」受光，所以草和地一起亮、一起暗；草尖才多吃一点斜照的光（黄昏薄薄一层金边），逆光时草尖透亮
        .replace('#include <lights_lambert_pars_fragment>', THREE.ShaderChunk.lights_lambert_pars_fragment.replace(/void RE_Direct_Lambert\([\s\S]*?\n}/, `
void RE_Direct_Lambert(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight) {
  vec3 L = directLight.direction; float nl = dot(geometryNormal, L), lo = 1.0 - smoothstep(0.12, 0.5, dot(L, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)), t2 = gTip * gTip;
  float w = max(nl, 0.0) * mix(0.8, 1.12, gTip) + t2 * mix(0.05, 0.085, lo) * smoothstep(-0.5, 0.4, nl), bk = pow(saturate(dot(geometryViewDir, -L)), 4.0);
  reflectedLight.directDiffuse += directLight.color * (w + t2 * bk * mix(0.2, 0.1, lo) * vec3(1.1, 1.05, 0.6)) * BRDF_Lambert(material.diffuseColor);
}`));
      if (night) night(sh, 'vGW', '(0.55 + 0.45 * gTip)', 'gDay', 0.5);   // 路灯照的是草本来的颜色（不是夜里压暗过的）：灯底下的草是暖暖的黄绿色，跟旁边的泥地一样亮
    };
    mat.customProgramCacheKey = () => 'blades-4-' + (half ? 'h' : '') + nv; mats.set(nv, mat); return mat;
  };
  const M = SH.map(([nb, ns, keep], k) => {
    const c = clump(nb, ns, k < 2 || k === 5 ? 4111 : k === 4 || k === 6 ? 4102 : k === 7 ? 4103 : 4100 + k, keep), g = new THREE.InstancedBufferGeometry(), F = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); F('position', c.P, 3); F('normal', c.P.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3); F('aR', c.A, 4); F('aS', c.B, 4); g.setIndex(c.I);
    const cap = CAPS[k], A = [Float32Array, Uint8Array, Uint8Array, Uint8Array].map((T, i) => { const a = new THREE.InstancedBufferAttribute(new T(cap * 4), 4, i > 0); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(['iA', 'iB', 'iC', 'iD'][i], a); return a; }); g.instanceCount = 0;
    const mesh = new THREE.Mesh(g, matOf(c.n)); mesh.name = 'grass'; mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.layers.set(1); mesh.renderOrder = -20; mesh.visible = false; mesh.raycast = () => {}; scene.add(mesh);   // 第 1 层：湖面倒影里不画；-20：先画草，被草盖住的地面就不用算颜色
    return { g, A, W: A.slice(1).map((a) => new Uint32Array(a.array.buffer)), cap, n: 0, mesh, tris: c.I.length / 3 };
  });
  const sz = new THREE.Vector2();
  return { M, U,
    put(m, e, i) { const n = m.n; if (n >= m.cap) return; const a = m.A[0].array, s = e.a, o = n * 4, q = i * 4; a[o] = s[q]; a[o + 1] = s[q + 1]; a[o + 2] = s[q + 2]; a[o + 3] = s[q + 3]; m.W[0][n] = e.B[i]; m.W[1][n] = e.C[i]; m.W[2][n] = e.D[i]; m.n = n + 1; },   // 把一格的第 i 丛放进去
    flush() { for (const m of M) { for (const a of m.A) { a.clearUpdateRanges(); a.addUpdateRange(0, m.n * 4); a.needsUpdate = true; } m.g.instanceCount = m.n; m.mesh.visible = m.n > 0; } },
    tick() { renderer.getDrawingBufferSize(sz); U.uGPx.value = (2 * Math.tan((camera.fov * PI) / 360)) / Math.max(200, sz.y * (NZ_U.uPxK ? NZ_U.uPxK.value : 1)); },   // 离一米时一个像素几米
    get tris() { return M.reduce((s, m) => s + m.n * m.tris, 0); } };
}
