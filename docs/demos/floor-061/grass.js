// 第 61 层：草地（2026-12-24）
// 以前草地只是地面着色器涂的一片绿，近看像油漆。现在分两层：
//   ① 地面：开网页时用显卡「种」一块 1.7 米见方的草皮（七千多根草叶从正上方拍下来：明暗、朝向、枯的那几根），铺在草地上；
//      再加大块的深浅、枯草、三叶草、露出来的土、踩出来的小路、公园割草的条纹。远看是柔和的橄榄绿，近看一根一根
//   ② 真的草：镜头附近二十多米内，在「真的是草」的地方长出一丛丛草和小野花（用 flora.js 拍好的叶子合图）。
//      一次绘制；每一丛的位置由世界座标决定（走开再回来还在原地）；随风一阵阵伏倒；远了一丛一丛慢慢变矮不见，不会一圈跳出来
// 「哪里露土、哪里长得密」两层用同一条公式（ZONE），所以草长在绿的地方、小路上不长草
import * as THREE from 'three';
import { NZ_U, NZ_GLSL, dropMSAA } from './noise.js';

const NL = '\n', TILE = 1.7;   // 一块草皮铺几米
// ---- 两层共用的公式 ----
//   grZone(世界 xz)＝x 几成枯、y 几成密、z 几成露土（小路、秃的地方）、w 几成三叶草
//   grTone(…)＝这一点的草该是什么颜色；L＝原来那片地的亮度（公园亮一点、灌木坡暗一点）
export const HILL_N = { uGrN: { value: 0 } };   // 0 白天、黄昏，1 夜里：草压暗压灰（月光下看不出那么绿）
export const ZONE = [ NZ_GLSL,
  'uniform float uGrN;', 'vec3 grNight(vec3 c) { return mix(c, dot(c, vec3(0.3, 0.6, 0.1)) * vec3(0.76, 0.99, 1.06), 0.6 * uGrN) * (1.0 - 0.63 * uGrN); }',
  'float gH(vec2 p) { return nzH(p); }',
  'float gN(vec2 p) { return nzN(p); }',
  'vec3 gD(vec2 p) { vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f), d = 6.0 * f * (1.0 - f); float a = gH(i), b = gH(i + vec2(1.0, 0.0)), c = gH(i + vec2(0.0, 1.0)), k = gH(i + vec2(1.0, 1.0)); return vec3(mix(mix(a, b, u.x), mix(c, k, u.x), u.y), d * vec2(mix(b - a, k - c, u.y), mix(c - a, k - b, u.x))); }',   // 噪声＋它往哪边变多快
  'vec4 grZone(vec2 p) {',
  '  float a = gN(p * 0.055 + 11.0), b = gN(p * 0.24 + 3.0), c = gN(p * 0.93 + 7.0);',
  '  float dry = smoothstep(0.5, 0.78, a * 0.5 + b * 0.32 + c * 0.18), lush = smoothstep(0.46, 0.72, gN(p * 0.16 + 51.0) * 0.6 + c * 0.4);',
  '  vec3 q = gD(p * 0.043 + vec2(71.0, 13.0)); float v = abs(q.x - 0.5) / (0.043 * max(length(q.yz), 0.02)) + 0.35 * (c - 0.5) + 0.2 * (b - 0.5), path = (1.0 - smoothstep(0.12, 0.46, v)) * smoothstep(0.44, 0.56, gN(p * 0.021 + 9.0));',   // 踩出来的小路：一条弯弯的等高线
  '  float bald = smoothstep(0.76, 0.88, gN(p * 0.62 + 90.0) * 0.72 + c * 0.28);',
  '  return vec4(dry, lush, max(path * 0.8, bald * 0.68), smoothstep(0.6, 0.72, gN(p * 0.31 + 140.0) * 0.7 + gN(p * 1.3 + 2.0) * 0.3)); }',
  'vec3 grTone(vec2 p, vec4 z, float L) {',
  '  vec3 c = mix(vec3(0.120, 0.180, 0.043), vec3(0.076, 0.138, 0.034), z.y);',
  '  c = mix(c, vec3(0.235, 0.215, 0.088), z.x * 0.5);',
  '  c = mix(c, vec3(0.090, 0.155, 0.052), z.w * 0.5);',
  '  return c * (0.82 + 0.5 * smoothstep(0.1, 0.36, L)) * (0.9 + 0.2 * gN(p * 0.021 + 31.0)); }',
].join(NL);

// ================= ① 地面 =================
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const rng = (s) => { let a = s >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
// 从正上方拍一块草皮：R＝亮暗（平均 0.5）、G B＝叶面朝哪边、A＝几成枯。四边接得起来
const TURF_SH = { side: THREE.DoubleSide, vertexShader: [
    'attribute vec4 a0, a1; varying vec4 v; varying vec2 vS; varying float vX;',   // a0＝x, z, 朝哪, 多长；a1＝多宽, 随机, 几成枯, 弯多少
    'void main() { float t = position.y, a = a0.z + a1.w * t, h = t * (1.35 - 0.75 * t); vec2 d = vec2(cos(a), sin(a)), s = vec2(-d.y, d.x);',
    '  vec2 q = a0.xy + d * a0.w * t * (0.55 + 0.45 * t) + s * position.x * a1.x * (1.0 - t * t * 0.96);',
    '  vX = position.x; vS = s; v = vec4(t, h, a1.y, a1.z); vec3 n = normalize(vec3(-d * mix(0.5, -0.35, t), 1.0)); vS = n.xy + s * position.x * 0.0; gl_Position = vec4(q * 2.0 - 1.0, 0.9 - h * (0.6 + 0.5 * a1.y) * 0.8, 1.0); }'].join(NL),
  fragmentShader: ['varying vec4 v; varying vec2 vS; varying float vX;',
    'void main() { float l = (0.3 + 0.62 * smoothstep(0.05, 0.85, v.y)) * (0.66 + 0.68 * v.z) * (1.0 - 0.16 * vX * vX) * (1.0 + 0.25 * v.w); l *= 1.0 + 0.16 * (1.0 - smoothstep(0.05, 0.2, abs(vX)));',
    '  gl_FragColor = vec4(l, clamp(vS + vec2(0.0), -1.0, 1.0) * 0.5 + 0.5, v.w); }'].join(NL) };
export const earlyTurf = () => [[TURF_SH.vertexShader, TURF_SH.fragmentShader, { side: THREE.DoubleSide, bare: true }]];   // 提早编译用
function bakeTurf(renderer, half) {
  if (!renderer || !renderer.isWebGLRenderer) return new THREE.Texture();
  const R = rng(6161), N = 13000, S = 4, V = S + 1, inst = [], put = (x, z, d) => { inst.push(x, z, ...d); };
  for (let i = 0; i < N; i++) {
    const x = R(), z = R(), a = R() * 6.2832, len = (0.032 + 0.05 * R() * R() + 0.012 * R()) / TILE, w = (0.0026 + 0.0021 * R()) / TILE, d = [a, len, w, R(), R() < 0.13 ? 0.55 + 0.45 * R() : 0.1 * R(), (R() - 0.5) * 1.5];
    const m = len * 1.15; for (const ox of [-1, 0, 1]) for (const oz of [-1, 0, 1]) { const X = x + ox, Z = z + oz; if (X > -m && X < 1 + m && Z > -m && Z < 1 + m) put(X, Z, d); }   // 靠边的多画一份，铺起来没有缝
  }
  const g = new THREE.InstancedBufferGeometry(), p = [], ix = []; for (let k = 0; k < V; k++) p.push(-1, k / S, 0, 1, k / S, 0); for (let k = 0; k < S; k++) ix.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 1, k * 2 + 3, k * 2 + 2);
  const ib = new THREE.InstancedInterleavedBuffer(new Float32Array(inst), 8); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.setAttribute('a0', new THREE.InterleavedBufferAttribute(ib, 4, 0)); g.setAttribute('a1', new THREE.InterleavedBufferAttribute(ib, 4, 4)); g.instanceCount = inst.length / 8;
  const mat = new THREE.ShaderMaterial(TURF_SH);
  const W = half ? 512 : 1024, rt = new THREE.WebGLRenderTarget(W, W, { samples: 4, depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8, colorSpace: THREE.NoColorSpace });
  const m = new THREE.Mesh(g, mat), sc = new THREE.Scene(), cam = new THREE.Camera(); m.frustumCulled = false; sc.add(m);
  const old = [renderer.getRenderTarget(), renderer.getClearColor(new THREE.Color()), renderer.getClearAlpha(), renderer.autoClear]; renderer.setRenderTarget(rt); renderer.setClearColor(new THREE.Color().setRGB(0.15, 0.5, 0.5, THREE.LinearSRGBColorSpace), 0.35); renderer.autoClear = true; renderer.clear(); renderer.render(sc, cam);
  renderer.setRenderTarget(old[0]); renderer.setClearColor(old[1], old[2]); renderer.autoClear = old[3]; g.dispose(); mat.dispose(); dropMSAA(renderer, rt); return rt.texture;
}
// 给 map.js 的地形材质用：U＝要加的数、DECL＝放在 common 后面、COLOR＝换掉原来画草地的那一段（那段前面已经有 vTW、tPk、vPave、vRock、pvTn、tNoise、pvSt）
export function grassGround({ renderer, half, parks = [], late = false }) {   // late＝草皮贴图先不拍（等 bake()）：只是要先拿着色器的文字去编
  const t0 = performance.now(), U = { ...NZ_U, ...HILL_N, uTurf: { value: late ? null : bakeTurf(renderer, half) }, uPark: { value: Array.from({ length: 5 }, (_, i) => (parks[i] ? new THREE.Vector3(parks[i].x, parks[i].z, parks[i].r) : new THREE.Vector3(1e6, 1e6, 1))) } };
  const DECL = '#define TURFK 2.55' + NL + '#undef NG_WET' + NL + '#define NG_WET (1.0 - grDry)' + NL + 'vec3 grDay = vec3(0.0); float grDry = 0.0;' + NL + 'uniform sampler2D uTurf; uniform vec3 uPark[5];' + NL + ZONE;
  const COLOR = [
    'float grK = (1.0 - tPk) * (1.0 - rkE) * step(0.35, vTW.y) * max(sndG, smoothstep(1.7, 5.0, vTW.y + 2.4 * (tNoise(vTW.xz * 0.16 + 33.0) - 0.5))) * step(vPave, 1.5);',
    'if (length(vTW.xz - vec2(-1700.0, -150.0)) < 246.5) grK = 0.0;',   // 沙滩岛不贴草皮：草是一丛丛真的（sand.js）
    'if (grK > 0.01) {',
    '  float pg = fwidth(vTW.x) + fwidth(vTW.z), n1 = 1.0 - smoothstep(0.3, 1.2, pg), n3 = 1.0 - smoothstep(0.012, 0.05, pg);',
    '  vec2 gq = vTW.xz; vec4 gz = grZone(gq); float gL = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)); vec3 gc = grTone(gq, gz, gL);',
    '  for (int i = 0; i < 5; i++) { vec2 pd = gq - uPark[i].xy; float pk = 1.0 - smoothstep(uPark[i].z * 0.7, uPark[i].z, length(pd)); if (pk > 0.0) { float s = dot(pd, vec2(0.86, 0.51)) / 1.15 + 0.12 * gN(gq * 0.5); gc *= 1.0 + 0.09 * pk * n1 * (smoothstep(0.42, 0.58, abs(fract(s * 0.5) * 2.0 - 1.0)) * 2.0 - 1.0); } }',   // 公园：割草机来回走的条纹
    // 同一块草皮转个角度、换个大小再铺一层，两层用噪声拼起来（看不出一块一块重复）
    '  vec2 u1 = gq / ' + TILE.toFixed(2) + ', u2 = mat2(0.788, -0.616, 0.616, 0.788) * gq / ' + (TILE * 1.31).toFixed(3) + ' + 0.37; float mx = smoothstep(0.42, 0.58, gN(gq * 0.83 + 20.0) + 0.3 * (gN(gq * 5.1) - 0.5));',
    '  vec4 t1 = textureGrad(uTurf, u1, sdx / ' + TILE.toFixed(2) + ', sdy / ' + TILE.toFixed(2) + '), t2 = textureGrad(uTurf, u2, mat2(0.788, -0.616, 0.616, 0.788) * sdx / ' + (TILE * 1.31).toFixed(3) + ', mat2(0.788, -0.616, 0.616, 0.788) * sdy / ' + (TILE * 1.31).toFixed(3) + ');',
    '  t2.yz = (t2.yz * 2.0 - 1.0) * mat2(0.788, -0.616, 0.616, 0.788) * 0.5 + 0.5; vec4 tf = mix(t1, t2, mx); vec3 gn3 = normalize(vTN); float stK = smoothstep(0.2, 0.36, 1.0 - gn3.y); vec2 sq3 = gq; { if (stK > 0.0) { bool gx3 = abs(gn3.x) > abs(gn3.z); vec2 q3 = gx3 ? vTW.zy : vTW.xy, d3 = gx3 ? gwX.zy : gwX.xy, e3 = gx3 ? gwY.zy : gwY.xy; sq3 = q3 + 37.0; tf = mix(tf, textureGrad(uTurf, q3 / ' + TILE.toFixed(2) + ', d3 / ' + TILE.toFixed(2) + ', e3 / ' + TILE.toFixed(2) + '), stK); } } float lm = tf.x * TURFK;',   // 陡坡：从侧面贴（从上往下贴会拉成一条条）
    '  float cl = gN(gq * 1.45 + 60.0) * 0.6 + gN(gq * 4.3 + 14.0) * 0.4; if (stK > 0.0) cl = mix(cl, gN(sq3 * 1.45 + 60.0) * 0.6 + gN(sq3 * 4.3 + 14.0) * 0.4, stK);',   // 一丛一丛的明暗（草长得高的地方影子深）；陡坡从侧面算
    '  gc *= mix(1.0, 0.72 + 0.56 * smoothstep(0.2, 0.8, cl), n1) * (0.18 + 0.82 * lm) * mix(1.22, 1.0, n3); gc = mix(gc, vec3(0.30, 0.255, 0.125) * lm, smoothstep(0.3, 0.8, tf.w) * (0.5 + 0.4 * gz.x));',
    // 三叶草：近看是一片片小圆叶，三瓣一组
    '  if (gz.w * n3 > 0.02) { for (int k = 0; k < 2; k++) { vec2 cq = gq / (0.034 + 0.011 * float(k)) + float(k) * 7.3, ci = floor(cq), cf = fract(cq) - 0.5; float h = gH(ci), h2 = gH(ci + 57.0); cf -= (vec2(h, h2) - 0.5) * 0.35; float r = length(cf), a = atan(cf.y, cf.x) + h * 6.283, e = 0.30 + 0.13 * cos(a * 3.0), m3 = (1.0 - smoothstep(e - 0.07, e, r)) * step(0.36, h2) * gz.w * n3; ',
    '    gc = mix(gc, vec3(0.095, 0.17, 0.05) * (0.7 + 0.7 * h) * (0.75 + 0.9 * smoothstep(0.0, 0.3, r) * (1.0 - 0.5 * smoothstep(0.12, 0.17, abs(r - 0.19)))), m3); tf.yz = mix(tf.yz, vec2(0.5) + cf * 0.5, m3); } }',
    // 露出来的土：草皮矮的地方先露（边上参差不齐），有小石子
    '  float so = mix(0.55, 1.0, n1) * smoothstep(0.34, 0.72, gz.z + (0.42 - tf.x) * 0.8 * n3 + (0.55 * (gN(gq * 2.6 + 31.0) - 0.5) + 0.45 * (gN(gq * 8.3) - 0.5)) * n1), pb = smoothstep(0.7, 0.82, gN(gq * 23.0)) * n3;',
    '  vec3 sc = vec3(0.185, 0.140, 0.088) * (0.72 + 0.4 * gN(gq * 3.1 + 5.0) + 0.3 * (gN(gq * 41.0) - 0.5) * n3); sc = mix(sc, vec3(0.27, 0.24, 0.2), pb * 0.6); gc = mix(gc, sc, so * 0.78);',
    '  grDay = gc; grDry = grK; diffuseColor.rgb = mix(diffuseColor.rgb, grNight(gc), grK);',
    '  vec2 e = vec2(0.09, 0.0); float b0 = gN(gq * 4.3 + 14.0), bx = gN((gq + e.xy) * 4.3 + 14.0), bz = gN((gq + e.yx) * 4.3 + 14.0);',
    '  pvTn.xy += ((tf.yz * 2.0 - 1.0) * 0.75 * (1.0 - so) + vec2(b0 - bx, b0 - bz) * 1.1 * n1) * grK;',
    '}',
    // 石板缝里的青苔：草地旁边、背阴返潮的地方多
    'if (tPk > 0.01) { float mo = (1.0 - pvSt) * tPk * (0.3 + 0.7 * smoothstep(0.98, 0.7, vPave)) * smoothstep(0.4, 0.66, gN(vTW.xz * 0.5 + 77.0) * 0.6 + gN(vTW.xz * 2.7 + 8.0) * 0.4 + 0.25 * smoothstep(0.95, 0.6, vPave)) * (1.0 - smoothstep(0.02, 0.09, fwidth(vTW.x) + fwidth(vTW.z)));',
    '  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.075, 0.105, 0.03) * (0.6 + 0.8 * gN(vTW.xz * 60.0)), 0.8 * mo); }',
  ];
  return { U, DECL, COLOR, ms: performance.now() - t0, bake(ps = parks) { if (!U.uTurf.value) U.uTurf.value = bakeTurf(renderer, half); ps.slice(0, 5).forEach((p, i) => U.uPark.value[i].set(p.x, p.z, p.r)); } };
}
// ② 一丛丛真的草在 hill.js（近、中、远三层）
