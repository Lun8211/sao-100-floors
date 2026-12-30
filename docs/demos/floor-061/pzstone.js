// pzstone.js — 第 61 层 转移门广场的石头材质（2026-12-28 重做）：砖墙、光滑石头、雕花、粗石、铜、灯玻璃全部一种材质，一次画完
//   · 三套自己算的石头贴图（isle_src/bake/pz_stone_tex.py）：pz_b_* 偏红的砂岩砖、pz_s 光滑的石灰岩、pz_o 雕花带
//   · pz_ao.webp＝事先用光线追踪烤好的明暗（isle_src/bake/pz_export.mjs → pz_bake.py）：红＝看得到几成天和地（含石头互相弹的光）、绿＝看得到几成被晒亮的地面、蓝＝头顶多近有檐（雨水从那里往下流）
//     🔴 改了石头的形状一定要重烤，不然明暗会贴错地方
//   · pz_tp.webp＝圆坛（pztp.js）的雕花：铭文、卷浪、圆章；红绿＝法线、蓝＝凹处遮蔽＋哪里贴金（算的程式跟图纸一起交）
//   · 每个点带的 aK＝[料子, 深浅, 这一件的随机编号, 石缝]，料子编号见 pzkit.js：0 砖、60 粗石、120 铜、180 光滑石头、184 深色石、188 圆台的石板、190 盆里的水、200～206 雕花、210～214 圆坛雕花（浅石）、215～219 圆坛雕花（深石）、222 夜里透光的缝、236 灯玻璃、240 深色
import * as THREE from 'three';
import { DAIS, GATE, GRAND, LAMP, MONK, PZ, QY } from './plazaplan.js';
import { FLYTEX } from './pzfly.js';   // 蜻蜓柱
import { ORNMAP } from './pzkit.js';
import { SEAMS } from './pztp.js';
const F = (q) => { const s = String(+(+q).toFixed(5)); return /[.e]/.test(s) ? s : s + '.0'; }, BT = 3.2, ST = 2.0;   // 砖墙、光滑石头的贴图一张铺几米
export const STONE_FILES = ['pz_b_a.webp', 'pz_b_n.webp', 'pz_s.webp', 'pz_o.webp', 'pz_ao.webp', 'pz_tp.webp'];

// 载一张贴图；手机上大张的缩成一半再送显卡（small＝手机上几点宽）。载不到就说一声、回 null（先用素色顶着，不会整页坏掉）
export function plazaTex(url, ctx, small = 0) {
  const bad = () => { console.warn('廣場的贴图载不到：' + url.split('/').pop()); return null; };
  if (ctx.half && small) return new Promise((ok) => { const L = new THREE.ImageBitmapLoader(); L.setOptions({ premultiplyAlpha: 'none', colorSpaceConversion: 'none', resizeWidth: small, resizeHeight: small, resizeQuality: 'medium' }); L.load(url, (b) => { const t = new THREE.Texture(b); t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; ok(t); }, undefined, () => ok(bad())); });
  return new Promise((ok) => { const t = new THREE.TextureLoader().load(url, () => ok(t), undefined, () => ok(bad())); t.flipY = false; });
}
// 旗子被湖风吹着飘（虚幻引擎的布料同一个意思，这里用算的）：上缘绑在横杆上不动，越往下摆得越多；一阵一阵的风，每根柱子不同步。朝外的那面鼓出来，朝里的那面被柱子挡住、摆得小
//   aU＝[离中线几米, 从上往下几米]；同一面布的正面、背面照同一个位置算，才不会分开。改了摆多大，记得贴着柱子那边（离柱子 0.2 米）别戳进去
const FLAG = `uniform float uTf;
float pzFw(float v, float x, float ph, float g) { return v * sqrt(v) * 0.22 * g + v * v * (0.12 + 0.20 * g) * 0.62 * sin(uTf * 1.7 - v * 3.8 + ph) + v * (1.25 - 0.45 * v) * (0.050 + 0.045 * g) * (sin(uTf * 2.9 - v * 9.0 + x * 2.6 + ph * 2.0) + 0.45 * sin(uTf * 4.7 - v * 15.0 - x * 4.4 + ph)); }
void pzFlag(inout vec3 p, inout vec3 n) {
  bool ax = abs(n.x) > abs(n.z); float a = ax ? p.x : p.z, s = ax ? p.z : p.x, v = clamp(aU.y / 5.45, 0.0, 1.0), c = abs(a) > 20.0 ? sign(a) * ${F(41)} : sign(a) * 7.7, sc = abs(s) > 20.0 ? sign(s) * ${F(41)} : sign(s) * 7.7, od = sign(a - c), x = s - sc, ph = c * 0.31 + sc * 0.17 + od * 0.9, g = 0.55 + 0.45 * sin(uTf * 0.43 + ph) * sin(uTf * 0.19 + ph * 1.7), k = od * sign(c) > 0.0 ? 1.0 : 0.62;
  float w = pzFw(v, x, ph, g) * k, dv = (pzFw(v + 0.02, x, ph, g) * k - w) / 0.02 / 5.45, dx = (pzFw(v, x + 0.05, ph, g) * k - w) / 0.05; w = max(w, -0.16 * min(1.0, v * 1.6)); float o = od * w, lift = 0.05 * v * v * g;
  vec3 t = normalize(vec3(1.0, od * dv, -od * dx)) * sign(ax ? n.x : n.z); if (ax) { p.x += o; p.y += lift; p.z += 0.05 * v * v * sin(uTf * 1.1 + ph); n = t; } else { p.z += o; p.y += lift; p.x += 0.05 * v * v * sin(uTf * 1.1 + ph); n = vec3(t.z, t.y, t.x); }
}
`;
// 夜里的火盆、提灯自己挡住自己的光（石头、地面共用）：盆口以下，从这一点越过盆口看得到火的几成就亮几成 → 盆身是暗的、地上一圈盆影；提灯的圆顶、底座也不会被里面的灯照白
export const NIGHT_SELF = `
float pzNk(vec3 p, float up) {   // up＝这一面朝天几成：盆里的朝上、盆外的朝下
  vec3 q = p - vec3(${F(PZ.x)}, ${F(PZ.y)}, ${F(PZ.z)}); vec2 a = abs(q.xz), g = vec2(max(a.x, a.y), min(a.x, a.y)); bool gt = q.x > 30.0; float d = gt ? length(a - vec2(${F(-GRAND.fire.gz)}, ${F(GATE.X)})) : length(g - vec2(${F(41 - GRAND.fire.off)}, 7.7)), k = 1.0, h = q.y;
  if (d < 9.0 && h < ${F(GRAND.fire.h + 0.01)}) { k = d < 0.70 && up > 0.05 && h > ${F(GRAND.fire.h - 0.16)} ? 0.45 : 1.0 - 0.93 * smoothstep(${F(GRAND.fire.h + 0.02)}, ${F(GRAND.fire.h + 1.45)}, d < 0.80 ? 9.0 : h + (${F(GRAND.fire.h)} - h) * d / (d - 0.78)); k = mix(k, 1.0, smoothstep(5.0, 9.0, d)); }
  float e = min(length(g - vec2(${F(Math.sqrt(GRAND.pool.r1 ** 2 - GRAND.pool.c ** 2))}, ${F(GRAND.pool.c)})), length(g - vec2(${F(Math.sqrt(GRAND.pool.r0 ** 2 - GRAND.pool.c ** 2))}, ${F(GRAND.pool.c)}))); if (e < 0.30) k *= h > ${F(GRAND.lan.y + GRAND.lan.hh + 0.004)} ? 0.14 : (h < ${F(GRAND.lan.y - GRAND.lan.hh - 0.01)} && h > 0.77 ? 0.45 : 1.0);
  return k;
}`;
export function plazaStone(ctx) {
  const base = ctx.texBase || new URL('./textures/', import.meta.url).href, dot = (r, g, b) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); t.needsUpdate = true; return t; };
  const U = { uGlow: { value: ctx.glow || 0 }, uTm: { value: 0 }, uTf: { value: 0 }, tTp: { value: dot(128, 128, 107) }, tFly: { value: dot(128, 128, 128) } /* 蜻蜓柱 */, uAmb: { value: new THREE.Vector3(1, 1, 1) }, uDsk: { value: 0 }, tBa: { value: dot(128, 128, 128) }, tBn: { value: dot(128, 128, 128) }, tSm: { value: dot(128, 128, 128) }, tOr: { value: dot(128, 128, 255) }, tAo: { value: dot(235, 90, 0) } };
  const load = (f, srgb, rep, an, small) => plazaTex(base + f, ctx, small).then((t) => { if (!t) return null; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = ctx.half ? 4 : an; t.needsUpdate = true; return t; });
  const ready = Promise.all([load(STONE_FILES[0], true, 1, 8), load(STONE_FILES[1], false, 1, 8), load(STONE_FILES[2], false, 1, 8), load(STONE_FILES[3], false, 1, 8, 1024), load(STONE_FILES[4], false, 0, 4, 1024), load(STONE_FILES[5], false, 1, 8, 1024), load('pz_fly.webp', false, 0, 8)]).then((T) => { ['tBa', 'tBn', 'tSm', 'tOr', 'tAo', 'tTp', 'tFly' /* 蜻蜓柱 */].forEach((n, i) => { if (!T[i]) return; if (ctx.renderer) ctx.renderer.initTexture(T[i]); U[n].value = T[i]; }); });
  const lo = !!ctx.lo, m = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.85, metalness: 0 }); m.name = '轉移門廣場的石頭';
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aU, aL; attribute vec4 aK; varying vec3 vTkP; varying vec2 vWU, vLm; varying vec4 vK;\n' + FLAG).replace('#include <project_vertex>', 'vec3 fl0 = transformed; if (aK.x > 0.7569 && aK.x < 0.7647) { vec3 fn = objectNormal; pzFlag(transformed, fn); vNormal = normalize(normalMatrix * fn); }\n#include <project_vertex>\nvTkP = (modelMatrix * vec4(transformed, 1.0)).xyz; vWU = aU; vLm = aL; vK = aK * 255.0; transformed = fl0;');   // 影子图是停着的旗子拍的：查影子照停着的位置查，才不会自己挡到自己
    const rows = ORNMAP.map(([a, b], i) => `${i ? ' : ' : ''}${i < ORNMAP.length - 1 ? `o < ${F(i + 0.5)} ? ` : ''}vec2(${F(a / 2048)}, ${F((b - a) / 2048)})`).join('');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vTkP; varying vec2 vWU, vLm; varying vec4 vK; uniform float uGlow, uDsk, uTm; uniform vec3 uAmb; uniform sampler2D tBa, tBn, tSm, tOr, tAo, tTp, tFly;
float ltH = 0.0, ltUp = 0.0, ltA = 1.0, ltGr = 0.0, ltRg = 0.85, ltMt = 0.0, ltEn = 1.0, ltArc = 0.0, ltRim = 0.0, ltBv = 1.0, ltSl = 0.0, ltTx = 0.0;   // ltSl＝深石几成、ltTx＝碑文描金几成
 vec2 ltDx, ltDy, ltB = vec2(0.0); vec3 ltE = vec3(0.0);
float pHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float pH3(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float pNz(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec2 e = vec2(1.0, 0.0); return mix(mix(mix(pH3(i), pH3(i + e.xyy), f.x), mix(pH3(i + e.yxy), pH3(i + e.xxy), f.x), f.y), mix(mix(pH3(i + e.yyx), pH3(i + e.xyx), f.x), mix(pH3(i + e.yxx), pH3(i + e.xxx), f.x), f.y), f.z); }   // 立体的杂讯：照真的位置算，转角、左右两半都接得起来，每一根柱子也都不一样
${NIGHT_SELF}
float tpLk(float a, float i) { return 0.8 * sin(a * 5.0 + i * 2.1 + uTm * 0.05) + 0.6 * sin(a * 13.0 - i * 1.3 - uTm * 0.04); }   // 石缝里的光：绕一圈哪里透得多、哪里透得少（正反面接得起来，慢慢地移）
vec3 ltBump(vec3 eye, vec3 N, vec2 s0, vec2 s1, vec2 b) { vec3 q0 = dFdx(eye), q1 = dFdy(eye), q1p = cross(q1, N), q0p = cross(N, q0), T = q1p * s0.x + q0p * s1.x, B = q1p * s0.y + q0p * s1.y; float d = max(dot(T, T), dot(B, B)); return d < 1e-20 ? N : normalize((T * b.x + B * b.y) * inversesqrt(d) + N); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{ float k = vK.x, hy = vTkP.y - ${F(PZ.y)}, tone = vK.y / 128.0; vec3 Nw = normalize((vec4(normalize(vNormal), 0.0) * viewMatrix).xyz); bool orn = k > 199.0 && k < 209.5, tp = k > 209.5 && k < 219.5, slate = (k > 182.0 && k < 186.0) || (k > 214.5 && k < 219.5) || (k > 207.5 && k < 208.5), pave = k > 186.0 && k < 189.0, wat = k > 189.0 && k < 192.0, seam = k > 220.0 && k < 224.0, metal0 = k > 90.0 && k < 150.0; vec3 pw = vTkP - vec3(${F(PZ.x)}, ${F(PZ.y)}, ${F(PZ.z)}); float wall = 1.0 - smoothstep(0.30, 0.70, abs(Nw.y));   // pw＝离广场中心几米；wall＝多直的墙（水痕只往直的面上流）
  { float rr = length(pw.xz); ltArc = metal0 ? 1.0 : smoothstep(51.0, 52.6, rr) * (1.0 - step(45.0, pw.x) * step(abs(pw.z), 17.2)) - 0.30 * (1.0 - smoothstep(7.0, 9.0, rr)); }   // 黄昏的补光：拱廊＝1、大门＝0、中间的石台＝负的（原著：拱廊浅、大门暗、石台最深；金字要看得到，收得比以前轻一点）
  ltDx = dFdx(vWU); ltDy = dFdy(vWU); float px = max(length(ltDx), length(ltDy));
  float n1 = pNz(pw * 0.12 + 50.0), n2 = pNz(pw * vec3(1.05, 0.11, 1.05) + 90.0), n3 = pNz(pw * 0.9 + 130.0), n4 = ${lo ? 'n3' : 'pNz(pw * 3.3 + 370.0)'};
  vec3 lm = texture2D(tAo, vLm).rgb; float ao = lm.r * lm.r; ltA = pow(ao, 1.18 + 0.30 * uDsk); ltGr = lm.g * lm.g * 0.6; float drip = lm.b;
  bool brick = k < 30.0, red = k < 10.0 || (k > 30.0 && k < 50.0) || (orn && k < 200.5), rough = k > 50.0 && k < 90.0, metal = k > 90.0 && k < 150.0, rope = k > 155.0 && k < 170.0, glass = k > 230.0 && k < 238.0, dark = k > 238.0;
  vec3 al = vec3(1.0), C = red ? vec3(0.575, 0.392, 0.278) : slate ? vec3(0.128, 0.116, 0.104) : pave ? vec3(0.590, 0.518, 0.420) : vec3(0.660, 0.588, 0.486); float id = 0.5, cav = 1.0, gd = 0.0;
  if (brick) {   // 砖墙：八层一张，每一层各自往旁边错开，看不出重复
    float ty = vWU.y / ${F(BT)}, row = floor(ty * 8.0), h1 = pHash(vec2(row, 3.7)); vec2 q = vec2(vWU.x / ${F(BT)} + h1, ty), dx = ltDx / ${F(BT)}, dy = ltDy / ${F(BT)};
    al = textureGrad(tBa, q, dx, dy).rgb * 2.0; al *= mix(vec3(1.0), vec3(1.0) / max(textureLod(tBa, q, 6.5).rgb * 2.0, vec3(0.2)), 0.55); if (!red) al = mix(vec3(dot(al, vec3(0.3, 0.6, 0.1))), al, 0.45); vec3 n = textureGrad(tBn, q, dx, dy).rgb; ltB = (n.xy * 2.0 - 1.0) * 1.15; id = textureLod(tBn, q, max(2.0, log2(max(length(dx), length(dy)) * 1024.0))).b;
    float f = 1.0 - smoothstep(0.35, 1.2, px), s1 = sin(6.2832 * (id * 2.0 + h1 * 5.0)), s2 = sin(6.2832 * (id * 3.0 + h1 * 9.0)); al *= 1.0 + f * (0.04 * s1 + 0.03 * s1 * s1 * s1); al *= mix(vec3(1.0), s2 > 0.0 ? vec3(1.07, 0.985, 0.90) : vec3(0.95, 1.0, 1.07), abs(s2) * f * 0.6);
  } else if (!metal && !glass && !rope) {   // 光滑的石头（粗石、雕花也先铺这一层）
    float T = rough ? 3.4 : ${F(ST)}; vec2 o = orn ? vec2(vWU.x, hy) : tp ? (Nw.y > 0.7 ? pw.xz : vec2(vWU.x, hy)) : vWU, dx = orn || tp ? dFdx(o) : ltDx, dy = orn || tp ? dFdy(o) : ltDy, q = o / T + vK.z * vec2(0.6180, 0.2710); vec3 s = textureGrad(tSm, q, dx / T, dy / T).rgb; al = vec3(mix(1.0, s.r * 2.0, rough ? 1.4 : 0.72)); if (!orn && !tp) ltB = (s.gb * 2.0 - 1.0) * (rough ? 2.2 : 0.52);
    float J = vK.w;
    if (J > 0.5 && !orn) {   // 一道道细石缝：缝里暗、两边磕圆；每一块深浅冷暖不一样
      bool ho = J > 127.5; float sp = (ho ? J - 128.0 : J) * 0.1, c = (ho ? vWU.x : vWU.y) / sp, b = floor(c), d = (0.5 - abs(fract(c) - 0.5)) * sp, w = fwidth(c) * sp, h = pHash(vec2(b, vK.z + 5.0)), v = 1.0 - smoothstep(0.004, 0.006 + w * 1.1, d), e = 1.0 - smoothstep(0.0, 0.028 + w, d), fd = 1.0 / (1.0 + w * 26.0);
      al *= mix(vec3(1.0), h > 0.5 ? vec3(1.05, 1.0, 0.94) : vec3(0.95, 0.985, 1.02), abs(h - 0.5) * 1.6) * (1.0 + (fract(h * 7.3) - 0.5) * 0.17); al *= 1.0 - 0.62 * v * fd; float g = (fract(c) < 0.5 ? -1.0 : 1.0) * e * 0.75 * fd; if (ho) ltB.x += g; else ltB.y += g;
    }
    if (rough) C = vec3(0.330, 0.292, 0.240);
  }
  if (orn) { float o = k < 207.5 ? k - 200.0 : (k < 208.5 ? 5.0 : 1.0); vec2 R = ${rows}; float v = clamp(vWU.y, 0.002, 0.998); vec4 t = textureGrad(tOr, vec2(vWU.x / 4.0, R.x + v * R.y), vec2(ltDx.x / 4.0, ltDx.y * R.y), vec2(ltDy.x / 4.0, ltDy.y * R.y)); ltB = (t.rg * 2.0 - 1.0) * 1.35; cav = t.b; ltA *= mix(0.22, 1.0, cav); al *= mix(vec3(0.42, 0.36, 0.31), vec3(1.0), smoothstep(0.0, 0.85, cav)); if (o < 0.5) al *= mix(vec3(0.62, 0.52, 0.46), vec3(1.0), smoothstep(0.1, 0.5, cav)); if (k > 207.5) { gd = k < 208.5 ? mix(1.0 - smoothstep(0.42, 0.74, cav), clamp((0.93 - cav) * 3.2, 0.0, 1.0), smoothstep(0.003, 0.012, px)) : smoothstep(0.55, 0.85, cav);   /* 碑文：离远了一个像素装好几笔，改成照「这个像素里笔画占几成」上金，21 米外还看得出一行行字 */ if (k < 208.5) { al = vec3(1.0); ltA /= mix(0.22, 1.0, cav); cav = 1.0; ltEn = 1.0 + 1.6 * uDsk; ltTx = gd; } gd *= 1.0 - (k < 208.5 ? 0.2 : 0.5) * smoothstep(0.56, 0.74, n4 * 0.6 + n3 * 0.4); } }
  if (tp) {   // 圆坛的雕花：蓝色那一格又存凹处、又存哪里贴金
    float o = mod(k, 5.0); vec3 R = o < 0.5 ? vec3(0.0, ${F(256 / 1168)}, 0.5) : (o < 1.5 ? vec3(${F(264 / 1168)}, ${F(128 / 1168)}, 0.25) : (o < 2.5 ? vec3(${F(400 / 1168)}, ${F(512 / 1168)}, 1.0) : vec3(${F(920 / 1168)}, ${F(240 / 1168)}, 0.46875))); float v = clamp(vWU.y, 0.003, 0.997); vec3 t = textureGrad(tTp, vec2(vWU.x / 4.0, R.x + v * R.y), vec2(ltDx.x / 4.0, ltDx.y * R.y), vec2(ltDy.x / 4.0, ltDy.y * R.y)).rgb; ltB = (t.rg * 2.0 - 1.0) * 1.5; ltBv = R.z;
    gd = smoothstep(0.46, 0.56, t.b); cav = mix(min(t.b / 0.42, 1.0), clamp((t.b - 0.6) / 0.4, 0.35, 1.0), step(0.51, t.b)); ltA *= mix(0.30, 1.0, cav); al *= mix(vec3(0.42, 0.37, 0.33), vec3(1.0), smoothstep(0.0, 0.85, cav)); gd *= 1.0 - 0.55 * smoothstep(0.56, 0.74, n4 * 0.6 + n3 * 0.4);   // 金磨掉了几处，露出石头
  }
  if (slate) { float q = 1.0 - abs(pNz(vec3(pw.x + pw.z * 0.7, pw.y, pw.z - pw.x * 0.7) * vec3(0.22, 0.6, 1.5) + 17.0 + n3 * 0.5) * 2.0 - 1.0); al = mix(vec3(1.0), al, 0.75) * (0.82 + 0.40 * n3) * (1.0 + 0.16 * smoothstep(0.93, 1.0, q) * (1.0 - wall)) * (0.90 + 0.22 * n4) * (1.0 + 0.35 * wall); al *= mix(vec3(1.05, 1.0, 0.94), vec3(0.94, 1.0, 1.04), n1); ltSl = 1.0; }   // 深石：地上几丝很淡的石脉（直的碑面上没有，会像刮痕）
  // 蹲近看：石头的颗粒、一个个小孔（照真的位置算，离远了一个像素装不下就收掉）
  float nr = 1.0 - smoothstep(0.0011, 0.0040, px); if (nr > 0.0 && !metal && !glass && !dark && !rope) { vec3 pq = pw * mat3(0.0, 0.8, 0.6, -0.8, 0.36, -0.48, -0.6, -0.48, 0.64); float g1 = pNz(pq * 150.0), g2 = pNz(pq * 430.0 + 7.0), pt = smoothstep(0.66, 0.84, pNz(pq * 58.0 + 31.0) * 0.55 + 0.27 * pNz(pq.zxy * 97.0 + 5.0) + 0.18 * g1); al *= 1.0 + nr * ((g1 - 0.5) * 0.20 + (g2 - 0.5) * 0.24 - 0.30 * pt); ltH = nr * ((g1 - 0.5) * 0.0011 + (g2 - 0.5) * 0.0005 - 0.0018 * pt); }
  // 风雨：檐下的水痕、潮气、青苔；泡在水里和刚离开水面的石头又深又亮
  float up = smoothstep(0.35, 0.8, Nw.y); ltUp = up; float low = 1.0 - smoothstep(0.0, 1.5, hy + (n1 - 0.5) * 1.6 + (n3 - 0.5) * 0.7), sea = 1.0 - smoothstep(-2.55, -1.5, hy + (n3 - 0.5) * 0.7 + (n2 - 0.5) * 0.4);
  al *= 0.93 + 0.14 * n1; al *= mix(vec3(0.985, 1.0, 1.015), vec3(1.02, 1.0, 0.965), n3);
  float run = smoothstep(0.50, 0.86, n2 * 0.75 + drip * 0.34) * (0.12 + 0.88 * drip) * wall; al *= mix(vec3(1.0), vec3(0.60, 0.575, 0.545), run * 0.62);
  al *= mix(vec3(1.0), vec3(1.13, 1.12, 1.08), smoothstep(0.70, 0.9, pNz(pw * vec3(1.6, 0.10, 1.6) + 240.0)) * drip * wall * 0.6);
  al *= mix(vec3(1.0), vec3(0.62, 0.575, 0.53), smoothstep(0.55, 0.10, ao) * 0.8); al *= 1.0 - 0.13 * low * (0.5 + n3) - 0.52 * sea;
  float crev = smoothstep(0.62, 0.18, ao), moss = smoothstep(0.54, 0.80, n3 * 0.40 + n4 * 0.30 + 0.26 * low * crev + 0.46 * sea * step(-3.2, hy) + 0.24 * crev - 0.06); if (dark || seam) moss = 0.0; if (slate || tp || pave) moss *= 0.25;   // 青苔只长在缝里、墙脚、水边；人踩得到的石面是干净的
  ltRg = mix(brick ? 0.90 : 0.76 + 0.10 * n4, 0.30, sea * 0.9) + 0.05 * moss; ltRg = mix(ltRg, 0.55, low * 0.35); if (slate) ltRg = 0.40 + 0.16 * n4 + 0.10 * n3 + 0.30 * wall; if (pave) ltRg = 0.46 + 0.14 * n4 + 0.08 * n3;
  if (!metal && !glass && !rope) { diffuseColor.rgb = C * al * mix(1.0, tone, 0.6); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.068, 0.086, 0.028), vec3(0.135, 0.148, 0.052), n4), moss * 0.72); }
  if (rope) {   // 麻绳：三股绞在一起；vWU＝[绕着绳子几圈, 顺着绳子几米]
    float ph = vWU.x * 3.0 + vWU.y * 12.0, w = min(1.0, fwidth(vWU.y) * 24.0), s = fract(ph) * 2.0 - 1.0, h = mix(sqrt(max(0.0, 1.0 - s * s)), 0.78, w), fb = pNz(vec3(ph * 9.0, vWU.y * 26.0 - vWU.x * 9.0, 3.0));
    ltB = vec2(1.0, 0.85) * (-s * 0.85 * (1.0 - w)) + vec2(fb - 0.5) * 0.5 * (1.0 - w); diffuseColor.rgb = mix(vec3(0.120, 0.082, 0.046), vec3(0.430, 0.330, 0.200), h) * (0.72 + 0.5 * fb); diffuseColor.rgb *= 1.0 - 0.55 * sea; ltRg = 0.94; ltA *= mix(0.55, 1.0, h);
  }
  ltSl *= 1.0 - gd;
  if (gd > 0.0) { diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.66, 0.30) * (0.70 + 0.36 * n3) * mix(0.55, 1.0, cav), gd); ltMt = 0.94 * gd; ltRg = mix(ltRg, 0.30 + 0.16 * n4, gd); ltEn = max(ltEn, 1.0) + 1.3 * gd; if (ltTx > 0.0) { diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.97, 0.67, 0.27) * (0.82 + 0.24 * n3), gd); ltMt = 0.50 * gd; } }   // 描金（碑文的金厚一点、没那么像镜子：背着光的时候也看得到）
  if (k > 193.0 && k < 195.0) {   // 长旗：深青色的布、金边、一只金蜻蜓（vWU＝离中线几米、从上往下几米）
    vec2 q = vec2(abs(vWU.x), vWU.y), w = fwidth(vWU) + 1e-4; float ed = min(0.92 - q.x, (4.9 + 0.55 * (1.0 - q.x / 0.92)) - q.y), ln = 1.0 - smoothstep(0.016, 0.016 + max(w.x, w.y), abs(ed - 0.11)); vec2 c = q - vec2(0.0, 2.1); float hw = 0.052 * smoothstep(1.05, 0.0, abs(c.y - 0.42)), bd = (1.0 - smoothstep(0.0, w.x, c.x - hw)) * smoothstep(0.0, w.x, hw), wg = 0.0;
    for (int i = 0; i < 2; i++) { float a = i == 0 ? -0.30 : 0.16, l = i == 0 ? 0.66 : 0.58; vec2 d = c - vec2(0.03, i == 0 ? 0.0 : 0.09); d = vec2(cos(a) * d.x + sin(a) * d.y, -sin(a) * d.x + cos(a) * d.y); vec2 e = (d - vec2(l * 0.5, 0.0)) / vec2(l * 0.5, 0.085); float r = length(e); wg = max(wg, (1.0 - smoothstep(1.0, 1.0 + w.x * 9.0, r)) * (0.45 + 0.55 * smoothstep(0.72, 0.86, r))); }
    float gm = clamp(max(ln, max(bd, wg)), 0.0, 1.0), wv = 0.92 + 0.08 * sin(vWU.x * 700.0) * sin(vWU.y * 700.0) * (1.0 - smoothstep(0.001, 0.004, w.x)); wv *= clamp(1.0 + 2.1 * Nw.y + 1.9 * (abs(Nw.x) > abs(Nw.z) ? Nw.z : Nw.x), 0.42, 1.9);   /* 布的皱褶：朝天的那一面亮、朝地的暗 */ diffuseColor.rgb = mix(vec3(0.022, 0.096, 0.109) * wv, vec3(0.80, 0.56, 0.24) * mix(1.0, wv, 0.5), gm); ltRg = mix(0.92, 0.42, gm); ltMt = 0.7 * gm; ltEn = 1.0 + gm; ltB = vec2(0.0); ltA = max(ltA, 0.35); ltE += vec3(0.012, 0.030, 0.034) * uDsk * (1.0 - gm) * wv;   // 黄昏的橙光里几乎没有蓝绿，深青色的布会变成全黑：补一点
  }
  if (k > 195.0 && k < 199.0) {   // 睡莲：196 叶子（vWU＝离叶心，边上＝1）、198 花瓣
    float r = length(vWU); if (k < 197.0) { float a = atan(vWU.y, vWU.x) * 2.2282, w = fwidth(a) + 0.01, ve = 1.0 - smoothstep(0.05, 0.05 + w + 0.10 * (1.0 - r), abs(fract(a) - 0.5) * 1.0); diffuseColor.rgb = mix(vec3(0.060, 0.128, 0.040), vec3(0.115, 0.165, 0.050), n4) * (0.80 + 0.35 * n3) * mix(1.0, 1.35, ve * smoothstep(1.0, 0.3, r) * step(w, 0.6)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.20, 0.075, 0.045), smoothstep(0.90, 1.0, r) * 0.7); ltRg = 0.34 + 0.14 * n4; }
    else { diffuseColor.rgb = mix(vec3(0.86, 0.60, 0.62), vec3(0.88, 0.82, 0.78), smoothstep(0.05, 0.22, hy)); ltRg = 0.6; ltE += diffuseColor.rgb * max(0.0, 1.0 - uDsk - uGlow) * 0.06; } ltB = vec2(0.0); ltA = max(ltA, 0.6); ltH = 0.0;
  }
  if (dark) { diffuseColor.rgb = vec3(0.11, 0.085, 0.07) * tone; ltA *= 0.5; ltRg = 0.95; }
  if (metal) {   // 铜：深浅＝哪一种（60 黑铁、150 旧铜、212 平面的铜钉（雾一点，不会整面闪）、214 旧鎏金、230 磨亮的金）
    float t = vK.y; if (t < 100.0) { diffuseColor.rgb = mix(vec3(0.040, 0.038, 0.040), vec3(0.120, 0.062, 0.030), smoothstep(0.6, 0.9, n3 * 0.5 + n4 * 0.5)); ltRg = 0.42 + 0.2 * n4; ltMt = 0.65; ltEn = 1.8; }
    else { float g = smoothstep(180.0, 225.0, t), pt = smoothstep(0.52, 0.80, n4 * 0.45 + n3 * 0.35 + 0.30 * smoothstep(0.75, 0.25, ao) + 0.12 * up) * (1.0 - 0.8 * g); diffuseColor.rgb = mix(mix(vec3(0.93, 0.63, 0.43), vec3(0.95, 0.66, 0.27), g) * (0.80 + 0.28 * n3), vec3(0.17, 0.27, 0.215), pt * 0.8); ltRg = mix(0.31 + 0.12 * n4, 0.78, pt); ltMt = mix(0.96, 0.15, pt); if (abs(t - 212.0) < 0.5) ltRg = max(ltRg, 0.56 + 0.12 * n4); float tipN = abs(t - 222.0) < 0.5 ? smoothstep(0.60, 1.0, uGlow) : 0.0; if (tipN > 0.0) { ltRg = mix(ltRg, max(ltRg, 0.60), tipN); diffuseColor.rgb *= mix(vec3(1.0), vec3(0.72, 0.46, 0.20), tipN); ltE += tipN * vec3(0.060, 0.034, 0.010); }   /* 夜里的金尖顶：月光正好反到眼睛，会变成一块死白 → 雾一点、金一点 */ ltEn = mix(2.6, 0.9, tipN); float s = uDsk * (1.0 - g); ltMt = mix(ltMt, 0.42, 0.85 * s); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.96, 0.84, 0.74) * (0.86 + 0.2 * n3), 0.75 * s); }
  }
  if (k > 224.5 && k < 229.5) {   // 蜻蜓柱：225 金箔翅膀、228 刻了花纹的金身子、229 金藤。跟尖碑金边同一种金：摸得到的地方磨亮、凹处和背光处是旧金
    float pm = max(length(dFdx(pw)), length(dFdy(pw))), nrg = 1.0 - smoothstep(0.0010, 0.0034, pm), wr = smoothstep(0.36, 0.74, n4 * 0.6 + n3 * 0.4), g = 0.0, nt = smoothstep(0.60, 1.0, uGlow); vec3 au = vec3(0.94, 0.65, 0.27) * (0.74 + 0.32 * n3), old = vec3(0.36, 0.215, 0.085);
    ltB = vec2(0.0); ltArc = 0.75; ltA = max(ltA, 0.52); ltGr = max(ltGr, 0.26); ltEn = 2.5;   // 细的金件明暗图太小：给一个最低的亮度，黄昏、背光也看得出是金的
    if (k < 226.5) {
      vec2 sc = vec2(${F(FLYTEX.col / FLYTEX.w)}, 1.0), wu = vec2(clamp(vWU.x, 0.002, 0.998) * sc.x, vWU.y), wx = ltDx * sc, wy = ltDy * sc, st = vec2(${F(FLYTEX.step / FLYTEX.w)}, 0.0);
      float e = dot(textureGrad(tFly, wu, wx, wy).rgb, vec3(0.3, 0.5, 0.2)), sd = (textureGrad(tFly, wu + st, wx, wy).g - 0.5) * ${F(FLYTEX.sd * 2 * FLYTEX.len * MONK.k)}, cv = mix(clamp(0.5 - sd / max(pm * 1.2, 2e-4), 0.0, 1.0), textureGrad(tFly, wu + st * 2.0, wx, wy).g, smoothstep(0.0012, 0.0036, pm));
      float hm = sin(vWU.y * 420.0 + sin(vWU.x * 90.0) * 1.6 + e * 40.0);   // 金箔上细细的捶纹
      vec3 foil = mix(old, au, 0.10 + 0.55 * smoothstep(0.30, 0.62, e)) * (0.80 + 0.16 * hm * nrg); foil *= mix(0.62, 1.0, smoothstep(0.0, 0.0035, sd));   // 每一格深浅不同，贴着翅脉那一圈暗
      diffuseColor.rgb = mix(foil, au * 1.08, cv); ltRg = mix(0.46 + 0.10 * n4, 0.26 + 0.08 * n4, cv); ltMt = mix(0.86, 0.96, cv); ltH = (0.0013 * cv + 0.00014 * hm * (1.0 - cv)) * nrg;
      float fw = pow(0.5 + 0.5 * cos(6.2832 * (vWU.y * 0.5 - uTm * 0.055 + vK.z)), 3.0); ltE += nt * vec3(0.62, 0.72, 0.60) * cv * (0.05 + 0.20 * fw);   // 夜里：翅脉里很淡的光慢慢流到翅尖
    } else {
      if (k < 228.5) {   // 身子：背上一条线、胸口两道斜纹、肚子每一节一道环
        float seg = floor(vWU.y), v = fract(vWU.y), a = abs(fract(vWU.x + 0.25) - 0.5) * 6.2832, px = fwidth(vWU.x) * 6.2832;
        if (seg < 0.5) { float n = fract(v * 7.0); g = max(1.0 - smoothstep(0.03, 0.09 + px, abs(n - 0.5)), 0.7 * (1.0 - smoothstep(0.05, 0.12 + px, abs(a - 0.30 - 0.55 * abs(n - 0.5))))); }
        else if (seg < 1.5) g = max(1.0 - smoothstep(0.035, 0.08 + px, abs(a - 0.20 - 0.35 * v)), 1.0 - smoothstep(0.05, 0.12 + px, abs(a - 0.95 + 0.30 * v))) * smoothstep(0.10, 0.18, v) * smoothstep(0.92, 0.84, v);
        else g = 1.0 - smoothstep(0.04, 0.10 + px, abs(a - 0.35));
      } else { float fw = pow(0.5 + 0.5 * cos(6.2832 * (hy * 0.42 - uTm * 0.045 + vK.z)), 4.0); ltE += nt * vec3(0.80, 0.62, 0.32) * (0.012 + 0.050 * fw); }   // 金藤：夜里一点很淡的光从脚下慢慢往上走
      float od = max(g, 0.55 * max(wr, smoothstep(0.62, 0.25, ao))); diffuseColor.rgb = mix(au, old * mix(1.0, 0.55, g), od); ltRg = mix(0.27 + 0.10 * n4, 0.56, od); ltMt = mix(0.95, 0.80, od); ltH = -0.0014 * g * nrg;
    }
    ltE += diffuseColor.rgb * (0.62 - 0.38 * Nw.y) * (uDsk * vec3(0.235, 0.108, 0.038) + max(0.0, 1.0 - uDsk - uGlow) * vec3(0.150, 0.130, 0.095) + nt * vec3(0.030, 0.038, 0.050));   // 晒亮的石地把光弹到金子的背光面、肚子和翅膀底下：抬头看、黄昏逆光时才看得出是金的，不会变成一团黑影
  }
  if (glass) {   // 灯笼：里面真的有一朵火——看过去的那条线离火多近就多亮，边上慢慢暗成橘色（以前整片一样亮，看起来是死白的一块）
    vec3 r = vec3(-vWU.y, hy - ${F(LAMP.drop + QY.y - PZ.y)}, vWU.x) + vec3(0.0, 0.07, 0.0), v = normalize(vTkP - cameraPosition); vec3 q = r - v * dot(r, v); q.y *= 0.62; float d = dot(q, q);
    diffuseColor.rgb = vec3(0.30, 0.24, 0.16); ltRg = 0.18; ltEn = 2.0; ltE = vec3(1.0, 0.52, 0.17) * 0.02 + uGlow * (vec3(1.0, 0.47, 0.13) * 0.55 + vec3(1.0, 0.53, 0.17) * 2.3 * exp(-d / 0.045) + vec3(1.0, 0.76, 0.42) * 8.0 * exp(-d / 0.0055));
  }
  if (dark && hy > 1.12 && hy < 1.90 && abs(max(abs(pw.x), abs(pw.z)) - (pw.x > 30.0 ? 48.0 : 36.8)) < 0.7) {   // 铜火盆里的木头：烧过的褐色，越往上越焦；点着的时候缝里透红
    float ch = clamp(smoothstep(1.34, 1.72, hy) * 0.7 + (n4 - 0.5) * 0.9, 0.0, 1.0); diffuseColor.rgb = mix(vec3(0.150, 0.092, 0.054), vec3(0.036, 0.032, 0.030), ch) * (0.75 + 0.5 * n3); ltRg = 0.9; ltA = max(ltA, 0.45); ltE += vec3(1.0, 0.20, 0.03) * uGlow * smoothstep(0.52, 0.72, n4) * smoothstep(1.62, 1.28, hy) * 1.2; }
  // 圆坛夜里的光：台阶石鼻底下、铭文环两边的铜槽里透出来的青白光。每一道缝当成一条发光的线，照远近、照石面朝哪里算它照到多少
  { float rr = length(pw.xz), wy = max(fwidth(hy), 1e-4), wr = max(fwidth(rr), 1e-4); if (seam) { diffuseColor.rgb = vec3(0.045, 0.040, 0.034); ltRg = 0.4; }
    if (wat) { diffuseColor.rgb = vec3(0.020, 0.030, 0.030); ltRg = 0.07; ltB = vec2(0.0); ltA = max(ltA, 0.75); ltH = 0.0010 * (pNz(vec3(pw.xz * 9.0, uTm * 0.35)) + 0.5 * pNz(vec3(pw.xz * 21.0 + 5.0, uTm * 0.5))); }   // 铜盆里的湖水：暗、亮得照得见天，有一点点风吹的纹
    if (wat && rr > 18.0) {   // 喷泉石盘里的水：落水砸出一圈碎沫；离远了（落水那时候也淡掉了）慢慢换成浅浅的青绿，不会变成一块黑斑
      float q = length(abs(pw.xz) - ${F(GRAND.pool.f * Math.SQRT1_2)}), e = q - (hy > 3.2 ? ${F(0.05 + 0.88 * 0.796)} : ${F(1.13 + 0.36 * 0.557)}), nf = pNz(vec3(pw.xz * 14.0, uTm * 1.8)) * 0.6 + 0.4 * pNz(vec3(pw.xz * 37.0 + 9.0, uTm * 2.6)), fm = clamp(exp(-e * e * 90.0) * 1.2 + 0.35 * exp(-abs(e) * 5.0), 0.0, 1.0) * smoothstep(0.32, 0.70, nf), fr = smoothstep(190.0, 300.0, length(vTkP - cameraPosition));
      diffuseColor.rgb = mix(diffuseColor.rgb + vec3(0.010, 0.036, 0.038), vec3(0.62, 0.70, 0.70), fm * 0.75 * (1.0 - fr)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.110, 0.215, 0.240), fr); ltRg = mix(mix(ltRg, 0.5, fm * 0.8), 0.45, fr); ltH += 0.0030 * sin(q * 34.0 - uTm * 9.0) * exp(-abs(e) * 2.2) * (1.0 - smoothstep(0.02, 0.10, fwidth(q))); }
    if (uGlow > 0.01 && rr > 11.2 && rr < 13.0 && hy > 1.36) { float q = length(abs(pw.xz) - ${F(DAIS.bowl.r * Math.SQRT1_2)}), g2 = uGlow * uGlow * (0.4 + 0.6 * uGlow); vec3 lc = vec3(0.38, 0.88, 1.0) * g2; if (seam) ltE += lc * 1.1; else if (wat || q < 0.2) ltE += lc * (wat ? vec3(0.07) * exp((min(q, 0.70) - 0.62) * 7.0) : diffuseColor.rgb * 0.34 * smoothstep(1.66, 1.38, hy)); }   // 盆口里面那一圈光：照在水边、金花苞的下半截
    if (uGlow > 0.01 && rr > 6.5 && rr < 15.0 && hy < 1.4) {
      const vec4 SE[5] = vec4[5](${SEAMS.map((q) => `vec4(${q.map(F).join(', ')})`).join(', ')}); vec2 rd = pw.xz / rr, n2 = vec2(dot(Nw.xz, rd), Nw.y); float a = atan(pw.z, pw.x), E = 0.0, g2 = uGlow * uGlow * (0.4 + 0.6 * uGlow) * (1.0 + 0.7 * smoothstep(0.6, 1.0, uGlow));
      if (hy < 1.0) for (int i = 0; i < ${lo ? '(seam ? 5 : 3)' : '5'}; i++) { vec4 q = SE[i]; vec2 L = q.xy - vec2(rr, hy); float d = length(L) + 0.012, f0 = tpLk(a, float(i)), fl = 0.16 + 0.84 * smoothstep(-0.9, 1.2, f0), e = q.w > 0.5 ? smoothstep(-0.02, 0.10, -L.x / d) : smoothstep(-0.5, 0.2, -L.y / d); E += q.z * fl * e * (max(dot(n2, L) / d, 0.0) + 0.05) / d / (1.0 + d * d * 9.0); 
        if (seam && d < 0.06) { float x = q.w > 0.5 ? hy - q.y : rr - q.x, w = q.w > 0.5 ? wy : wr, h = q.w > 0.5 ? 0.0030 : 0.0036, c = clamp((min(x + w * 0.5, h) - max(x - w * 0.5, -h)) / w, 0.0, 1.0);   // 真正亮的只有中间几毫米；比一个像素细就照占几成算，远看不会闪
          float b = smoothstep(-0.55, 1.35, f0 + 0.55 * sin(a * 41.0 + float(i) * 4.0) + 0.45 * sin(a * 97.0 + float(i) * 0.7) + 0.35 * sin(a * 211.0 - float(i) * 1.9)); ltE += vec3(0.40, 0.88, 1.0) * (g2 * (0.03 + 0.97 * b) * q.z * c * 2.7); } }
      if (!seam) ltE += diffuseColor.rgb * vec3(0.34, 0.86, 1.0) * (E * g2 * 0.105); }
    if (uGlow > 0.01 && rr > 19.0 && rr < 33.6 && hy < 5.4) {   // 水池：水底一圈青光，从下面照亮喷泉、池边的里侧
      vec2 sg = vec2(pw.x < 0.0 ? -1.0 : 1.0, pw.z < 0.0 ? -1.0 : 1.0), cf = pw.xz * sg - ${F(GRAND.pool.f * Math.SQRT1_2)}; float q = length(cf), g2 = uGlow * uGlow * (0.4 + 0.6 * uGlow);
      if (q < 2.6) { vec2 L = vec2(2.05 - q, -0.15 - hy), n2 = vec2(dot(Nw.xz * sg, cf / max(q, 0.05)), Nw.y); float d = length(L) + 0.10; ltE += diffuseColor.rgb * vec3(0.24, 0.66, 1.0) * (g2 * (max(dot(n2, L) / d, 0.0) + 0.05) * 0.52 / (d * (1.0 + 0.16 * d * d))); if (wat) ltE += vec3(0.24, 0.72, 1.0) * g2 * (0.004 + 0.030 * smoothstep(0.35, 0.9, pNz(vec3(pw.xz * 5.0, uTm * 0.7)) * 0.6 + 0.4 * pNz(vec3(pw.xz * 13.0 + 3.0, uTm * 0.9)))); }
      else if (hy < 0.45) { float ac = min(abs(pw.x), abs(pw.z)); vec2 n2 = -sg * (ac < ${F(GRAND.pool.c + 0.5)} ? (abs(pw.x) < abs(pw.z) ? vec2(-1.0, 0.0) : vec2(0.0, -1.0)) : (rr > 26.0 ? 1.0 : -1.0) * abs(pw.xz) / rr); ltE += diffuseColor.rgb * vec3(0.24, 0.66, 1.0) * (g2 * 0.10 * smoothstep(0.5, 0.95, dot(Nw.xz, n2)) * (0.35 + 0.65 * smoothstep(0.45, 0.0, hy))); }
    }
    if (uGlow > 0.01 && abs(pw.z) < 2.6 && pw.x > -2.8 && pw.x < 1.2 && hy < 2.4) {   // 石碑脚下那道深槽：里面透出来的光，落在传送的人站的石板上
      float g2 = uGlow * uGlow * (0.4 + 0.6 * uGlow), fl = 0.86 + 0.14 * sin(uTm * 0.5); vec2 L = vec2(${F(0.40)}, ${F(DAIS.hc + 0.67)}) - pw.xy; float d = length(L) + 0.02, side = 1.0 - smoothstep(1.55, 2.5, abs(pw.z));
      if (seam) ltE += vec3(0.42, 0.90, 1.0) * (g2 * fl * 1.2); else ltE += diffuseColor.rgb * vec3(0.34, 0.86, 1.0) * (g2 * fl * side * 0.12 * (max(dot(Nw.xy, L) / d, 0.0) + 0.04) / d / (1.0 + d * d * 1.1)); } }
}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = ltRg;').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = ltMt;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ vec2 gx = dFdx(vTkP.xz), gy = dFdy(vTkP.xz); if (abs(vK.y - 131.0) < 0.4) {   // 大门柱子的细沟（一圈二十道）：离远了一个像素装好几道，会碎成锯齿 → 照「一个像素几道」慢慢换成圆柱的平均面
  vec2 sz = vec2(1.0, vTkP.z > ${F(PZ.z)} ? 1.0 : -1.0), gp = vec2(vTkP.x - ${F(PZ.x - GATE.z)}, abs(vTkP.z - ${F(PZ.z)}) - ${F(GATE.X)}); float r = max(length(gp), 0.2);
  if (r < 2.8) { vec2 hh = gp / r * sz; vec3 e = normalize(cameraPosition - vTkP); float q = dot(hh, normalize(e.xz + 1e-5)); ltRim = pow(clamp(1.0 - abs(q), 0.0, 1.0), 3.0); vec2 t = vec2(-gp.y, gp.x) / (r * r); float fl = length(vec2(dot(gx * sz, t), dot(gy * sz, t))) * 3.1831, ny = clamp((vec4(normal, 0.0) * viewMatrix).y, -0.98, 0.98); vec2 h = gp / r * sqrt(1.0 - ny * ny) * sz; normal = normalize(mix(normal, (viewMatrix * vec4(h.x, ny, h.y, 0.0)).xyz, smoothstep(0.16, 0.5, fl))); }
} }
` + 'normal = ltBump(-vViewPosition, normal, ltDx * vec2(1.0, ltBv), ltDy * vec2(1.0, ltBv), ltB);\n{ vec3 e0 = dFdx(-vViewPosition), e1 = dFdy(-vViewPosition), r1 = cross(e1, normal), r2 = cross(normal, e0); float dt = dot(e0, r1); vec2 dh = vec2(dFdx(ltH), dFdy(ltH));\n#if NUM_DIR_LIGHTS > 0\n  dh *= 0.25 + 0.75 * smoothstep(0.04, 0.34, abs(dot(normal, directionalLights[ 0 ].direction)));\n#endif\n  if (abs(dt) > 1e-12) normal = normalize(abs(dt) * normal - sign(dt) * (dh.x * r1 + dh.y * r2)); }').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += ltE;')
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
{ float a = clamp(ltA * 1.10, 0.0, 1.0); reflectedLight.indirectDiffuse *= a * uAmb * mix(vec3(1.0), uAmb, ltUp) * (1.0 - 0.14 * uDsk + 0.52 * uDsk * ltArc) * mix(vec3(1.0), vec3(1.08, 0.88, 0.80), uDsk * max(ltArc, 0.0)); reflectedLight.indirectDiffuse *= 1.0 + smoothstep(0.6, 1.0, uGlow) * (0.55 + 0.35 * max(ltArc, 0.0)); reflectedLight.indirectSpecular *= mix(a * a, a, ltMt) * ltEn; reflectedLight.directDiffuse *= mix(0.72, 1.0, smoothstep(0.05, 0.4, a)) * (1.0 - 0.36 * uDsk) * (1.0 + 1.9 * uDsk * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.0));   // 黄昏：夕阳正面照的墙收暗一点，砖缝、石纹才看得到，不会黄成一片；边上擦着光的地方反而更亮（原著柱子朝太阳那条亮边）
#if NUM_DIR_LIGHTS > 0
  if (ltSl > 0.0 && uDsk > 0.0) {   // 黄昏的深石：夕阳很低，高光会铺满整块、变成一片土黄 → 压回深色，只留朝着太阳那一头一道金红的反光
    vec2 sw = (vec4(directionalLights[ 0 ].direction, 0.0) * viewMatrix).xz, vw = (vTkP - cameraPosition).xz; float s = uDsk * ltSl, q = smoothstep(0.88, 0.998, dot(normalize(vw + 1e-4), normalize(sw + 1e-4))) * smoothstep(0.75, 0.25, dot(normal, normalize(vViewPosition)));
    reflectedLight.directDiffuse *= mix(vec3(1.0), vec3(0.58, 0.66, 0.90), s); reflectedLight.indirectDiffuse *= mix(vec3(1.0), vec3(1.02, 1.18, 1.55), s); reflectedLight.directSpecular *= mix(vec3(1.0), mix(vec3(0.05, 0.035, 0.035), vec3(0.36, 0.19, 0.10), q), s); reflectedLight.indirectSpecular *= mix(vec3(1.0), mix(vec3(0.30, 0.31, 0.46), vec3(0.66, 0.42, 0.32), q), s); }
  if (ltRim > 0.0 && uDsk > 0.0) { float sd = dot(directionalLights[ 0 ].direction, normalize(-vViewPosition)); reflectedLight.directDiffuse += BRDF_Lambert(material.diffuseColor) * directionalLights[ 0 ].color * (uDsk * ltRim * a * smoothstep(0.1, 0.8, sd) * (0.45 + 0.55 * smoothstep(-0.2, 0.3, dot(normal, directionalLights[ 0 ].direction)))); }   // 逆着夕阳看大门的柱子：两边各一条金边（原著）
  reflectedLight.indirectDiffuse *= 1.0 + ltTx * (0.5 + 1.5 * uDsk);
  float sy = max(0.0, dot(directionalLights[ 0 ].direction, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)); reflectedLight.indirectDiffuse += BRDF_Lambert(material.diffuseColor) * directionalLights[ 0 ].color * vec3(0.30, 0.262, 0.215) * ((sy + 0.05) * ltGr * 1.25);   // 晒亮的地面把光弹上来
#endif
}`);
  };
  if (!lo) m.defines = { ...m.defines, PZ_OCC: 1, PZ_OCC_STONE: 1 };   /* 夜里的火光、灯光算影子（lamp.js） */ m.shadowSide = THREE.DoubleSide; m.customProgramCacheKey = () => 'plaza-stone-z11' + (lo ? 'l' : ''); return { mat: ctx.nightLit ? ctx.nightLit(m, 'pzNk(vTkP, ngN.y)') : m, U, ready, update(w, d, t = 0) { U.uTm.value = t % 3600; U.uTf.value = t % (200 * Math.PI); U.uGlow.value = w; U.uDsk.value = d; U.uAmb.value.set(1 + 0.22 * d, 1 - 0.10 * d, 1 - 0.28 * d); } };   // w＝夜灯亮几成、d＝几成黄昏：慢慢换时间由 map.js 给进度，平常当场到位（跟天空、地面同一刻换）
}
