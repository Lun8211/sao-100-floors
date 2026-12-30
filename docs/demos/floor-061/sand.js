// 第 61 层：沙滩和岸边（2026-12-24 第十二批）
//   以前沙地十几米外就是一片平平的土黄，草是贴在沙上的绿色块。现在分四层：
//   ① 沙子本身（地形着色器里的一段，SAND_GLSL）：四种大小的沙纹（11 公分、60 公分、3 米、7 米的缓包），哪一种在画面上看得清就画哪一种，所以远处也有形状；
//      迎风面缓、背风面陡；水边一道道弧形的湿痕，湿沙照得到天空（吃场景的天空反射图）；沙粒会闪
//   ② 沙丘草：一丛丛真的叶片从沙里长出来（一次绘制），走近了每一丛再多长出十几根细叶（再一次绘制），都是慢慢长高、不会跳
//   ③ 岸边的小东西：贝壳、海草、小石子、半埋的石头、漂木、枯枝、树下的落叶（BatchedMesh，一次绘制），远了慢慢缩进沙里
//   ④ 贴地的影子和脚印：一片片「乘上去变暗 / 变亮」的小方块（一次绘制）。黄昏影子拉长、脚印边上有受光的亮边
//   哪里长草、哪里是沙，全部照地面三角面自己的颜色（跟着色器看到的是同一份），所以一定对得上
import * as THREE from 'three';
import { NZ_U, NZ_GLSL } from './noise.js';

const NL = '\n', f2 = (v) => v.toFixed(3);
const rng = (s) => { let a = s >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const sst = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const h2 = (i, j, s) => { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const vn = (x, z, s) => { const i = Math.floor(x), j = Math.floor(z); let u = x - i, v = z - j; u *= u * (3 - 2 * u); v *= v * (3 - 2 * v); const a = h2(i, j, s), b = h2(i + 1, j, s), c = h2(i, j + 1, s), d = h2(i + 1, j + 1, s); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };

// ================= ① 沙子（给 map.js 的 addGroundDetail 用） =================
// uSnd＝(晒到太阳 / 月光的沙多亮几成, 影子里的沙多亮几成, 湿沙反光几倍, 沙粒闪几成)；uSndL＝主光从哪边来；uSndT＝这个时间沙子偏什么颜色
export const SAND_U = { uSnd: { value: new THREE.Vector4(1, 1, 3, 1) }, uSndL: { value: new THREE.Vector3(0, 1, 0) }, uSndT: { value: new THREE.Vector3(1, 1, 1) }, uSndR: { value: 0.24 } };
const LOOK = {
  day: { k: [1.0, 1.0, 2.1, 1.0], t: [1.03, 1.0, 0.96], r: 0.15 },
  dusk: { k: [1.0, 1.0, 1.5, 0.8], t: [1.0, 0.99, 1.0], r: 0.2 },
  night: { k: [1.5, 0.9, 1.2, 1.3], t: [0.86, 0.98, 1.16], r: 0.18 },
};
export function sandTime(name, dir) { const L = LOOK[name] || LOOK.day; SAND_U.uSnd.value.set(...L.k); SAND_U.uSndT.value.set(...L.t); SAND_U.uSndR.value = L.r; SAND_U.uSndL.value.set(...dir).normalize(); }

export const SAND_GLSL = {
  DECL: ['uniform vec4 uSnd; uniform vec3 uSndL, uSndT;', 'float sndS = 0.0, sndF = 0.0, sndW = 0.0, sndG = 0.0, sndZ = 0.0;',   // 几成是沙、几成有水膜、几成是湿的、几成是草、沙粒闪
    'vec3 sG(vec2 p) { float a = tNoise(p); return vec3(a, vec2(tNoise(p + vec2(0.08, 0.0)), tNoise(p + vec2(0.0, 0.08))) * 12.5 - a * 12.5); }',   // 花纹＋它往哪边变多快
    // 一道沙纹：ph＝第几道、fw＝一个像素跨几道。回传（高低 -0.5～0.5, 坡度）；七成是缓的迎风面、三成是陡的背风面；太细看不清就自己淡掉
    'vec2 sdR(float ph, float fw) { float k = 1.0 - smoothstep(0.2, 0.5, fw); if (k <= 0.0) return vec2(0.0); float f = fract(ph), u = min(f / 0.7, 1.0), v = max((f - 0.7) / 0.3, 0.0); return vec2(u * u * (3.0 - 2.0 * u) * (1.0 - v * v * (3.0 - 2.0 * v)) - 0.5, 6.0 * (u * (1.0 - u) / 0.7 - v * (1.0 - v) / 0.3)) * k; }',
  ].join(NL),
  // 接在 sdK（几成轮得到沙）、sdx sdy（一个像素几米）算好以后
  COLOR: [
    'sndG = step(diffuseColor.r, diffuseColor.g);',
    'if (sdK > 0.01) {',
    '  float ps = abs(sdx.x) + abs(sdy.x) + abs(sdx.y) + abs(sdy.y), sn1 = 1.0 - smoothstep(0.5, 2.5, ps), rg = diffuseColor.r - diffuseColor.g; vec2 p = vTW.xz; float ny = normalize(vTN).y;',
    '  float sE = tNoise(p * 0.7 + 60.0), sE2 = tNoise(p * 2.9 + 9.0), gs = rg + 0.05 + ((tNoise(p * 0.23 + 33.0) - 0.5) * 0.2 + (sE - 0.5) * 0.15 + (sE2 - 0.5) * 0.09) * sn1;',
    '  float isS = mix(smoothstep(-0.02, 0.06, rg), smoothstep(-0.07, 0.05, gs), sn1), lnd = smoothstep(0.1, 0.4, vTW.y); isS = mix(smoothstep(0.03, 0.1, rg), isS, lnd);',   // 水里照旧（越深越蓝）
    '  sndG = 1.0 - isS; sndG = mix(sndG, smoothstep(0.42, 0.72, sndG + 0.55 * (tNoise(p * 7.0) * 0.55 + tNoise(p * 24.0) * 0.45 - 0.5)), sn1) * lnd * smoothstep(0.8, 0.95, ny);',
    '  if (isS < 0.99 && length(p - vec2(-1700.0, -150.0)) < 246.0) { float q1 = tNoise(p * 1.3 + 3.0), q2 = tNoise(p * 0.37 + 9.0); vec4 tf = textureGrad(uTurf, p / 1.7, sdx / 1.7, sdy / 1.7), t2 = textureGrad(uTurf, vec2(-p.y, p.x) / 2.3 + 0.3, vec2(-sdx.y, sdx.x) / 2.3, vec2(-sdy.y, sdy.x) / 2.3); tf = mix(tf, t2, smoothstep(0.35, 0.65, q1)); vec3 th = mix(vec3(0.265, 0.235, 0.115), vec3(0.47, 0.385, 0.235), smoothstep(0.2, 0.75, q2 * 0.6 + tf.w * 0.5)) * (0.42 + 1.25 * tf.x); isS = max(isS, sn1 * smoothstep(0.62, 0.3, tf.x + 0.35 * (q1 - 0.5) + 0.5 * (1.0 - isS)) * smoothstep(0.0, 0.25, isS + 0.12)); diffuseColor.rgb = mix(mix(vec3(0.60, 0.50, 0.37), diffuseColor.rgb, 0.12), th, (0.45 + 0.4 * smoothstep(0.35, 0.65, q1 * 0.5 + tf.x * 0.6)) * sdK * lnd); }',   // 沙滩岛长草的地方：枯草、细根和沙混着（真的草是上面一丛丛的）
    '  float sd = sdK * isS * smoothstep(0.6, 0.86, ny); sndS = sd;',
    '  if (sd > 0.01) {',
    '  float sA = tNoise(p * 0.031 + 21.0), sB = tNoise(p * 0.12 + 4.0), sC = tNoise(p * 1.1 + 8.0), k9 = 1.0 - smoothstep(0.012, 0.045, ps), k3 = 1.0 - smoothstep(0.12, 0.5, ps), lv = vTW.y + 0.05 * (sC - 0.5);',
    // 退潮留下的湿痕：三道，一道比一道旧、一道比一道淡；噪声取绝对值＝一个个朝岸上鼓的弧
    '  float a1 = abs(tNoise(p * 0.06 + 11.0) * 2.0 - 1.0), a2 = abs(tNoise(p * 0.047 + 51.0) * 2.0 - 1.0), a3 = abs(tNoise(p * 0.038 + 91.0) * 2.0 - 1.0), eV = 0.9 * (tNoise(p * 0.013 + 81.0) - 0.4), e1 = 0.32 + 0.6 * a1 + 0.35 * eV, e2 = 0.78 + 0.74 * a2 + 0.7 * eV, e3 = 1.35 + 0.7 * a3 + eV, we = 0.02 + 0.012 * min(ps, 4.0);',
    '  float w1 = 1.0 - smoothstep(-we, we, lv - e1), w2 = 1.0 - smoothstep(-we, we * 1.5, lv - e2), w3 = 1.0 - smoothstep(-we, we * 3.0, lv - e3);',
    '  float dry = 1.0 - w2, dryK = smoothstep(1.0, 2.4, lv); sndW = max(w1, max(w2 * mix(0.42, 0.66, smoothstep(e2 - 0.5, e2, lv)), w3 * mix(0.1, 0.3, smoothstep(e3 - 0.35, e3, lv)))) * sd;',
    '  sndF = w1 * smoothstep(0.03, 0.3, e1 - lv + 0.1 * (sB - 0.5)) * sd * smoothstep(0.0, 0.16, vTW.y) * (0.35 + 0.65 * smoothstep(0.3, 0.62, tNoise(p * vec2(0.21, 0.34) + 15.0) * 0.6 + sC * 0.4));   // 一滩一滩的，不是整片',   // 水膜：最靠水的那一圈（还没渗下去的水）
    // 四种大小的起伏
    '  vec3 g7 = sG(p * 0.142 + 7.0), g2 = sG(p * 0.53 + 31.0); float k7 = 1.0 - smoothstep(1.5, 6.0, ps), pk = smoothstep(0.32, 0.6, tNoise(p * 0.085 + 70.0));',
    '  vec2 G = g7.yz * (0.142 * 0.75) * k7 * (0.35 + 0.65 * dryK) + g2.yz * (0.53 * 0.13) * k3;',
    '  vec2 d3 = vec2(0.454, 0.891), d2 = vec2(0.6, 0.8), d1 = vec2(0.743, 0.669); float wA = tNoise(p * 0.055 + 3.0), wB = tNoise(p * 0.21 + 17.0), wC = tNoise(p * 0.9 + 27.0), wD = tNoise(p * 0.027 + 13.0), brk = smoothstep(0.18, 0.62, tNoise(p * vec2(0.5, 0.38) + 63.0) * 0.6 + wC * 0.4);',
    '  vec2 r3 = sdR(dot(p, d3) / 3.3 + 3.0 * wD + 0.3 * wB, (abs(dot(d3, sdx)) + abs(dot(d3, sdy))) / 3.3) * dryK * mix(0.15, 1.0, smoothstep(0.35, 0.75, sB)) * mix(0.45, 1.0, brk);',
    '  vec2 r2 = sdR(dot(p, d2) / 0.62 + 7.0 * wA + 1.7 * wB + 0.32 * wC, (abs(dot(d2, sdx)) + abs(dot(d2, sdy))) / 0.62) * dryK * mix(0.12, 1.0, pk) * mix(0.25, 1.0, brk);',
    '  { float mB = smoothstep(0.43, 0.57, tNoise(p * 0.043 + 140.0)); if (mB > 0.0) { vec2 dB = vec2(0.94, 0.34); vec2 rB = sdR(dot(p, dB) / 0.37 + 5.0 * wA + 2.1 * wB + 0.5 * wC, (abs(dot(dB, sdx)) + abs(dot(dB, sdy))) / 0.37) * dryK * 0.62 * mix(0.2, 1.0, brk); G += dB * rB.y * (0.021 / 0.37) * mB; r2 = r2 * (1.0 - mB) + vec2(rB.x, 0.0) * 0.8 * mB; } }',
    '  float d1k = max(dry * mix(1.0, 0.45, pk) * mix(1.0, 0.3, brk * (1.0 - pk)), 0.35 * w1); vec2 r1 = sdR(dot(p, d1) / 0.115 + 15.0 * wA + 8.0 * wB + 2.6 * wC, (abs(dot(d1, sdx)) + abs(dot(d1, sdy))) / 0.115) * d1k;',
    '  G += d3 * r3.y * (0.115 / 3.3) + d2 * r2.y * (0.040 / 0.62) + d1 * r1.y * (0.0062 / 0.115);',
    '  G *= 1.0 - 0.55 * sndF; pvTn.xy -= G * sd * lnd;',
    // 颜色：暖白带一点粉；干湿、粗细、一块块深浅；沙纹的沟里积着深色的细沙，顶上是浅的粗沙
    '  vec3 sb = mix(vec3(0.600, 0.496, 0.372), vec3(0.735, 0.636, 0.512), smoothstep(0.2, 0.8, sA * 0.55 + sB * 0.45)); sb = mix(sb, vec3(0.70, 0.545, 0.43), 0.45 * smoothstep(0.55, 0.8, tNoise(p * 0.052 + 40.0)));',
    '  sb *= 1.0 + 0.12 * r3.x + 0.24 * r2.x + 0.22 * r1.x + 0.1 * (g7.x - 0.5) * k7 + 0.14 * (g2.x - 0.5) * k3 + 0.2 * (tHash(floor(p * 90.0)) - 0.5) * k9;',
    '  sb = mix(sb, vec3(0.30, 0.235, 0.18), (0.16 * smoothstep(0.1, -0.5, r3.x) * dryK + 0.2 * smoothstep(0.0, -0.5, r2.x)) * smoothstep(0.42, 0.7, sE));',   // 沟里的深色细沙
    '  sb *= mix(vec3(1.0), vec3(0.46, 0.405, 0.36), sndW) * (1.0 - 0.22 * sndF);',
    '  if (w2 * k3 > 0.01) { float q = (lv + 0.22 * a1 + 0.1 * sB) * 8.5, fq = fract(q), wq = clamp(fwidth(q) * 1.5, 0.05, 0.5), ln = smoothstep(1.0 - 2.0 * wq, 1.0 - wq, fq) * smoothstep(0.3, 0.6, sE); sb *= 1.0 + (0.16 * ln - 0.1 * fq) * w2 * k3; }',
    // 水痕边上：一线细泡沫干掉的白边、一条碎海草屑
    '  { float l1 = (1.0 - smoothstep(we * 0.6, we * 1.8, abs(lv - e1 - we))) * k3, l2 = (1.0 - smoothstep(0.02, 0.09, abs(lv - e2 - 0.03))) * smoothstep(0.45, 0.75, tNoise(p * 7.0) * 0.5 + tNoise(p * 26.0) * 0.5) * smoothstep(0.35, 0.6, tNoise(p * 0.4 + 44.0)) * k3;',
    '    sb = mix(sb, vec3(0.74, 0.70, 0.64), 0.4 * l1 * smoothstep(0.35, 0.6, sE2)); sb = mix(sb, vec3(0.105, 0.08, 0.042), 0.6 * l2); }',
    // 碎贝壳、小石子（近看才有）
    '  if (k9 > 0.01) { vec2 cp = p * 3.4, ci = floor(cp), cf = fract(cp) - 0.5; float h0 = tHash(ci + 3.0), h1 = tHash(ci + 19.0), an = h1 * 6.28; vec2 o = cf - (vec2(h1, tHash(ci + 31.0)) - 0.5) * 0.6; o = vec2(o.x * cos(an) - o.y * sin(an), o.x * sin(an) + o.y * cos(an)); float rr = mix(0.025, 0.08, fract(h0 * 7.0)), dd = length(o * vec2(1.0, 1.6)), sh = step(1.0 - 0.1 - 0.34 * w3, h0) * k9;',
    '    sb *= 1.0 - 0.4 * sh * (1.0 - smoothstep(rr, rr * 1.8, length((o + vec2(0.015, 0.025)) * vec2(1.0, 1.6)))); sb = mix(sb, mix(vec3(0.72, 0.65, 0.57), h1 < 0.4 ? vec3(0.2, 0.17, 0.15) : vec3(0.60, 0.40, 0.31), step(0.62, tHash(ci + 47.0))) * (0.72 + 0.5 * (1.0 - dd / rr)), sh * (1.0 - smoothstep(rr * 0.8, rr, dd))); }',
    // 快到草地：沙里混着枯草屑和细根
    '  float lit = (1.0 - smoothstep(0.02, 0.22, gs)) * sn1; sb = mix(sb, vec3(0.255, 0.205, 0.105), lit * (0.2 + 0.34 * smoothstep(0.4, 0.75, tNoise(p * vec2(41.0, 13.0)) * 0.5 + tNoise(p * vec2(17.0, 53.0) + 7.0) * 0.5) * k3));',
    '  { vec3 vv = normalize(cameraPosition - vTW); float z0 = tHash(floor(p * 160.0) + 5.0); sndZ = smoothstep(0.93, 1.0, abs(fract(z0 * 37.0 + dot(vv, vec3(3.1, 2.3, 2.7)) * 1.7) * 2.0 - 1.0)) * step(0.86, z0) * (1.0 - smoothstep(0.004, 0.018, ps)) * sd * (1.0 - sndW); }',
    '  diffuseColor.rgb = mix(diffuseColor.rgb, sb * uSndT, sd * mix(smoothstep(-1.6, -0.1, vTW.y) * 0.85, 1.0, lnd));',
    '  }',
    '}',
  ],
};
// 湿沙的反光、夜里月光下的银沙：在 water.js 的 wetShore 里接上（那边最后才套，不跟别人抢同一段字）
export const SAND_LIGHT = `reflectedLight.directDiffuse *= mix(1.0, uSnd.x, sndS); reflectedLight.indirectDiffuse *= mix(1.0, uSnd.y, sndS); reflectedLight.indirectSpecular *= 1.0 + uSnd.z * sndF; { vec3 sq = reflectedLight.directSpecular; reflectedLight.directSpecular = mix(sq, sq / (1.0 + max(sq.r, max(sq.g, sq.b)) * 0.55), max(sndS, sndW)); } reflectedLight.directDiffuse += reflectedLight.directDiffuse * (sndZ * 2.6 * uSnd.w);`;

// ================= 做形状的小工具 =================
// 每个顶点：pos、nor、col、aK＝(料号 0 石 1 木 2 贝壳 3 海草 4 叶, 离地几成, 花纹横, 花纹直)、aR＝几米外缩掉
function kit() {
  const P = [], N = [], C = [], K = [], I = [];
  const add = (g, col, mat, m4 = null, hOf = null, uvOf = null) => {   // g＝three 的形状
    const q = g.index ? g : g, p = q.attributes.position, n = q.attributes.normal, b = P.length / 3, v = new THREE.Vector3(), w = new THREE.Vector3(), nm = m4 ? new THREE.Matrix3().getNormalMatrix(m4) : null;
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); w.fromBufferAttribute(n, i); const uv = uvOf ? uvOf(i, v) : [v.x * 3, v.y * 3 + v.z * 2]; if (m4) { v.applyMatrix4(m4); w.applyMatrix3(nm).normalize(); } P.push(v.x, v.y, v.z); N.push(w.x, w.y, w.z); const c = typeof col === 'function' ? col(v, w, i) : col; C.push(c[0], c[1], c[2]); K.push(mat, hOf ? hOf(v) : v.y, uv[0], uv[1]); }
    if (q.index) for (const k of q.index.array) I.push(b + k); else for (let i = 0; i < p.count; i++) I.push(b + i);
  };
  const done = (R) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(K, 4)); g.setAttribute('aR', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3).fill(R), 1)); g.setIndex(I); g.computeBoundingSphere(); g.userData.R = R; return g; };
  return { add, done };
}
const M4 = (x, y, z, ry = 0, rx = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));
// 把一样位置的顶点合起来（法线才平滑）
function weld(g) {
  const p = g.attributes.position, m = new Map(), P = [], I = [], src = g.index ? g.index.array : Array.from({ length: p.count }, (_, i) => i);
  for (const i of src) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => Math.round(v * 1e4)).join(); let j = m.get(k); if (j === undefined) { j = P.length / 3; m.set(k, j); P.push(p.getX(i), p.getY(i), p.getZ(i)); } I.push(j); }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setIndex(I); return o;
}
// 一块海边的石头：球切掉几刀、再磨圆、表面坑坑洼洼；下半截埋在沙里
function rockGeo(seed, det, flat) {
  const R = rng(seed), g = weld(new THREE.IcosahedronGeometry(1, det)), p = g.attributes.position, cuts = Array.from({ length: 9 }, () => { const a = R() * 6.283, b = R() * 1.5 - 0.35; return [Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b), 0.62 + 0.3 * R()]; });
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = 1; for (const [a, b, c, d] of cuts) { const q = x * a + y * b + z * c; if (q > 0.01) { const t = d / q; if (t < r) r = t + (r - t) * 0.16; } }
    const n = vn(x * 2.1 + seed, y * 2.1 + z * 1.7, 3) - 0.5, m = vn(x * 5.3 + z * 4.1, y * 5.0 + seed, 4) - 0.5; r *= 1 + 0.16 * n + 0.07 * m; p.setXYZ(i, x * r, y * r * flat, z * r * 0.86);
  }
  g.computeVertexNormals(); return g;
}
// 远看的小碎石：八面的一颗，大小照那颗石头量（rockGeo 切过几刀，比 1 小）
function gem(seed) { const a = rockGeo(seed, 0, 0.8).attributes.position; let r = 0; for (let i = 0; i < a.count; i++) r += Math.hypot(a.getX(i), a.getY(i) / 0.8, a.getZ(i) / 0.86) / a.count; return new THREE.OctahedronGeometry(1, 0).applyMatrix4(new THREE.Matrix4().makeScale(r * 1.2, r * 0.96, r * 1.03)).toNonIndexed(); }
// 一根弯弯的木头：path＝[[x, y, z, 粗], …]
function logGeo(path, sides, seed) {
  const P = [], I = [], n = path.length, up = new THREE.Vector3(0, 1, 0), T = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const a = path[Math.max(0, i - 1)], b = path[Math.min(n - 1, i + 1)], [x, y, z, r] = path[i]; T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); A.crossVectors(T, up).normalize(); B.crossVectors(A, T);
    for (let k = 0; k < sides; k++) { const t = (k / sides) * 6.2832, q = r * (1 + 0.28 * (vn(k * 1.3 + seed, i * 0.35, 8) - 0.5) + 0.12 * (vn(k * 3.1, i * 0.9 + seed, 9) - 0.5)); P.push(x + (A.x * Math.cos(t) + B.x * Math.sin(t)) * q, y + (A.y * Math.cos(t) + B.y * Math.sin(t)) * q, z + (A.z * Math.cos(t) + B.z * Math.sin(t)) * q); }
  }
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < sides; k++) { const a = i * sides + k, b = i * sides + ((k + 1) % sides); I.push(a, b, a + sides, b, b + sides, a + sides); }
  for (const [e, s] of [[0, 1], [n - 1, -1]]) {   // 断口：自己一圈点（跟树身分开打光，边才利），圈边参差、中间凹一点
    const q = path[e], w = path[e + s], l = Math.hypot(w[0] - q[0], w[1] - q[1], w[2] - q[2]) || 1, dx = (w[0] - q[0]) / l, dy = (w[1] - q[1]) / l, dz = (w[2] - q[2]) / l, o = P.length / 3; for (let k = 0; k < sides; k++) { const a = (e * sides + k) * 3, j = -q[3] * 0.55 * vn(k * 2.3 + seed, e, 12); P[a] += dx * j; P[a + 1] += dy * j; P[a + 2] += dz * j; P.push(P[a], P[a + 1], P[a + 2]); } const c = P.length / 3; P.push(q[0] + dx * q[3] * 0.25, q[1] + dy * q[3] * 0.25, q[2] + dz * q[3] * 0.25); for (let k = 0; k < sides; k++) { const a = o + k, b = o + ((k + 1) % sides); if (s > 0) I.push(c, b, a); else I.push(c, a, b); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
// 扇贝：一片有棱的扇子鼓起来
function scallop(R0, lv = 0) {
  const P = [], I = [], S = lv > 1 ? 3 : lv ? 5 : 10, L = lv > 1 ? 1 : lv ? 2 : 3; for (let j = 0; j <= L; j++) for (let k = 0; k <= S; k++) { const a = -1.15 + (2.3 * k) / S, r = R0 * (0.08 + 0.92 * (j / L)) * (1 + (j === L ? 0.05 * (k % 2) : 0)), dome = Math.sin((j / L) * 2.4) * 0.34 * R0 + (k % 2 ? 0.05 * R0 * (j / L) : 0); P.push(Math.sin(a) * r, dome * Math.cos(a * 0.8), Math.cos(a) * r - R0 * 0.45); }
  for (let j = 0; j < L; j++) for (let k = 0; k < S; k++) { const a = j * (S + 1) + k; I.push(a, a + S + 1, a + 1, a + 1, a + S + 1, a + S + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
// 海螺：一圈圈往尖处缩的管子
function whelk(R0, lv = 0) { const pts = [], n = lv > 1 ? 3 : lv ? 5 : 9; for (let i = 0; i <= n; i++) { const t = i / n; pts.push(new THREE.Vector2(R0 * (t < 0.12 ? t / 0.12 * 0.62 : 0.62 * Math.pow(1 - (t - 0.12) / 0.88, 0.8)) * (1 + (lv ? 0.05 : i % 2 ? 0.16 : -0.06)), (t - 0.4) * R0 * 2.5)); } return new THREE.LatheGeometry(pts, lv > 1 ? 4 : lv ? 5 : 7); }

// lv＝第几级省面版（2026-12-28）：同一串随机数、同一个样子，只是面少；换过去的那一刻，差别不到画面上半个点（几米外换见 FARK）
const FARK = { rock: [30, 75], rub: [20, 42], pebble: [12, 20], shell: [9, 16], kelp: [13, 27], log: [40, 1e9], drift: [22, 45], leaf: [12, 1e9], stick: [1e9, 1e9] };   // 大小 1 的时候，几米外换第 1、第 2 级（石头照自己的大小乘）
function shapes(half, lv = 0) {
  const R = rng(77), out = {}, v3 = (a, k = 1) => a.map((v) => v * k), mixC = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const STONE = [[0.44, 0.41, 0.37], [0.53, 0.47, 0.40], [0.36, 0.345, 0.33]], WOOD = [[0.40, 0.35, 0.29], [0.47, 0.42, 0.355], [0.33, 0.27, 0.21]];
  // 半埋的石头：大的带两三块小的
  out.rock = [0, 1, 2, 3].map((k) => { const T = kit(), c = STONE[k % 3]; T.add(rockGeo(900 + k * 7, lv > 1 ? 1 : lv || half ? 2 : 3, 0.72), c, 0, M4(0, 0.12, 0, k, 0.1, 0.08)); for (let i = 0; i < 2 + (k % 2); i++) { const a = R() * 6.28, d = 1.05 + 0.5 * R(), s = 0.16 + 0.24 * R(); T.add(rockGeo(950 + k * 11 + i, lv > 1 ? 0 : 1, 0.8), STONE[(k + i) % 3], 0, M4(Math.cos(a) * d, s * 0.1, Math.sin(a) * d, a, 0.2, 0, s)); } return T.done(150); });
  // 一小片圆石子
  out.pebble = [0, 1, 2].map((k) => { const T = kit(); for (let i = 0; i < 13; i++) { const a = R() * 6.28, d = 0.75 * Math.sqrt(R()), s = 0.02 + 0.045 * R() * R() * R(); const g = weld(lv > 1 ? new THREE.OctahedronGeometry(1.13, 0) : new THREE.IcosahedronGeometry(1, i < 3 && !half && !lv ? 1 : 0)); g.computeVertexNormals(); T.add(g, v3(STONE[i % 3], 0.95 + 0.6 * R()), 0, M4(Math.cos(a) * d, s * 0.18, Math.sin(a) * d, R() * 6, 0, 0, s * 1.25, s * 0.62, s * 0.9)); } return T.done(38); });
  // 贝壳：扇贝、海螺、两片开着的蛤
  out.shell = [0, 1, 2, 3].map((k) => { const T = kit(), pal = [[0.78, 0.70, 0.60], [0.76, 0.56, 0.46], [0.70, 0.64, 0.58], [0.62, 0.44, 0.38], [0.82, 0.78, 0.72]]; for (let i = 0; i < 6; i++) { const a = R() * 6.28, d = 0.6 * Math.sqrt(R()), s = 0.026 + 0.026 * R(), c = pal[Math.floor(R() * 5)], x = Math.cos(a) * d, z = Math.sin(a) * d; if (i % 3 === 2) T.add(whelk(s * 0.9, lv), (v) => mixC(c, [0.45, 0.3, 0.24], 0.5 * vn(v.y * 90, 3, i)), 2, M4(x, s * 0.4, z, R() * 6, 1.35, 0)); else T.add(scallop(s * 1.25, lv), (v) => v3(c, 0.82 + 0.3 * vn(v.x * 60, v.z * 60, i)), 2, M4(x, 0.002, z, R() * 6, (R() - 0.5) * 0.5, (R() - 0.5) * 0.5, 1, R() < 0.25 ? -1 : 1, 1)); } return T.done(26); });
  // 冲上来的海草：一条条扭着的带子叠成一长堆
  out.kelp = [0, 1, 2].map((k) => {
    const T = kit(), P = [], I = [], Cc = []; for (let i = 0; i < (half ? 14 : 30); i++) {
      let x = (R() + R() - 1) * 0.95, z = (R() + R() - 1) * 0.2, a = (R() < 0.7 ? 0 : 1.2) + (R() - 0.5) * 1.3 + (R() < 0.5 ? Math.PI : 0), w = 0.005 + 0.009 * R() * R(), y = 0.006 + 0.035 * R() * R(), n = 6; const L = 0.12 + 0.34 * R() * R() + 0.06, c = mixC([0.10, 0.072, 0.028], [0.25, 0.175, 0.068], R());
      const step = lv > 1 ? 3 : lv ? 2 : 1; for (let j = 0; j <= n; j++) { const b = P.length / 3, q = 1 - 0.7 * Math.abs(j / n - 0.4), tw = Math.sin(j * 1.7 + i) * 0.7; if (j % step === 0) P.push(x - Math.sin(a) * w * q, y + tw * w * 0.8, z + Math.cos(a) * w * q, x + Math.sin(a) * w * q, y - tw * w * 0.8 + 0.004, z - Math.cos(a) * w * q); if (j % step === 0) Cc.push(c, c); if (j < n && j % step === 0) I.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); a += (R() - 0.5) * 1.3; x += (Math.cos(a) * L) / n; z += (Math.sin(a) * L) / n; y = Math.max(0.004, y + (R() - 0.55) * 0.02); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); T.add(g, (v, w, i) => Cc[i], 3); return T.done(60);
  });
  // 漂木：一根晒白的树干，几截断枝
  out.log = [0, 1, 2].map((k) => {
    const T = kit(), L = 3.0 + 1.6 * R(), n = half ? 7 : 11, path = Array.from({ length: n }, (_, i) => { const t = i / (n - 1); return [(t - 0.5) * L, 0.06 + 0.16 * Math.sin(t * 2.6 + k) * (k === 1 ? 1.5 : 0.7) * (t - 0.2), (0.20 * Math.sin(t * 3.4 + k * 2) + 0.07 * Math.sin(t * 9.1 + k)) * L * 0.2, (0.118 - 0.040 * t) * (1 + 0.30 * Math.exp(-t * 9) + 0.10 * Math.sin(t * 19 + k * 3) * (1 - t))]; }), c = WOOD[k], col = (v) => v3(c, 0.8 + 0.4 * vn(v.x * 1.4, v.z * 6 + v.y * 6, k)), uvO = (i, v) => [v.y * 26 + v.z * 26, v.x * 2.2];
    T.add(logGeo(lv ? path.filter((_, i) => i % 2 === 0) : path, half ? 6 : lv ? 5 : 11, k * 5 + 2), col, 1, null, null, uvO);
    for (let b = 0; b < 3; b++) { const i = 3 + Math.floor(R() * (n - 4)), q = path[i], a = R() * 6.28, up = 0.1 + 0.3 * R(), l = 0.3 + 0.55 * R(), r = q[3] * 0.38; T.add(logGeo([[q[0], q[1], q[2], r], [q[0] + Math.cos(a) * l * 0.4 + 0.1, q[1] + up * l * 0.55, q[2] + Math.sin(a) * l * 0.45, r * 0.7], [q[0] + Math.cos(a) * l + 0.2, q[1] + up * l, q[2] + Math.sin(a) * l, r * 0.3]], lv ? 3 : 5, b + k * 3), col, 1, null, null, uvO); }
    return T.done(150);
  });
  // 枯枝：几根小棍子
  out.stick = [0, 1].map((k) => { const T = kit(); for (let i = 0; i < 4; i++) { const a = R() * 3.14, d = R() * 0.4, l = 0.3 + 0.5 * R(), x = Math.cos(a * 3) * d, z = Math.sin(a * 3) * d, r = 0.006 + 0.009 * R(); T.add(logGeo([[x, 0.012, z, r], [x + Math.cos(a) * l * 0.5, 0.03 + 0.03 * R(), z + Math.sin(a) * l * 0.5 + 0.03, r * 0.8], [x + Math.cos(a + 0.3) * l, 0.012 + 0.07 * R(), z + Math.sin(a + 0.3) * l, r * 0.4]], 4, i + k), v3(WOOD[(i + k) % 3], 0.8), 1, null, null, (q, v) => [v.y * 60, v.x * 4]); } return T.done(42); });
  // 风吹到墙脚、岩石脚下的积沙：一条长长的矮沙堆，靠墙那边高，慢慢平到地里
  out.drift = [0, 1, 2].map((k) => {
    const T = kit(), P = [], I = [], U = lv > 1 ? 6 : lv ? 10 : 16, V = lv > 1 ? 3 : lv ? 4 : 7; for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) { const u = (i / U) * 2 - 1, v = j / V, e = Math.pow(Math.max(0, 1 - u * u), 0.75), w = 0.55 + 0.45 * vn(u * 2.6 + k * 7, 3, 61); P.push(u * 1.7, -0.02 + 0.34 * e * w * Math.pow(1 - v, 1.7), -0.15 + v * (0.45 + 0.75 * w) * (0.4 + 0.6 * e)); }
    for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) { const a = j * (U + 1) + i; I.push(a, a + U + 1, a + 1, a + 1, a + U + 1, a + U + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); T.add(g, [0.6, 0.5, 0.38], 5); return T.done(110);
  });
  // 城墙脚的碎石：墙上掉下来的、坡上滚下来的，一小堆一小堆，长着苔（x＝沿着墙、z＝往外）
  out.rub = [0, 1, 2, 3, 4].map((k) => { const T = kit(), R = rng(5100 + k), W = [[0.42, 0.355, 0.265], [0.30, 0.29, 0.275], [0.36, 0.32, 0.26], [0.25, 0.245, 0.235]]; for (let i = 0; i < 12; i++) { const s = i < 3 ? 0.13 + 0.2 * R() : 0.035 + 0.085 * R(), x = (R() - 0.5) * 2.3, z = 0.02 + 0.8 * R() * R() + (i < 3 ? 0 : 0.12), g0 = i >= 3 && lv ? gem(1300 + k * 13 + i) : rockGeo(1300 + k * 13 + i, i < 3 && lv < 2 ? 1 : 0, 0.8).toNonIndexed(); g0.computeVertexNormals(); T.add(g0, v3(W[(i + k) % 4], 0.85 + 0.3 * R()), 6, M4(x, s * 0.18, z, R() * 6.3, (R() - 0.5) * 0.6, (R() - 0.5) * 0.6, s * (1 + 0.4 * R()), s * (0.65 + 0.3 * R()), s)); } return T.done(105); });
  // 树下的落叶：一片片卷着边的叶子
  out.leaf = [0, 1, 2].map((k) => {
    const T = kit(), P = [], I = [], Cc = []; for (let i = 0; i < (half ? 16 : 34); i++) { const a = R() * 6.28, d = 0.95 * Math.sqrt(R()), t = R() * 6.28, l = 0.035 + 0.03 * R(), w = l * 0.42, x = Math.cos(a) * d, z = Math.sin(a) * d, cu = 0.3 + 0.9 * R(), c = mixC(mixC([0.20, 0.17, 0.05], [0.34, 0.19, 0.06], R()), [0.15, 0.20, 0.05], R() < 0.3 ? 0.8 : 0), b = P.length / 3, ct = Math.cos(t), st = Math.sin(t), y = 0.004 + 0.02 * R(); for (const [u, v, h] of [[-1, 0, 0.1], [0, -1, cu], [0, 1, cu * 0.7], [1, 0, 0.35], [0, 0, 0]]) P.push(x + ct * u * l - st * v * w, y + h * w, z + st * u * l + ct * v * w); if (lv) I.push(b, b + 3, b + 1, b, b + 2, b + 3); else I.push(b, b + 4, b + 1, b, b + 2, b + 4, b + 4, b + 3, b + 1, b + 4, b + 2, b + 3); for (let q = 0; q < 5; q++) Cc.push(c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); T.add(g, (v, w, i) => Cc[i], 4); return T.done(40);
  });
  return out;
}

// 一丛沙丘草的叶片（网格里只记「第几片、往哪倒、多长」，弯的样子在着色器里算）。S＝一片分几段
function tuftGeo(n, S, seed, fine) {
  const R = rng(seed), P = [], B = [], I = []; for (let i = 0; i < n; i++) { const a = (i + R() * 0.8) * 2.39996, lean = fine ? 0.2 + 1.15 * R() : 0.1 + 1.0 * Math.sqrt((i + 0.5) / n), len = (fine ? 0.5 + 0.62 * R() : 0.68 + 0.5 * R()) * (1 - 0.12 * lean), b = P.length / 3, rr = R(); for (let s = 0; s <= S; s++) for (const e of s < S ? [-1, 1] : [0]) { P.push(e, s / S, fine ? 1 : 0); B.push(a % 6.2832, lean, len, rr); } for (let s = 0; s < S; s++) { const q = b + s * 2; if (s < S - 1) I.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); else I.push(q, q + 1, q + 2); } }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(P.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute('aB', new THREE.Float32BufferAttribute(B, 4)); g.setIndex(I); g.instanceCount = 0; return g;
}

// ================= ②③④ 摆出来 =================
// lands＝[{ key, P, I, C, pv, rk, yMax, vis() , trees:[{x,z,s}], trails:[[[x,z],…]…], isle }]；free(x, z)＝没有墙、房子
export function buildShore({ scene, camera, lands, clock, half = false, params, free = () => true, night, city = [-20, -640] }) {
  const off = { update() {}, U: SAND_U, probe: () => ({ off: true }) }; if (params && params.get('noshore')) return off;
  const t0 = performance.now(), CS = 8, cells = new Map(), key = (i, j) => (i + 4096) * 8192 + j + 4096, cellOf = (x, z) => { const i = Math.floor(x / CS), j = Math.floor(z / CS), k = key(i, j); let c = cells.get(k); if (!c) cells.set(k, (c = { x: i * CS + CS / 2, z: j * CS + CS / 2, y: 0, n: 0, T: [], D: [] })); return c; };
  const items = [], IT = (k, v, x, y, z, nx, ny, nz, yaw, s, land, sy = s) => items.push({ k, v, x, y, z, nx, ny, nz, yaw, s, sy, land });
  const DENS = half ? 0.45 : 1; let nT = 0;
  const tuft = (R, x, y, z, nx, nz, h, tone, land) => { const c = cellOf(x, z); c.y += y; c.n++; c.land = land; c.T.push([x, y, z, h, R() * 6.2832, tone, nx, nz, R()]); nT++; if (h > 0.3 && R() < 0.6) c.D.push([x, y, z, 0, nx, nz, h * 0.34, 0, h * 0.6, 0.55]); };   // D＝贴地的影子
  const blob = (x, y, z, nx, nz, r, h, a) => cellOf(x, z).D.push([x, y, z, 0, nx, nz, r, 0, h, a]);
  for (const L of lands) {
    const { P, I, C, pv, rk } = L, R = rng(L.seed || 4100), pins = new Map(), PC = 8, pk = (x, z) => key(Math.floor(x / PC), Math.floor(z / PC)), pin = (x, z, cb) => { const k = pk(x, z), l = pins.get(k); if (l) l.push([x, z, cb]); else pins.set(k, [[x, z, cb]]); };
    // 要踩在地上的东西先登记位置，等一下扫三角面的时候才知道那里多高
    for (const t of L.trees || []) {
      const s = t.s || 3, n = Math.round((10 + 9 * s) * DENS); pin(t.x, t.z, (y, nx, nz) => { if (y > 0.6) blob(t.x, y, t.z, nx, nz, 0.42 * s, 0.3, 0.62); });
      for (let i = 0; i < n; i++) { const a = R() * 6.283, d = 0.25 + s * 0.85 * Math.pow(R(), 1.25), x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d, h = (0.34 + 0.3 * R()) * (1.15 - 0.4 * d / (s * 1.1)), tn = 0.15 + 0.5 * R(); pin(x, z, (y, nx, nz) => { if (y > 0.9) tuft(R, x, y, z, nx, nz, h, tn, L); }); }
      for (let i = 0; i < 5 + 2 * s; i++) { const a = R() * 6.283, d = s * 1.1 * Math.sqrt(R()), x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d; pin(x, z, (y, nx, nz, ny) => IT('leaf', i, x, y, z, nx, ny, nz, a * 3, 0.85 + 0.35 * R(), L)); }
      if (R() < 0.7) { const a = R() * 6.283, x = t.x + Math.cos(a) * s * 0.7, z = t.z + Math.sin(a) * s * 0.7; pin(x, z, (y, nx, nz, ny) => IT('stick', 0, x, y, z, nx, ny, nz, a, 1.2, L)); }
    }
    const nearF = new Set(); for (const [fx, fz] of L.foot || []) for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) nearF.add(pk(fx + i * PC, fz + j * PC));   // 城墙脚附近的格子：山上、城里的三角面不用查（省开启时间）
    const RF = rng(9191); for (const [fx, fz, ux, uz] of L.foot || []) { const R = RF;   // 城墙脚：碎石盖住墙和地相接那条笔直的线，墙根长一排草
      const big = vn(fx * 0.11, fz * 0.11, 91), r1 = R(), r2 = R(), r3 = R(), yaw = Math.atan2(ux, uz);
      if (r1 < 0.28 + 1.1 * big * big) pin(fx + ux * 0.12, fz + uz * 0.12, (y, nx, nz, ny) => { if (y > 0.3 && y < 42) IT('rub', Math.floor(r2 * 5), fx + ux * 0.12, y - 0.03, fz + uz * 0.12, nx, ny, nz, yaw, (y < 3.4 ? 0.6 : 0.75) + 0.95 * r3 * r3, L); });
      for (let i = 0; i < 8; i++) { const o = 0.08 + 0.75 * R() * R(), a = (R() - 0.5) * 1.5, x = fx + ux * o - uz * a, z = fz + uz * o + ux * a, h = (0.3 + 0.42 * R()) * (1.15 - 0.5 * o), t = 0.45 * R(); if (R() < 0.95) pin(x, z, (y, nx, nz) => { if (y > 1.3 && y < 42) tuft(R, x, y, z, nx, nz, h, t, L); }); }
    }
    for (const tr of L.trails || []) {   // 脚印：一步约 68 公分，左右脚分开 11 公分
      let left = 1, rest = 0; for (let q = 1; q < tr.length; q++) { const [ax, az] = tr[q - 1], [bx, bz] = tr[q], d = Math.hypot(bx - ax, bz - az) || 1, dx = (bx - ax) / d, dz = (bz - az) / d; let s = rest; for (; s < d; s += 0.66 + 0.05 * R()) { left = -left; const x = ax + dx * s - dz * left * 0.105 + (R() - 0.5) * 0.04, z = az + dz * s + dx * left * 0.105 + (R() - 0.5) * 0.04, yaw = Math.atan2(dx, dz) + left * 0.12 + (R() - 0.5) * 0.14, m = left; pin(x, z, (y, nx, nz) => { if (y > 0.25) cellOf(x, z).D.push([x, y, z, yaw, nx, nz, 0.17, m, 0, 0.85]); }); } rest = s - d; }
    }
    const D8 = Array.from({ length: 8 }, (_, k) => [Math.cos(k * 0.7854), Math.sin(k * 0.7854)]);
    // ---- 扫一遍地面的三角面 ----
    const yM = L.yMax || 1e9, seen = new Set();
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, ya = P[a + 1], yb = P[b + 1], yc = P[c + 1], lo = Math.min(ya, yb, yc); if (lo > yM && !(L.foot && lo < 40 && nearF.has(pk(P[a], P[a + 2])))) continue; if (Math.max(ya, yb, yc) < -0.4) continue;
      const ax = P[a], az = P[a + 2], ux = P[b] - ax, uy = yb - ya, uz = P[b + 2] - az, vx = P[c] - ax, vy = yc - ya, vz = P[c + 2] - az; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; } const nl = Math.hypot(nx, ny, nz); if (nl < 1e-6) continue; nx /= nl; ny /= nl; nz /= nl; const A = (nl * ny) / 2, D = ux * vz - vx * uz; if (Math.abs(D) < 1e-9) continue;
      if (pins.size) { const x0 = Math.min(ax, ax + ux, ax + vx), x1 = Math.max(ax, ax + ux, ax + vx), z0 = Math.min(az, az + uz, az + vz), z1 = Math.max(az, az + uz, az + vz); for (let i = Math.floor(x0 / PC); i <= Math.floor(x1 / PC); i++) for (let j = Math.floor(z0 / PC); j <= Math.floor(z1 / PC); j++) { const l = pins.get(key(i, j)); if (l) for (const q of l) { if (seen.has(q)) continue; const px = q[0] - ax, pz = q[1] - az, u = (px * vz - vx * pz) / D, v = (ux * pz - px * uz) / D; if (u < -1e-5 || v < -1e-5 || u + v > 1.00001) continue; seen.add(q); q[2](ya + uy * u + vy * v, nx, nz, ny); } } }
      if (lo > yM) continue;
      if (ny < 0.8 || (pv && Math.max(pv[I[t]], pv[I[t + 1]], pv[I[t + 2]]) > 0.12) || (rk && Math.max(rk[I[t]], rk[I[t + 1]], rk[I[t + 2]]) > 0.4)) continue;
      const g0 = C[a] - C[a + 1], g1 = C[b] - C[b + 1], g2 = C[c] - C[c + 1]; if (Math.max(g0, g1, g2) < -0.12) continue;   // 整片都是草地
      const drop = (dens, cb) => { let n = A * dens; n = Math.floor(n) + (R() < n % 1 ? 1 : 0); for (let k = 0; k < n; k++) { let u = R(), v = R(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const x = ax + ux * u + vx * v, z = az + uz * u + vz * v, y = ya + uy * u + vy * v; cb(x, y, z, g0 * (1 - u - v) + g1 * u + g2 * v); } };
      // 草丛：越靠近草地越密；沙地里零星几丛
      if (Math.max(ya, yb, yc) > 1.0) drop((L.isle ? 3.0 : 3.0) * DENS, (x, y, z, g) => {
        const n = vn(x * 0.35, z * 0.35, 21) * 0.6 + vn(x * 1.1, z * 1.1, 22) * 0.4, e = g + 0.05 + (n - 0.5) * 0.12, w = Math.max(1 - sst(-0.02, 0.17, e), L.isle ? 0 : 0.75 * sst(0.55, 0.72, vn(x * 0.12, z * 0.12, 23)) * sst(1.2, 1.8, y)), far = L.isle ? 0 : sst(-0.03, -0.1, g); if (y < 1.05 || R() > (w * w * 1.25 + 0.012) * (1 - 0.8 * far) || !free(x, z)) return;
        tuft(R, x, y, z, nx, nz, (L.isle ? (0.3 + 0.62 * R() * R()) * (0.75 + 0.6 * vn(x * 0.21 + 5, z * 0.21, 27)) : 0.26 + 0.3 * R()) * (0.6 + 0.6 * w), Math.min(1, 0.25 + 0.6 * (1 - w) + 0.3 * R()), L);
      });
      if (Math.min(g0, g1, g2) < 0.02) continue;   // 下面的只放在沙上
      const S = L.bits === undefined ? 1 : L.bits, str = vn(ax * 0.02 + 9, az * 0.02, 41), peb = sst(0.5, 0.72, vn(ax * 0.035, az * 0.035 + 30, 42)), mid = (ya + yb + yc) / 3; if (!S) continue;
      if (!L.isle || mid < 7) drop(0.5 * S, (x, y, z) => {   // 墙脚、岩石脚的积沙：旁边一米内有挡着的东西才堆
        if (!free(x, z) || y < 0.5) return; let ox = 0, oz = 0; for (const [c, q] of D8) if (!free(x + c * 0.95, z + q * 0.95)) { ox += c; oz += q; } const l = Math.hypot(ox, oz); if (l < 0.5) return; ox /= l; oz /= l; if (free(x + ox * 0.95, z + oz * 0.95) || R() < 0.45) return;
        IT('drift', Math.floor(R() * 3), x + ox * 0.45, y - 0.01, z + oz * 0.45, nx, ny, nz, Math.atan2(-ox, -oz), 0.7 + 0.6 * R(), L, 0.7 + 0.7 * R());
      });
      if (mid < 2.6) {
        drop(0.5 * S, (x, y, z) => { const e2 = 0.95 + 0.5 * vn(x * 0.09, z * 0.09, 51); if (Math.abs(y - e2) < 0.14 + 0.1 * R() && R() < 0.3 + str && free(x, z)) { const yaw = Math.atan2(nx, nz) + (R() - 0.5) * 0.5; IT('kelp', Math.floor(R() * 3), x, y, z, nx, ny, nz, yaw, 0.8 + 0.6 * R(), L); } });
        drop(0.05 * S, (x, y, z) => { if (y > 0.25 && y < 2.2 && free(x, z)) IT('shell', Math.floor(R() * 4), x, y, z, nx, ny, nz, R() * 6.28, 0.95 + 0.7 * R(), L); });
        drop((0.012 + 0.13 * peb) * S, (x, y, z) => { if (y > -0.2 && y < 1.9 && free(x, z)) IT('pebble', Math.floor(R() * 3), x, y, z, nx, ny, nz, R() * 6.28, 0.9 + 0.8 * R(), L); });
        drop((0.0016 + 0.022 * peb) * S, (x, y, z) => { if (y > -0.35 && y < 2.3 && free(x, z)) { const s = 0.13 + 0.62 * Math.pow(R(), 2.6); IT('rock', Math.floor(R() * 4), x, y, z, nx * 0.4, 1, nz * 0.4, R() * 6.28, s, L, s * (0.75 + 0.5 * R())); blob(x, y, z, nx, nz, s * 1.12, s * 0.7, 0.72); } });
        drop(0.0021 * S, (x, y, z) => { if (y > 0.95 && y < 2.4 && free(x, z) && free(x + 1.8, z) && free(x - 1.8, z) && free(x, z + 1.8) && free(x, z - 1.8)) { const yaw = Math.atan2(nx, nz) + (R() - 0.5) * 1.1, s = 0.75 + 0.6 * R(); IT('log', Math.floor(R() * 3), x, y, z, nx, ny, nz, yaw, s, L); for (let q = -2; q <= 2; q++) { const d = q * 0.5 * s; blob(x + Math.cos(yaw) * d, y - (nx * Math.cos(yaw) - nz * Math.sin(yaw)) / ny * d, z - Math.sin(yaw) * d, nx, nz, 0.3 * s, 0.24 * s, 0.6); } } });
      }
      if (L.isle && mid >= 2.6 && mid < 11) {
        drop(0.0007 * S, (x, y, z) => { if (free(x, z)) { const yaw = R() * 6.28, s = 0.9 + 0.7 * R(); IT('log', Math.floor(R() * 3), x, y, z, nx, ny, nz, yaw, s, L); blob(x, y, z, nx, nz, 0.6 * s, 0.24 * s, 0.5); } });
        drop(0.0022 * S, (x, y, z) => { if (vn(x * 0.03 + 4, z * 0.03, 47) > 0.55 && free(x, z)) { const s = 0.25 + 0.95 * Math.pow(R(), 2); IT('rock', Math.floor(R() * 4), x, y, z, nx * 0.4, 1, nz * 0.4, R() * 6.28, s, L, s * (0.75 + 0.4 * R())); blob(x, y, z, nx, nz, s * 1.12, s * 0.7, 0.72); } });
      }
      drop(0.012 * S, (x, y, z) => { if (y > 1.0 && free(x, z)) IT('stick', Math.floor(R() * 2), x, y, z, nx, ny, nz, R() * 6.28, 0.8 + 0.6 * R(), L); });
    }
  }

  const G3 = new THREE.Group(); G3.name = 'shore'; scene.add(G3);
  // ---- ③ 小东西 ----
  const SH = shapes(half), names = Object.keys(SH), LV = half ? [SH] : [SH, shapes(false, 1), shapes(false, 2)], all = LV.flatMap((S) => names.flatMap((n) => S[n])), nv = all.reduce((s, g) => s + g.attributes.position.count, 0), ni = all.reduce((s, g) => s + g.index.count, 0);
  const bmat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  bmat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, NZ_U, SAND_U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aK; attribute float aR; varying vec4 vK; varying vec3 vSP; varying vec3 vSN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n{ float d = distance(cameraPosition, batchingMatrix[3].xyz); transformed *= 1.0 - smoothstep(0.68, 0.98, d / aR); vK = aK; vSN = mat3(batchingMatrix) * normal; }')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvSP = (modelMatrix * batchingMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vK; varying vec3 vSP; varying vec3 vSN; uniform vec4 uSnd; uniform vec3 uSndT;\n' + NZ_GLSL)
      .replace('#include <color_fragment>', `#include <color_fragment>
{ int m = int(vK.x + 0.5); float ps = fwidth(vSP.x) + fwidth(vSP.z) + fwidth(vSP.y), k = 1.0 - smoothstep(0.02, 0.1, ps); vec3 n = normalize(vSN);
  if (m == 0 || m == 6) { vec3 du = m == 6 ? mix(vec3(0.085, 0.1, 0.034), vec3(0.17, 0.15, 0.07), nzN(vSP.xz * 5.0)) : vec3(0.62, 0.52, 0.40); vec2 q = abs(n.y) > 0.6 ? vSP.xz : (abs(n.x) > abs(n.z) ? vSP.zy : vSP.xy); float a = nzN(q * 2.3), b = nzN(q * 9.0 + 5.0), c = nzN(q * 34.0 + 9.0); diffuseColor.rgb *= (0.62 + 0.5 * a + 0.3 * b * k) * (1.0 + 0.5 * (c - 0.5) * k); diffuseColor.rgb *= mix(vec3(1.08, 1.0, 0.9), vec3(0.93, 0.99, 1.06), a);
    diffuseColor.rgb = mix(diffuseColor.rgb, du, 0.8 * smoothstep(0.55, 0.95, n.y + 0.5 * (b - 0.5)) * smoothstep(0.35, 0.6, a) * 0.8 + 0.7 * (1.0 - smoothstep(0.0, 0.2, vK.y + 0.16 * (b - 0.5)))); float wt = 1.0 - smoothstep(0.35, 0.75, vSP.y + 0.3 * (a - 0.5)); diffuseColor.rgb *= mix(vec3(1.0), vec3(0.58, 0.59, 0.56), wt); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.075, 0.03), 0.6 * (1.0 - smoothstep(0.1, 0.42, vSP.y + 0.3 * (b - 0.5)))); }
  else if (m == 1) { float g = nzN(vec2(vK.z, vK.w)), c = nzN(vec2(vK.z * 2.7 + 9.0, vK.w * 0.6)); diffuseColor.rgb *= 0.72 + 0.42 * g; diffuseColor.rgb *= 1.0 - 0.55 * smoothstep(0.62, 0.78, c) * k; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.60, 0.50, 0.385), 0.75 * (1.0 - smoothstep(-0.02, 0.07, vK.y + 0.05 * (c - 0.5)))); }
  else if (m == 5) { vec2 p = vSP.xz; diffuseColor.rgb = mix(vec3(0.600, 0.496, 0.372), vec3(0.735, 0.636, 0.512), smoothstep(0.2, 0.8, nzN(p * 0.031 + 21.0) * 0.55 + nzN(p * 0.12 + 4.0) * 0.45)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.70, 0.545, 0.43), 0.45 * smoothstep(0.55, 0.8, nzN(p * 0.052 + 40.0))) * (1.0 + 0.14 * (nzN(p * 7.0) - 0.5) + 0.2 * (nzH(floor(p * 90.0)) - 0.5) * k); }
  if (m != 5) diffuseColor.rgb *= mix(0.55, 1.0, smoothstep(-0.25, 0.35, n.y)); diffuseColor.rgb *= uSndT; }`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= mix(1.0, uSnd.x, 0.7); reflectedLight.indirectDiffuse *= uSnd.y;');
    if (night) night(sh, 'vSP');
  };
  bmat.customProgramCacheKey = () => 'shore-bits-2';
  const bm = new THREE.BatchedMesh(Math.max(1, items.length), nv, ni, bmat); bm.name = 'shore-bits'; bm.sortObjects = false; bm.receiveShadow = true; bm.layers.set(1); bm.renderOrder = -20; bm.frustumCulled = false; bm.raycast = () => {};
  const gid = {}, gfar = {}; for (const n of names) { gid[n] = SH[n].map((g) => bm.addGeometry(g)); gfar[n] = SH[n].map((_, i) => LV.map((S, l) => (l ? bm.addGeometry(S[n][i]) : gid[n][i]))); } const mt = new THREE.Matrix4(), qA = new THREE.Quaternion(), qB = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), nn = new THREE.Vector3(), ps = new THREE.Vector3(), sc = new THREE.Vector3();
  for (const o of items) { o.R = SH[o.k][0].userData.R; o.id = bm.addInstance(gid[o.k][o.v % gid[o.k].length]); o.lv = 0; { const q = FARK[o.k], m = o.k === 'rock' ? Math.max(o.s, o.sy) / 0.42 : o.s; o.d1 = (q[0] * m) ** 2; o.d2 = (q[1] * m) ** 2; } nn.set(o.nx, o.ny, o.nz).normalize(); qA.setFromUnitVectors(up, nn); qB.setFromAxisAngle(up, o.yaw); bm.setMatrixAt(o.id, mt.compose(ps.set(o.x, o.y, o.z), qA.multiply(qB), sc.set(o.s, o.sy, o.s))); bm.setVisibleAt(o.id, false); o.on = false; }
  G3.add(bm);

  // ---- ② 沙丘草 ----
  const CAP = half ? 1000 : 4800, QUOTA = half ? [[1000, 450, 120], [1000, 450, 120]] : [[1700, 650, 210], [4800, 3000, 1000]], RA = half ? 56 : 88, RB = 13, RM = 20;   // QUOTA＝[远处最多几丛, 近处, 最近那圈加细叶的]：看得到城（一百多万面）时省一点、看不到城时放开
  for (const c of cells.values()) { c.y /= Math.max(1, c.n); c.T.sort((a, b) => b[8] - a[8]); c.a = new Float32Array(c.T.flatMap((t) => t.slice(0, 4))); c.b = new Float32Array(c.T.flatMap((t) => [t[4], t[5], t[6], t[7]])); c.r = new Float32Array(c.T.map((t) => 0.3 + 0.7 * t[8])); c.nT = c.T.length; c.T = null; c.da = new Float32Array(c.D.flatMap((d) => [d[0], d[1], d[2], d[3]])); c.db = new Float32Array(c.D.flatMap((d) => [d[4], d[5], d[6], d[7]])); c.dc = new Float32Array(c.D.flatMap((d) => [d[8], d[9]])); c.nD = c.D.length; c.D = null; }
  const dyn = (n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * k), k); a.setUsage(THREE.DynamicDrawUsage); return a; }, aA = dyn(CAP, 4), aBf = dyn(CAP, 4), aRr = dyn(CAP, 1), a2A = dyn(CAP, 4), a2B = dyn(CAP, 4), a2R = dyn(CAP, 1), TU = { ...NZ_U, ...SAND_U, uTT: clock || { value: 0 }, uTPx: { value: 0.001 }, uTRA: { value: RA }, uTRB: { value: RB } };
  const gA = tuftGeo(half ? 5 : 7, 2, 31, false), gB = tuftGeo(half ? 14 : 26, 2, 57, true), gC = tuftGeo(half ? 5 : 7, 1, 31, false); for (const g of [gA, gB]) { g.setAttribute('tA', aA); g.setAttribute('tB', aBf); g.setAttribute('tR', aRr); } gC.setAttribute('tA', a2A); gC.setAttribute('tB', a2B); gC.setAttribute('tR', a2R);
  const tmat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  tmat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, TU);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>' + NL + 'attribute vec4 aB, tA, tB; attribute float tR; uniform float uTT, uTPx, uTRA, uTRB; varying vec3 vTC, vTP; varying float vTY; vec3 tPos, tNor;' + NL + NZ_GLSL)
      .replace('#include <beginnormal_vertex>', [
        '{ vec3 P = tA.xyz; float d = distance(cameraPosition, P), fine = position.z, f = 1.0 - smoothstep(0.66, 1.0, d / ((fine > 0.5 ? uTRB : uTRA) * tR)), h = tA.w * f, t = position.y;',
        '  vec3 N = normalize(vec3(tB.z, 1.0, tB.w)); float a = aB.x + tB.x; vec2 q = vec2(cos(a), sin(a)); vec3 O = vec3(q.x, 0.0, q.y), S = vec3(-q.y, 0.0, q.x);',
        '  float L = h * aB.z, le = aB.y, r0 = (0.03 + 0.2 * aB.w) * tA.w;',
        // 风：跟草地同一阵（从西边来）
        '  float wv = sin(dot(P.xz, vec2(0.42, 0.13)) - uTT * 1.25 + 2.6 * nzN(P.xz * 0.09 + 5.0)) * 0.5 + 0.5, gu = wv * wv * (0.35 + 0.65 * smoothstep(0.25, 0.8, nzN(P.xz * 0.018 - vec2(uTT * 0.09, 0.0)))), bd = 0.1 + 0.42 * gu + 0.05 * sin(uTT * 4.1 + aB.w * 40.0 + tB.x) * (0.4 + gu);',
        '  float ou = le * (0.22 * t + 0.85 * t * t), upw = t * (1.0 - 0.5 * le * t * t);',   // 先往上，越到尖越往外垂
        '  vec3 c = P - N * 0.02 + O * r0 * smoothstep(0.0, 0.3, h) + O * ou * L + N * upw * L + vec3(1.0, 0.0, 0.28) * bd * t * t * L;',
        '  float w = (fine > 0.5 ? 0.0030 : 0.0046) * (1.0 - 0.8 * t * t) * (0.7 + 0.6 * aB.w) * step(0.01, h); w = max(w, d * uTPx * (fine > 0.5 ? 0.5 : 0.72) * step(0.01, h) * (1.0 - 0.5 * t));',   // 远了叶子至少留大半个像素宽，才不会一闪一闪
        '  tPos = c + S * position.x * w; vec3 bn = normalize(cross(S, O * (0.35 + 1.5 * t) * le + N)); if (bn.y < 0.0) bn = -bn; tNor = normalize(mix(bn, normalize(N + O * 0.5), 0.62) + S * position.x * 0.25);',
        '  float s = clamp(tB.y + 0.35 * (aB.w - 0.5), 0.0, 1.0); vec3 g = mix(vec3(0.135, 0.180, 0.062), vec3(0.345, 0.312, 0.150), s); g = mix(g, vec3(0.42, 0.335, 0.185), smoothstep(0.7, 1.0, aB.w + 0.25 * s) * 0.8);',   // 青的、半枯的、整片枯的
        '  vTC = mix(g * 0.6 + vec3(0.06, 0.042, 0.02), mix(g, vec3(0.36, 0.30, 0.16), 0.35 * t), smoothstep(0.0, 0.55, t)); vTY = t; vTP = tPos; }',
        'vec3 objectNormal = tNor;'].join(NL))
      .replace('#include <begin_vertex>', 'vec3 transformed = tPos;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTC, vTP; varying float vTY; uniform vec4 uSnd; uniform vec3 uSndL;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = vTC;')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')   // 叶子两面都照同一个法线（不分正反，才不会一半黑）
      .replace('#include <lights_fragment_end>', ['#include <lights_fragment_end>',
        '#if NUM_DIR_LIGHTS > 0', '{ vec3 V = normalize(vViewPosition), L = directionalLights[0].direction; float tr = pow(max(0.0, dot(V, -L)), 3.0); reflectedLight.directDiffuse += directLight.color * diffuseColor.rgb * vec3(1.25, 1.1, 0.5) * (0.10 + 0.5 * tr) * vTY; }', '#endif',   // 逆光时叶尖透亮（directLight.color 已经乘过影子）
        'reflectedLight.directDiffuse *= mix(1.0, uSnd.x, 0.5); reflectedLight.indirectDiffuse *= mix(0.55, 1.12, smoothstep(0.0, 0.6, vTY));'].join(NL));
    if (night) night(sh, 'vTP', '0.8');
  };
  tmat.customProgramCacheKey = () => 'shore-tuft-1';
  const mA = new THREE.Mesh(gA, tmat), mB = new THREE.Mesh(gB, tmat), mC = new THREE.Mesh(gC, tmat); for (const m of [mA, mB, mC]) { m.name = 'shore-tuft'; m.frustumCulled = false; m.receiveShadow = true; m.layers.set(1); m.renderOrder = -20; m.visible = false; m.raycast = () => {}; G3.add(m); }

  // ---- ④ 贴地的影子、脚印（2 × 底色 × 这里的颜色：0.5＝不变） ----
  const CD = half ? 900 : 2400, dA = dyn(CD, 4), dB = dyn(CD, 4), dC = dyn(CD, 2), gD = new THREE.InstancedBufferGeometry(); gD.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, -1, 0, 1, 1, 0, 1], 3)); gD.setIndex([0, 2, 1, 1, 2, 3]); gD.setAttribute('dA', dA); gD.setAttribute('dB', dB); gD.setAttribute('dC', dC); gD.instanceCount = 0;
  const dmat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstColorFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: { ...SAND_U },
    vertexShader: ['attribute vec4 dA, dB; attribute vec2 dC; uniform vec3 uSndL; varying vec2 vU; flat varying vec4 vD; flat varying vec2 vL; varying float vF;',   // dA＝x y z 转角；dB＝法线 x z、半径、哪只脚（0＝影子）；dC＝多高、多浓
      'void main() { vec3 P = dA.xyz, N = normalize(vec3(dB.x, 1.0, dB.y)); float r = dB.z, d = distance(cameraPosition, P); vec2 L = normalize(uSndL.xz); float cot = length(uSndL.xz) / max(uSndL.y, 0.02); vec2 q;',
      '  if (dB.w == 0.0) { float len = min(dC.x * cot, 7.0 * r), s = position.x * 0.5 + 0.5; vec2 D = -L; q = D * mix(-r * 1.15, len + r, s) + vec2(-D.y, D.x) * position.z * r * 1.15; vU = vec2(mix(-1.15, len / r + 1.0, s), position.z * 1.15); vD = vec4(len / r, 0.0, dC.y, 0.0); vL = vec2(0.0); }',
      '  else { float c = cos(dA.w), n = sin(dA.w); vec2 e = position.xz * vec2(0.12, 0.193); q = vec2(e.x * c + e.y * n, -e.x * n + e.y * c); vU = e * vec2(dB.w, 1.0); vD = vec4(0.0, 1.0, dC.y, 0.0); vL = vec2(L.x * c - L.y * n, L.x * n + L.y * c) * vec2(dB.w, 1.0) * min(cot, 3.2); }',
      '  P += vec3(q.x, -(N.x * q.x + N.z * q.y) / N.y + 0.012 + 0.0006 * d, q.y); vF = 1.0 - (dB.w == 0.0 ? smoothstep(0.6, 1.0, d / (12.0 + 105.0 * r)) : smoothstep(0.55, 1.0, d / 34.0)); gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.0); if (vF <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }'].join(NL),
    fragmentShader: ['varying vec2 vU; flat varying vec4 vD; flat varying vec2 vL; varying float vF;',
      'float sole(vec2 p) { float a = length((p - vec2(0.004, 0.05)) / vec2(0.052, 0.085)) - 1.0, b = length((p - vec2(-0.002, -0.085)) / vec2(0.038, 0.047)) - 1.0, c = length((p - vec2(-0.008, -0.02)) / vec2(0.030, 0.075)) - 1.0; float k = min(a, min(b, c)); return k; }',
      'void main() { vec3 c = vec3(1.0);',
      '  if (vD.y < 0.5) { float x = vU.x, e = clamp(x, 0.0, vD.x), dd = length(vec2(x - e, vU.y)), g = clamp(x / max(vD.x, 0.3), 0.0, 1.0), sh = (1.0 - smoothstep(0.25 + 0.2 * (1.0 - g), 1.1, dd)) * (1.0 - 0.75 * g), ao = 1.0 - smoothstep(0.1, 1.1, length(vU)); c = mix(vec3(1.0), vec3(0.42, 0.44, 0.52), clamp(sh * 0.8 + ao * 0.45, 0.0, 1.0) * vD.z * vF); }',
      '  else { vec2 vU1 = vU * 1.09; float s = sole(vU1); vec2 h = vec2(0.006, 0.0), g = vec2(sole(vU1 + h.xy) - s, sole(vU1 + h.yx) - s) / 0.006 * 0.05; float rim = (1.0 - smoothstep(0.0, 0.3, abs(s))), inn = 1.0 - smoothstep(-0.25, 0.05, s), out1 = smoothstep(0.0, 0.15, s) * (1.0 - smoothstep(0.15, 0.55, s));',
      '    float lt = dot(normalize(g + 1e-5), vL) * 0.34; c = vec3(1.0 - 0.24 * inn + clamp(-lt * rim * 1.2, -0.5, 0.5) + clamp(lt * out1 * 0.8, -0.25, 0.3)); c = mix(vec3(1.0), c, vF * vD.z); }',
      '  gl_FragColor = vec4(c * 0.5, 1.0); }'].join(NL) });
  const mD = new THREE.Mesh(gD, dmat); mD.name = 'shore-decal'; mD.frustumCulled = false; mD.layers.set(1); mD.renderOrder = 1; mD.visible = false; mD.raycast = () => {}; G3.add(mD);

  // ---- 镜头走动、转头：挑附近的格子 ----
  const list = [...cells.values()], pc = new THREE.Vector3(1e9, 0, 0), pd = new THREE.Vector3(), dir = new THREE.Vector3(), st = { tufts: 0, near: 0, decals: 0, bits: 0, ms: 0 }, build = performance.now() - t0; let bits0 = new THREE.Vector3(1e9, 0, 0), vis0 = '', wantA = RA, wantB = RB, moving = false;
  function fill() {
    const cam = camera.position, hf = Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect) + 0.16, fl = Math.hypot(dir.x, dir.z), all = fl < 0.6, L = [];
    for (const c of list) { const d = Math.max(0, Math.hypot(c.x - cam.x, c.y - cam.y, c.z - cam.z) - 5.7); if (d > RA) continue; if (c.land && c.land.vis && !c.land.vis()) continue; if (!all) { const mx = c.x - cam.x, mz = c.z - cam.z, l = Math.hypot(mx, mz); if (l > 8) { const a = Math.acos(Math.max(-1, Math.min(1, (mx * dir.x + mz * dir.z) / (l * fl)))); if (a > hf + Math.asin(Math.min(1, 6.2 / l))) continue; } } L.push([d, c]); }
    L.sort((a, b) => a[0] - b[0]); const cx = city[0] - cam.x, cz = city[1] - cam.z, cl = Math.hypot(cx, cz), [CW, CA, NC] = QUOTA[!all && cl > 700 && (cx * dir.x + cz * dir.z) / (cl * fl) < Math.cos(Math.min(3, hf + Math.atan(420 / cl))) ? 1 : 0]; let n = 0, m = 0, near = 0, w = 0, cutB = RB, cutA = RA, open = true;
    for (const [d, c] of L) {
      let k = c.nT; if (d > RA * 0.3) { let lo = 0, hi = c.nT; while (lo < hi) { const q = (lo + hi) >> 1; if (c.r[q] * RA > d) lo = q + 1; else hi = q; } k = lo; } const lite = d > RM || n + k > CA;   // 近处满了：后面的用省面版（样子一样，只是每片叶子少一段）
      if (k > 0 && lite) { if (w + k > CW && cutA === RA) cutA = Math.max(20, d); k = d < TU.uTRA.value ? Math.min(k, CAP - w) : Math.min(k, Math.max(0, CW - w)); if (k > 0) { a2A.array.set(k === c.nT ? c.a : c.a.subarray(0, k * 4), w * 4); a2B.array.set(k === c.nT ? c.b : c.b.subarray(0, k * 4), w * 4); a2R.array.set(k === c.nT ? c.r : c.r.subarray(0, k), w); w += k; } }
      else if (k > 0) { aA.array.set(k === c.nT ? c.a : c.a.subarray(0, k * 4), n * 4); aBf.array.set(k === c.nT ? c.b : c.b.subarray(0, k * 4), n * 4); aRr.array.set(k === c.nT ? c.r : c.r.subarray(0, k), n); n += k; if (d < RB) { if (open && (n <= NC || d < TU.uTRB.value - 0.5)) { near = n; if (n > NC && cutB === RB) cutB = Math.max(6, d + 3); } else if (open) { open = false; if (cutB === RB) cutB = Math.max(6, d + 3); } } }
      const e = d > 70 ? 0 : Math.min(c.nD, CD - m); if (e > 0) { dA.array.set(e === c.nD ? c.da : c.da.subarray(0, e * 4), m * 4); dB.array.set(e === c.nD ? c.db : c.db.subarray(0, e * 4), m * 4); dC.array.set(e === c.nD ? c.dc : c.dc.subarray(0, e * 2), m * 2); m += e; }
    }
    for (const [a, k] of [[aA, n * 4], [aBf, n * 4], [aRr, n], [a2A, w * 4], [a2B, w * 4], [a2R, w], [dA, m * 4], [dB, m * 4], [dC, m * 2]]) { a.clearUpdateRanges(); if (k) { a.addUpdateRange(0, k); a.needsUpdate = true; } }
    wantA = cutA; wantB = cutB; gA.instanceCount = n; gB.instanceCount = near; gC.instanceCount = w; mC.visible = w > 0; st.far = w; gD.instanceCount = m; mA.visible = n > 0; mB.visible = near > 0; mD.visible = m > 0; st.tufts = n; st.near = near; st.decals = m; pc.copy(cam); pd.copy(dir);
  }
  return {
    group: G3, U: SAND_U, mats: [bmat, tmat, dmat],
    probe: () => ({ ...st, items: items.length, allTufts: nT, cells: list.length, build: Math.round(build), kinds: names.map((n) => n + ':' + items.filter((o) => o.k === n).length).join(' ') }),
    items,
    update() {
      const cam = camera.position, t1 = performance.now(); camera.getWorldDirection(dir); TU.uTPx.value = (2 * Math.tan((camera.fov * Math.PI) / 360)) / 1080;
      const v = lands.map((l) => (!l.vis || l.vis() ? 1 : 0)).join('');
      if (cam.distanceToSquared(bits0) > 2 || v !== vis0) { bits0.copy(cam); st.bits = 0; for (const o of items) { const dx = o.x - cam.x, dy = o.y - cam.y, dz = o.z - cam.z, dd = dx * dx + dy * dy + dz * dz, on = dd < o.R * o.R && (!o.land.vis || o.land.vis()); if (on) { st.bits++; if (!half) { const h = o.lv ? 0.85 : 1, l = dd > o.d2 * (o.lv > 1 ? 0.85 : 1) ? 2 : dd > o.d1 * h ? 1 : 0; if (l !== o.lv) { o.lv = l; bm.setGeometryIdAt(o.id, gfar[o.k][o.v % gfar[o.k].length][l]); } } } if (on !== o.on) { o.on = on; bm.setVisibleAt(o.id, on); } } bm.visible = st.bits > 0; }
      if (v !== vis0 || cam.distanceToSquared(pc) > 1.5 || dir.dot(pd) < 0.9975) { const jump = cam.distanceToSquared(pc) > 400; fill(); if (jump) for (let q = 0; q < 2; q++) { TU.uTRA.value = wantA; TU.uTRB.value = wantB; fill(); } } vis0 = v; TU.uTRA.value += (wantA - TU.uTRA.value) * 0.06; TU.uTRB.value += (wantB - TU.uTRB.value) * 0.06; { const mv = Math.abs(wantA - TU.uTRA.value) + Math.abs(wantB - TU.uTRB.value) > 0.3; if (moving && !mv) fill(); moving = mv; }   // 草太密放不下：范围慢慢缩小，不会一片突然不见
      st.ms = Math.max(st.ms * 0.98, performance.now() - t1);
    },
  };
}
