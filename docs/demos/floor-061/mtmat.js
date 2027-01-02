// 第 61 层：山的岩面（2026-12-23）
//   山形是让雨水冲 150 万次算出来的：岩沟、岩脊的朝向、影子、天光遮挡、草长在哪，都烤在三张贴图里；
//   🔴 2026-12-24 整个重画：以前雨沟太细太密像揉皱的布 →再把山「劈」成岩板、大裂缝、岩架（mt2_*.jpg），石头的样子在 crag.js
//   这里把它们画出来：岩脊亮、岩沟暗，一层层岩层，远看近看都有石头纹，平的地方长草和矮树丛；影子跟着白天 / 黄昏的太阳换
import { CASTLE } from './layout.js';
import * as THREE from 'three';
import { CON_FLOOR } from './confloor.js';
import { MT } from './mountain.js';
import { CRAG_GLSL } from './crag.js';

export function buildMountain({ TK, half = false } = {}) {
  const loader = new THREE.TextureLoader(), T = {}, jobs = [];
  for (const n of ['mt2_n', 'mt2_s', 'mt2_m']) jobs.push(new Promise((res) => {
    const t = (T[n] = loader.load(new URL('./textures/' + n + '.jpg', import.meta.url).href, () => { if (half) { const c = document.createElement('canvas'); c.width = t.image.width / 2; c.height = t.image.height / 2; c.getContext('2d').drawImage(t.image, 0, 0, c.width, c.height); t.image = c; } res(); }, undefined, () => { console.warn('贴图载不到：' + n); res(); }));
    t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  }));
  const U = { u_mtN: { value: T.mt2_n }, u_mtS: { value: T.mt2_s }, u_mtM: { value: T.mt2_m }, uMtL: { value: new THREE.Vector3(1, 0, 0) }, uHz: { value: 0.3 } };   // uHz＝空气多浓（黄昏淡一点：逆光的山要暗，城堡才跳得出来）
  const f = (v) => Number(v).toFixed(1), V = (a, b) => `vec2(${f(a)}, ${f(b)})`;
  const DECL = `uniform sampler2D u_mtN, u_mtS, u_mtM; uniform vec3 uMtL; uniform float uHz;
float mtK = 0.0, mtKs = 0.0, mtLo = 0.0, mtSh = 1.0, mtAo = 1.0, mtG = 0.0, mtHz = 0.0, mtDo = 1.0, mtWet = 0.0; vec3 mtW = vec3(0.0, 1.0, 0.0);
${CRAG_GLSL}`;
  // 先算好：这里是不是岩石、烤好的三张贴图（在分支里取，要自己给导数，不然边上会出乱数）
  //   mt2_n：R B＝朝向、G＝棱和凹；mt2_s：R＝白天影子、G＝天光、B＝黄昏影子；mt2_m：R＝草、G＝84 米以上的山、B＝0 城里（没烤细节）、0.5～1 有烤＋水痕
  const PRE = `
vec2 mtU = (vTW.xz - ${V(MT.x0, MT.z0)}) / ${V(MT.w, MT.h)}; vec3 mtB = vec3(0.5), mtS = vec3(1.0), mtM = vec3(0.0), mtDx = dFdx(vTW), mtDy = dFdy(vTW); vec2 mtUx = dFdx(mtU), mtUy = dFdy(mtU); float mtR = 0.0;
bool mtIn = mtU.x > 0.0 && mtU.x < 1.0 && mtU.y > 0.0 && mtU.y < 1.0;
if (vRock > 0.01 || rkE > 0.01 || (mtIn && (vTW.y > 60.0 || length(vViewPosition) > 260.0))) {   // 街上、草地不读山的贴图（省时间）；小岛和主岛南边的岸在贴图范围外，给一组平常的数字
  if (mtIn) { mtM = textureGrad(u_mtM, mtU, mtUx, mtUy).rgb; mtR = smoothstep(0.15, 0.42, mtM.b); mtM.b = max(0.0, mtM.b * 2.0 - 1.0); } else mtM = vec3(0.3, 0.0, 0.0);
  // 100 米以上整片是山；以下（城边、城里露出来的岩石）只画岩石那几块，边是清楚的石头边。mtR＝烤过细节的地方（城外整圈海崖也有）
  float k0 = step(vPave, 1.5) * (1.0 - tPk) * smoothstep(0.02, 0.2, max(vRock, rkE * rkLo) + mtM.g); mtLo = rkLo;
  mtKs = k0 * max(1.0 - mtLo, mtR); mtHz = (1.0 - tPk) * max(1.0 - mtLo, mtR) * step(vPave, 1.5); mtK = k0 * smoothstep(-14.0, -9.0, vTW.y) * mix(smoothstep(0.25, 0.6, tRk + mtM.g), rkE, mtLo); mtHz *= mix(mtK, 1.0, smoothstep(-870.0, -920.0, vTW.z));   // 城这边的草坡不上雾气（那里的树没有，会变成一块块白的），只有岩石有
  if (vRock > 1.5) { mtK = 1.0; mtLo = 1.0; mtKs = mtIn ? 1.0 : 0.0; mtR = 0.0; }   // 崩落的大石头（crags.js）：整颗都是石头，用自己的朝向

}`;
  const COLOR = `
if (mtK > 0.01) {
  vec3 vn = normalize(vTN); float own = mtLo * (1.0 - mtR), cN = length(vTW.xz - vec2(@CX, @CZ)), nearC = 1.0 - smoothstep(140.0, 175.0, cN), pxM = 0.5 * (length(mtDx) + length(mtDy)), gp;
  vec3 dn, rk = cragRock(vTW, mtDx, mtDy, vn, pxM, 0.5, nearC * smoothstep(@CZ - 30.0, @CZ - 6.0, vTW.z) * (1.0 - mtR), dn, mtDo, gp);
  if (mtIn) { vec2 jo = mtU + cgN3.xz * mix(3.4 * smoothstep(0.004, 0.1, pxM), 1.6, smoothstep(0.3, 1.0, pxM)) / ${V(MT.w, MT.h)}; mtB = textureGrad(u_mtN, jo, mtUx, mtUy).rbg; mtS = textureGrad(u_mtS, jo, mtUx, mtUy).rbg; }   // 烤好的大起伏跟着眼前的裂缝错开几米：岩脊、影子的边就有棱有角，不会像布一样软
  mtSh = clamp(mtS.r * uMtL.x + mtS.g * uMtL.y + uMtL.z, 0.0, 1.0); mtAo = mtS.b;
  vec2 nb = mtB.xy * 2.0 - 1.0; mtW = normalize(mix(normalize(vec3(nb.x, sqrt(max(0.03, 1.0 - dot(nb, nb))), nb.y)), vn, own)); float cav = mix(mtB.z, 0.42 + 0.3 * tNoise(vTW.xz * 0.12 + 40.0), own); vec3 wN = normalize(mtW + dn); float st = 1.0 - mtW.y, sf = 1.0 - wN.y;
  rk *= (vRock > 1.5 && vRock < 2.5 ? 1.95 : 1.0) * (0.3 + 1.24 * cav) * mix(1.0, 0.72, mtM.b * smoothstep(0.25, 0.5, st)); rk = mix(rk, rk * vec3(1.18, 1.05, 0.88) + 0.012, smoothstep(0.55, 0.85, cav) * 0.6);   // 岩沟深、岩脊浅而且偏暖
  // 岩壁脚下的碎石坡：浅一点、碎一点
  float scr = (1.0 - smoothstep(0.24, 0.36, st)) * smoothstep(0.1, 0.2, st) * (1.0 - smoothstep(0.5, 0.66, cav)); rk = mix(rk, vec3(0.25, 0.246, 0.238) * (0.6 + 0.8 * tNoise(vTW.xz * 1.9)) * (0.7 + 0.6 * tNoise(vTW.zx * 5.3)), 0.5 * scr);
  // 草和矮树丛：只长在岩架上、缝里、平一点的地方（gp＝会积土的地方；sf＝加了裂缝以后这一点真的多陡）
  vec2 mq = vTW.xz + vec2(0.7, 0.45) * (dot(vn.xz, vec2(0.7, 0.45)) > 0.0 ? -1.0 : 1.0) * (min(vTW.y, 40.0) - 40.0); vec3 f7 = cross(mtDx, mtDy); /* 往东南倒的坡要反过来加，不然刚好抵消，草纹会拉成竖条 */ float hb, gn = tNoise(mq * 0.21 + 11.0) * 0.5 + tNoise(mq * 0.9 + 31.0) * 0.5, veg = vRock > 1.5 ? (vRock > 2.5 ? 0.34 : 0.12) : mix(mtM.r, 0.62 - 1.3 * st, own), sfK = 1.0 - smoothstep(0.3, 0.55, sf);
  float gv = veg + 0.42 * gp + (gn - 0.5) * 0.7 - 0.25 * (st - 0.2), gw = 0.03 + 0.05 * smoothstep(0.5, 3.0, pxM), gr = smoothstep(0.5 - gw, 0.5 + gw * 1.6, gv) * sfK * (1.0 - smoothstep(0.42, 0.56, st)) * (1.0 - smoothstep(0.3, 0.46, 1.0 - vn.y)) * (1.0 - smoothstep(0.36, 0.5, 1.0 - abs(f7.y) / max(length(f7), 1e-9))); gr *= mix(1.0, smoothstep(1.4, 3.4, vTW.y + 1.6 * (gn - 0.5)), mtLo);
  if (gr > 0.01) {
    vec3 tb, gc = cragTurf(mq, max(pxM, 0.09), clamp(veg * 1.1 + 0.35 * gp, 0.0, 1.0) * (1.0 - 0.6 * smoothstep(150.0, 240.0, vTW.y)), hb, tb);
    gc = mix(gc, diffuseColor.rgb, mtLo * (1.0 - smoothstep(0.4, 0.95, vRock)) * nearC);
    if (pxM < 0.16) { float kt = 1.0 - smoothstep(0.03, 0.16, pxM); vec4 tf = textureGrad(uTurf, mq / 1.9, mtDx.xz / 1.9, mtDy.xz / 1.9); tb += vec3(tf.y - 0.5, 0.0, tf.z - 0.5) * 0.9 * kt; gc = mix(gc, mix(vec3(0.085, 0.108, 0.035), vec3(0.175, 0.16, 0.07), tNoise(mq * 0.7 + 3.0) * 0.6 + 0.5 * tf.w) * (0.2 + 2.0 * tf.x), kt); }   // 站近了：真的草叶（草皮那张图），以前是一片黄黄的噪点   // 城堡外圈：橄榄色的山草慢慢变成城里的绿草
    rk = mix(rk, vec3(0.1, 0.082, 0.056), 0.6 * smoothstep(0.02, 0.5, gr));   // 草根边一圈泥
    rk = mix(rk, gc, gr); dn = mix(dn, dn * 0.22 + tb, gr); mtDo = mix(mtDo, 0.86 + 0.14 * mtDo, gr);
  } else rk = mix(rk, vec3(0.165, 0.128, 0.082) * (0.7 + 0.6 * gn), 0.85 * (1.0 - smoothstep(0.1, 0.32, st)) * nearC * smoothstep(@CZ - 30.0, @CZ - 6.0, vTW.z) * mtLo);   // 城堡南半圈外面的缓坡：草中间露出来的是土
${CON_FLOOR.ROCK}  mtG = gr * mtK; diffuseColor.rgb = mix(diffuseColor.rgb, rk, mtK); mtDo = mix(1.0, mtDo, mtK);
  mtW = normalize(mtW + dn);
}`.replace(/@CX/g, CASTLE.x.toFixed(1)).replace(/@CZ/g, CASTLE.z.toFixed(1));
  const NORMAL = `if (mtK > 0.01) normal = normalize(mix(normal, (viewMatrix * vec4(mtW, 0.0)).xyz, mtK));`;
  // 灯光算完之后：太阳照不到的地方（山挡住）只剩天光；岩沟深处天光也少
  // 远的地方隔着空气：淡一点、偏蓝一点（跟天空同色的光），山才显得又远又大
  const LIGHT = `if (mtK > 0.01 && (vTW.x > 1150.0 || distance(vTW.xz, vec2(900.0, -240.0)) < 270.0)) { float q = mtK * (1.0 - 0.7 * mtG); vec3 nK = mix(vec3(1.0), vec3(0.48, 0.47, 0.45), uMtL.z * q); reflectedLight.directDiffuse *= nK; reflectedLight.indirectDiffuse *= nK * mix(vec3(1.0), vec3(1.0, 0.88, 0.62), uMtL.y * q); }   // 迷宮島的岩石：夜里压暗、黄昏的天光少一点蓝紫
{ float ds = mix(1.0, mtSh, mtKs) * mix(1.0, smoothstep(0.12, 0.62, mtDo), 0.85); reflectedLight.directDiffuse *= ds; reflectedLight.directSpecular *= ds; } reflectedLight.indirectDiffuse *= mix(1.0, 0.3 + 0.86 * mtAo, mtKs) * mix(0.35, 1.08, mtDo) * mix(1.0, mix(mix(0.6, 0.42, smoothstep(150.0, 700.0, length(vViewPosition))), 0.82, uMtL.z) + 1.1 * max(0.0, dot(mtW, vec3(-0.61, 0.6, -0.51))), mtK);   // 背光那面：天光从西北边天空来得多，岩块的面才分得出来 reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(0.062, 0.09, 0.15) * (uMtL.z * mtKs * mtAo * (0.12 + 1.25 * pow(max(0.0, dot(mtW, vec3(-0.71, 0.62, -0.32))), 1.6)));`   // 夜里：一层淡淡的月色，山的岩脊才看得出来;
  // 空气：越远越淡、越接近天边的颜色（尖塔、城堡才会从山前面跳出来，山也显得更大更远）
  const HAZE = `#ifdef USE_FOG
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, mtHz * uHz * mix(1.12, 0.86, smoothstep(0.0, 230.0, vTW.y)) * step(fogFar, 5e7) * (1.0 - exp(-max(0.0, vFogDepth - 110.0) / 1250.0)));   // 2026-12-24：以前只有 82～100 米以上有雾气，山腰横着一条明显的分界；现在整座山一起、越低越浓一点点
#endif`;
  const DAY = new THREE.Vector3(-0.25, 0.62, 0.75).normalize(), DUSK = new THREE.Vector3(0.9, 0.09, 0.42).normalize(), v = new THREE.Vector3();
  return {
    U, DECL, PRE, COLOR, NORMAL, LIGHT, HAZE, probe: () => ({ tex: Object.values(T).map((t) => (t.image ? t.image.width : 0)), sun: U.uMtL.value.toArray().map((v) => +v.toFixed(3)) }), ready: Promise.all(jobs), textures: Object.values(T),
    // 太阳现在从哪照：靠近白天 / 黄昏那个方向就用那张影子，其他（夜里的月光从北边来）不用
    sun(from, to) { v.copy(from).sub(to).normalize(); const a = Math.max(0, 1 - v.distanceTo(DAY) * 1.6), b = Math.max(0, 1 - v.distanceTo(DUSK) * 1.6), s = Math.max(1, a + b); U.uMtL.value.set(a / s, b / s, Math.max(0, 1 - (a + b) / s)); U.uHz.value = 0.3 - (0.18 * b) / s; },
  };
}
