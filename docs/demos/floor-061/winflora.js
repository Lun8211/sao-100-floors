// 第 61 层：窗台花箱里的花（2026-12-25 重做）
//   以前是几张弯弯的花丛照片前后叠着，从旁边、从下面看就是纸板。现在一箱＝三丛真的叶子（bloom.js，跟街上花盆同一种长法）+ 一朵朵有梗的花头 + 从箱沿垂下来的常春藤
//   整座城的窗台共用同一份形状（实例）：叶子多宽、花头多大、是球还是喇叭、开几朵、什么颜色，由着色器照「这一箱是哪种花」（aKind）变出来
//   parts.js 照旧一扇窗一个地画，远近换级也照旧用 PART_DIST 的点阵慢慢换；近看版和省面版是同一箱（同一串位置，省面版少几片叶子、花头少几面）
import * as THREE from 'three';
import { floraLight, floraUniforms, UVR } from './flora.js';
import { bush, vines, florets } from './bloom.js';

const { sin, cos, hypot, abs, sqrt, PI } = Math, unit = (a) => { const l = hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// 合图上要用到的几格：0～4 花头（顺序＝map.js 的 FLOWER_HEX：红、粉、白、紫蓝、黄橙，实例的 aKind 就是这个号码）、5～9 那种花的叶子、10 常春藤、11 叶子毯、12 小茎（白布）、13 红的小花、14 蓝的小花
const RECTS = ['hRed', 'hPink', 'hDaisy', 'hBlue', 'hSun', 'oneR', 'oneO', 'oneO', 'oneH', 'oneO', 'oneI', 'carL', 'white', 'fRed', 'fBlue'];
// 每种花：[花头半径（米）, 一箱几朵（最多 24）, 是不是球, 花心高几成]；叶子比样板宽几成；颜色从 A 到 B 之间挑
const HEAD = [[0.054, 13, 1, 0.84], [0.047, 24, 0, -0.55], [0.038, 24, 0, 0.14], [0.084, 8, 1, 0.8], [0.046, 21, 0, 0.5]], LEAFW = [1.25, 0.92, 0.45, 1.05, 0.55], COL = [['#a80f16', '#e2352c'], ['#d9568f', '#f4a3c2'], ['#efece4', '#f4f1ea'], ['#5872cf', '#cbb6ec'], ['#ec8a10', '#f8c63a']];
const NB = 13, CHIP = 40;   // 前 13 朵近看多长一层真的小花（只有红、紫蓝两种球状的会开）

// 花箱里的一丛花。本地座标：x＝沿箱子 -0.5～0.5（会乘箱子的宽）、y＝离箱口多高（米）、z＝往墙外（箱子前沿 0.16、背后 -0.16，再后面就是窗台和墙）
//   每个点多带：aWf＝(哪一类：0 花头 1 这种花的叶子 2 常春藤 3 叶子毯 4 小茎 5 球上的小花, 第几朵, 会摇多远（米）, 深浅)
//   aHd＝花头：(从花心往外的方向, 第几圈)；球上的小花：(离花心几个半径, 深浅)；叶子：(离中脉多远, 离叶柄的 x)
//   lite：0 近看、0.5 每一片叶子都在、一片两面（十来米）、1 省面版（十几米外）、2 更省的（二十几米外：叶子剩四分之一、放大，花头四片）
export function windowFlowers(lite = 0, chipN = CHIP, chipS = 0.31) {   // chipN、chipS＝一颗花球上几朵小花、一朵多大
  const P = [], N = [], U = [], W = [], D = [], I = [], FZ = [], lv = +lite; let fz = false;   // FZ＝这个点有没有从窗户那边翻到街这边（背面没人看，叶子和花都翻到前面来才够密）
  const put = (x, y, z, n, u, v, w, d) => { const s = fz ? -1 : 1; P.push(x, y, Math.max(-0.148, z * s)); N.push(n[0], n[1], n[2] * s); U.push(u, v); W.push(w[0], w[1], w[2], w[3]); D.push(d[0], d[1], d[2] * s, d[3]); FZ.push(fz); return P.length / 3 - 1; };
  const rank = (i, c) => ((i * 5 + 2 + c) % 8) * 3 + c;   // 三丛的花轮流编号：开得少的花（绣球 8 朵、天竺葵 13 朵）也平均散在整箱，不会全挤在下面
  const o = {
    an: null, fi: -1, st: 0, vb: 0, clump: 0,
    v(x, y, z, nx, ny, nz, c, tile, u, v, amp, ph, lx = 0, ly = 0, lz = 0) { const k = tile === 'oneI' ? 2 : tile === 'carL' ? 3 : tile === 'white' ? 4 : 1; fz = k === 1 && o.an[2] < -0.05 && abs(o.an[0] * 97.3) % 1 < 0.75; return put(x, y, z, [nx, ny, nz], u, v, [k, k === 2 ? o.vb + o.st : k !== 4 ? -1 : o.fi >= 0 ? rank(o.fi, o.clump) : -2 - o.vb - o.st, amp, c[1]], [lx, ly, lz, o.an ? x - o.an[0] : 0]); },
    t(a, b, c) { if (FZ[a]) I.push(a, c, b); else I.push(a, b, c); },
    head(f) {   // 一朵花头：中心一点 + 两圈；球还是喇叭由着色器变
      fz = false; if (f.p[2] < -0.03) { f.p[2] = 0.02 - f.p[2]; f.n[2] = abs(f.n[2]); f.out[2] = abs(f.out[2]); }
      const id = rank(o.fi, o.clump), core = lv < 1 && id < NB ? 10 : 0, n = unit([f.n[0], f.n[1] + 0.05, f.n[2] + 0.12]), a0 = unit(cross(abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], n)), b0 = cross(n, a0), S = lv > 1 ? 4 : lv === 1 ? 6 : lite ? 7 : 9, b = P.length / 3, amp = f.amp * 1.2, up = 0.86 + 0.18 * Math.max(0, f.out[1]), rings = lv > 1 || (lv === 1 && id >= NB) ? [0, 2] : [0, 1, 2], fat = lv > 1 ? 1.14 : 1, wob = (q, j) => 0.93 + 0.15 * (((q * 0.618 + j * 0.37 + f.sd) % 1 + 1) % 1), dir = (x, y) => [a0[0] * x + b0[0] * y, a0[1] * x + b0[1] * y, a0[2] * x + b0[2] * y];
      for (const j of rings) for (let q = 0; q < (j ? S : 1); q++) { const t = ((q + f.sd) / S) * 2 * PI, x = cos(t), y = sin(t), rt = [0, 0.5, 0.98][j]; put(...f.p, n, 0.5 + 0.5 * x * rt, 0.5 + 0.5 * y * rt, [0, id, amp, up], [...(j ? dir(x * wob(q, j) * fat, y * wob(q, j) * fat) : [0, 0, 0]), j + core]); }
      for (let q = 0; q < S; q++) { const c = b + 1 + q, d = b + 1 + ((q + 1) % S); I.push(b, c, d); if (rings.length > 2) I.push(c, c + S, d + S, c, d + S, d); }
      if (!lite && id < NB) for (const q of florets(f.sd, chipN, chipS, 112, 0.79)) {   // 球面上一朵朵小花（跟街上的花球同一种排法）
        const at = (u) => [0, 1, 2].map((k) => a0[k] * u[0] + b0[k] * u[1] + n[k] * u[2]), g = P.length / 3;
        q.p.forEach((u, j) => put(...f.p, unit(at(q.n[j])), 0.5 + 0.5 * q.uv[j][0], 0.5 + 0.5 * q.uv[j][1], [5, id, amp, q.m], [...at(u), q.s[j]])); for (let j = 0; j < 4; j++) I.push(g, g + 1 + j, g + 1 + ((j + 1) % 4));
      }
    },
  };
  for (const [c, x, h, r, s] of [[0, -0.31, 0.27, 0.2, 3.1], [1, 0.02, 0.31, 0.215, 7.7], [2, 0.32, 0.25, 0.195, 5.3]]) { o.clump = c; o.fi = -1; bush(o, 'win', { x, y: -0.02, z: 0.0, r, rz: 0.185, h, seed: s, lv, amp: 0.009 }); }
  o.fi = -1; for (const [x, w, len, n, s] of [[-0.27, 0.34, 0.4, 4, 3], [0.27, 0.36, 0.36, 4, 8]]) { o.vb = x > 0 ? 4 : 0; vines(o, { x, y: 0.02, z: 0.1, ox: 0, oz: 1, w, len, n, seed: s, lv, amp: 0.02, lip: 0.088 }); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('aWf', new THREE.Float32BufferAttribute(W, 4)); g.setAttribute('aHd', new THREE.Float32BufferAttribute(D, 4)); g.setIndex(I); return g;
}

// ---- 材质 ----
// link＝{ FL 合图, time 风的时钟, self 夜里的底色 }：街上植物（dress.js）盖好以后才有，由 parts.js 的 setFlora 填进来
export function winFloraMaterial(ctx, link, PART_DIST, PART_COV_GLSL) {
  const mat = new THREE.MeshLambertMaterial({ alphaTest: 0.4, side: THREE.DoubleSide }), UF = floraUniforms(); UF.uFs.value = 0; UF.uFk.value.z = 0.5; mat.alphaToCoverage = true;
  const v3 = (h) => { const c = new THREE.Color(h); return new THREE.Vector3(c.r, c.g, c.b); }, V = { uWfR: { value: RECTS.map((k) => new THREE.Vector4(...UVR[k])) }, uWfH: { value: HEAD.map((h) => new THREE.Vector4(...h)) }, uWfL: { value: LEAFW }, uWfA: { value: COL.map((c) => v3(c[0])) }, uWfB: { value: COL.map((c) => v3(c[1])) } };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, V, { uPT: ctx.PARTS_U.uPT, uPK: ctx.PARTS_U.uPK, uWfT: link.time, uDSelf: link.self }); floraLight(sh, link.FL, UF);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aNL, aKind, aTr;\nattribute vec4 aWf, aHd;\nuniform vec4 uWfR[' + RECTS.length + '], uWfH[5];\nuniform vec3 uWfA[5], uWfB[5];\nuniform float uWfT, uWfL[5];\nvarying float vNL, vTr;\nvarying vec3 vPW3;')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nif (aWf.x < 0.5 && mod(aHd.w, 10.0) > 0.5) objectNormal = normalize(normal * (mod(aHd.w, 10.0) < 1.5 ? 0.8 : 0.25) + aHd.xyz * mix(0.35, 1.0, uWfH[int(aKind + 0.5)].z));')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
{ // 每箱自己的随机数（照位置算）：高矮、左右反过来、垂多长、颜色都不一样，一排花箱才不会一模一样
  float hI = fract(sin(dot(instanceMatrix[3].xyz, vec3(12.9898, 78.233, 37.719))) * 43758.5453), hG = fract(sin(hI * 91.7 + aWf.y * 13.31) * 43758.5453), hH = fract(hG * 57.31 + hI * 3.7), mr = hI > 0.5 ? -1.0 : 1.0;
  int kd = int(aKind + 0.5), cd = int(aWf.x + 0.5); vec4 H = uWfH[kd], rc = uWfR[cd == 0 ? kd : cd == 1 ? 5 + kd : cd == 5 ? (kd == 0 ? 13 : 14) : 8 + cd]; float sx = length(instanceMatrix[0].xyz), open = step(aWf.y + 0.5, H.y), G = aWf.w;
  float st = cd == 2 ? aWf.y : cd == 4 && aWf.y < -1.5 ? -2.0 - aWf.y : -1.0; transformed.y *= transformed.y > 0.0 ? 0.88 + 0.26 * hI : st > -0.5 ? 0.4 + 0.85 * fract(hI * 7.7 + st * 0.618) : 1.0;   // 每一绺藤长短不一
  if (cd == 0 || cd == 5) {   // 一朵花：球（天竺葵、绣球）或花盘（矮牵牛、雏菊、万寿菊）；开不到这么多朵的花，多出来的收成一点
    float R = H.x * (0.84 + 0.34 * hH) * open, j = aHd.w, bl = H.z, sk = cd == 0 && j > 9.5 ? 1.0 : 0.0; j -= 10.0 * sk; vec3 of;
    float cq = 1.0 - smoothstep(16.5, 21.0, distance(cameraPosition, (modelMatrix * instanceMatrix[3]).xyz) / max(1.0, projectionMatrix[1][1] / 1.732)); float s0 = sk; sk *= cq; if (cd == 5) R *= cq;   // 球面上的小花 16.5～21 米慢慢收进花球里（parts.js 的 CHIP_FAR 以外就不送）
    vec3 c = mix(uWfA[kd], uWfB[kd], cd == 5 ? clamp(hG * 0.4 + G * 0.75, 0.0, 1.0) : hG); if (kd == 1 && hH < 0.24) c = vec3(0.84, 0.82, 0.78); if (kd == 0 && hH > 0.82) c = mix(c, vec3(0.8, 0.12, 0.17), 0.8); if (bl > 0.5) R *= 1.0 + 0.1 * s0 - 0.26 * sk;
    if (cd == 5) { of = aHd.xyz * R * bl; vColor.rgb = c * 1.18 * j; }
    else { of = (aHd.xyz * (j < 0.5 ? 0.0 : j < 1.5 ? mix(0.42, 0.8, bl) : mix(1.0, 0.86, bl)) + normal * (j < 0.5 ? H.w : j < 1.5 ? mix(H.w * 0.42, 0.5, bl) : mix(0.0, -0.42, bl))) * R * mix(1.0, 0.95, bl); vColor.rgb = c * 1.18 * G * (bl > 0.5 ? (j < 0.5 ? 1.0 : j < 1.5 ? 0.92 : 0.6) * (1.0 - 0.52 * sk) : j < 0.5 && kd == 1 ? 0.9 : 1.0); }
    of.x /= sx; transformed += of;
  } else {
    transformed.x += aHd.w * (1.0 / sx - 1.0);   // 箱子宽，叶子不跟着拉胖
    if (cd == 1) { vec3 wd = aHd.xyz * (uWfL[kd] - 1.0); wd.x /= sx; transformed += wd; }
    if (cd == 4 && aWf.y >= 0.0) transformed = mix(vec3(0.0, 0.05, 0.0), transformed, open);
    G *= (cd == 3 ? 1.0 : 0.86 + 0.3 * hI) / 1.62; vColor.rgb = vec3(G * (0.24 + 1.4 * G * G), G, G * 0.18) * 1.62;   // 叶子的绿：越亮越偏黄（跟 bloom.js 那一排绿同一条）
  }
  transformed.x *= mr;   // 左右反过来
  vMapUv = mix(rc.xy, rc.zw, clamp(uv, 0.0, 1.0));
  float ph = hI * 40.0 + position.x * 9.0, gu = 0.62 + 0.38 * sin(uWfT * 0.47 - instanceMatrix[3].x * 0.021 + instanceMatrix[3].z * 0.013);   // 阵风跟街上的植物同一阵
  transformed.x += aWf.z * gu * (sin(uWfT * 1.7 + ph) + 0.35 * sin(uWfT * 3.9 + ph * 1.7)); transformed.z += aWf.z * gu * (0.5 + 0.5 * sin(uWfT * 1.3 + ph * 1.3));   // 只往墙外飘，不会插进墙里
  vNL = aNL; vTr = aTr; vPW3 = (modelMatrix * (instanceMatrix * vec4(transformed, 1.0))).xyz;
}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vNL, vTr;\nvarying vec3 vPW3;\nuniform vec4 uDSelf;\nuniform vec4 uPT[' + PART_DIST.length + '];\nuniform float uPK;\n' + PART_COV_GLSL)
      .replace('#include <color_fragment>', '#include <color_fragment>\n{ vec4 tq = uPT[int(vTr + 0.5)]; float td = length(vViewPosition), tn = pIGN(gl_FragCoord.xy); if (tn >= pCov(td, tq.xy) || tn < pCov(td, tq.zw)) discard; }')
      .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight - totalEmissiveRadiance, diffuseColor.rgb * uDSelf.rgb, uDSelf.a) + totalEmissiveRadiance;\n#include <opaque_fragment>');   // 跟街上的花同一套（dress.js）：夜里的底色
    ctx.addNightGround(sh, 'vPW3', '0.85', 'diffuseColor.rgb', 0.5);
  };
  mat.customProgramCacheKey = () => 'winflora-6';
  return mat;
}
