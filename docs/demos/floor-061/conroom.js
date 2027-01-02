// conroom.js — 第 61 层 針葉島大木屋的屋里（2026-12-29 层主：把大木屋做成能走进去）
//   · 屋里的座标跟 conlodge.js 的木屋一样：原点＝地板正中间，+x＝南（靠瀑布）、+z＝正面（朝湾、朝城）、y 从地板算
//   · 屋里的模型、光在 conhall.js；这里是会动的木门、炉火，加上挡人的家具方块、给远一点那份用的灯
//   · 会挡人的家具在 blocks()，跟这里摆的位置要一起改；木门 doorLeaf() 是另外一张网格，人走近自己开
//   🔴 改了形状要重烤明暗（isle_src/bake/cl_ao.mjs）。这里只能引用 three、props.js：另外一条线（geow.js）也要能先算
import * as THREE from 'three';
import { MC, catenary, tint } from './props.js';

const { abs, max, min, hypot, floor, round, sin, cos, exp } = Math, PI = Math.PI, TAU = PI * 2, mix = (a, b, t) => a + (b - a) * t;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const Z0 = -2.9;   // 后墙在哪（壁炉那面；再后面是关着的小房间）

// ───────── 灯：火炉、大吊灯、餐柜上的灯、书桌上的灯、阁楼 [x, y, z, 多亮] ─────────
export const lightsOf = (cx) => [[cx, 0.8, -1.9, 1.1], [cx, 3.5, 2.95, 1.6], [cx - 6.05, 1.5, 4.18, 0.7], [cx + 6.0, 1.4, -0.57, 0.6], [cx - 3.55, 2.7, -0.9, 0.5], [cx + 3.45, 2.7, -0.9, 0.5]];
export const litAt = (L, p, n) => { let g = 0.035; for (const [x, y, z, I] of L) { const d = [x - p[0], y - p[1], z - p[2]], l = hypot(...d) || 1; g += I * (0.22 + 0.78 * max(0, dot(d, n) / l)) / (1 + 0.42 * l * l); } return 0.36 * (1 - exp(-g / 0.36)); };   // 再亮也只到 0.36：靠近灯的木头才不会白成一片
// ───────── 挡人的家具：[x0, x1, z0, z1, 顶多高, 矮的（镜头不管它）] ─────────
export const blocks = (cx) => [
  [cx - 1.75, cx + 1.75, Z0, Z0 + 0.95, 9, 0],                                          // 壁炉
  [cx - 3.25, cx - 2.3, -0.8, 1.4, 1.0, 1], [cx + 2.3, cx + 3.25, -0.8, 1.4, 1.0, 1],   // 两张沙发
  [cx - 0.42, cx + 0.42, -0.02, 0.82, 0.45, 1],                                         // 树墩茶几
  [cx - 1.5, cx + 1.8, 2.25, 4.45, 0.95, 1],                                            // 餐桌和椅子
  [cx - 6.55, cx - 6.05, -2.8, 1.2, 2.7, 0], [cx - 6.55, cx - 5.85, 2.4, 4.45, 1.0, 1], // 书架、餐柜
  [cx + 5.68, cx + 6.5, -0.8, 1.1, 0.9, 1], [cx + 5.1, cx + 5.5, -0.05, 0.35, 0.5, 1],// 书桌、凳子
  [cx + 5.78, cx + 6.5, 2.8, 5.1, 0.7, 1],                                            // 窗边长椅
  [cx - 3.1, cx - 2.2, Z0, -2.0, 0.7, 1], [cx + 2.0, cx + 2.5, Z0, -2.1, 0.8, 1],       // 柴架、火钳
  [cx + 4.2, cx + 5.0, -0.95, 0.15, 5, 1], [cx - 6.4, cx - 5.4, 4.85, 5.9, 0.9, 1], [cx + 0.88, cx + 1.2, -2.0, -1.55, 0.4, 1],     // 去阁楼的梯子、盆栽、铜壶
  [cx - 3.7, cx - 3.1, 5.0, 5.6, 1.4, 1], [cx + 3.55, cx + 3.9, 5.55, 5.9, 0.6, 1],   // 望远镜、手杖筒
];

// ───────── 后面那间房（2026-12-29）：中间的门在哪、挡人的家具（跟 isle_src/lodge/room_c.mjs 摆的位置一起改） ─────────
export const BACK = { x: 5.35, w: 0.96, z: -3.2, h: 3.15 };
export const backBlocks = (cx) => [
  [cx - 1.7, cx + 1.7, -3.3, -2.9, 9, 0], [cx - 4.2, cx - 2.9, -3.75, -3.1, 2.2, 0],                                                 // 烟囱背面、衣柜
  [cx - 6.45, cx - 4.15, -5.9, -4.15, 0.8, 1], [cx - 6.4, cx - 5.85, -4.05, -3.5, 0.65, 1], [cx - 3.5, cx - 2.1, -5.95, -5.45, 0.6, 1],  // 床、床头柜、矮箱
  [cx - 0.7, cx + 0.7, -5.95, -5.4, 0.95, 1], [cx - 0.95, cx + 0.95, -3.7, -3.3, 0.55, 1],                                            // 斗柜、长凳
  [cx + 1.85, cx + 3.75, -5.95, -4.95, 0.7, 1], [cx + 1.45, cx + 1.8, -5.55, -5.15, 0.35, 1], [cx + 3.9, cx + 4.35, -5.7, -5.2, 0.5, 1], // 浴桶、水桶、小凳
  [cx + 5.2, cx + 6.3, -5.9, -4.85, 0.8, 1],                                                                                         // 单人椅
];

// ───────── 木门：自己的座标，原点＝合页那条边的脚下、门板往 -x 伸、z＝0 是门板中间（+z 朝外）─────────
export const LEAF = { w: 1.24, h: 2.42 };
export function doorLeaf(k, { C, mul, pick, rnd, one = false }) {   // one＝只画外面那面（屋里那面在 conhall.js 的精细模型里）
  const w = LEAF.w, h = LEAF.h, xm = -w / 2; k.rbox(C.dark, xm, h / 2 + 0.03, 0, w - 0.02, h - 0.02, 0.05, { b: 0.004 });
  for (const s of one ? [1] : [-1, 1]) {   // 两面都是一条条直的木板、铁条、门把
    for (let i = 0; i < 6; i++) k.rbox(mul(pick(C.log, i + 40 + s), 0.86 + 0.2 * rnd(i + s * 9 + 30)), xm - 0.5 + i * 0.2, h / 2 + 0.03, s * 0.04, 0.194, h - 0.03, 0.036, { b: 0.008 }); for (const y of [0.5, 1.55, 2.2]) { k.rbox(C.iron, -0.44, y, s * 0.064, 0.86, 0.065, 0.014, { b: 0.004 }); for (let i = 0; i < 4; i++) k.ball(C.iron, -0.12 - i * 0.22, y, s * 0.074, 0.016, 0.016, 0.01, 6); }
    k.ring(C.iron, [-w + 0.13, 1.08, s * 0.1], 0.07, 0.012, [0, 0, 1], 14, 6); k.turn(C.iron, [[0.03, 0], [0.026, 0.02]], 8, -w + 0.13, 1.14, s * 0.075); k.rbox(C.iron, -w + 0.13, 1.1, s * 0.064, 0.08, 0.2, 0.012, { b: 0.004 });
    k.lit(1.45, () => k.rbox(C.glow, xm, 1.88, s * 0.058, 0.4, 0.34, 0.012, { b: 0 })); k.rbox(C.trim, xm, 1.88, s * 0.068, 0.026, 0.36, 0.018, { b: 0 }); k.rbox(C.trim, xm, 1.88, s * 0.068, 0.42, 0.026, 0.018, { b: 0 }); for (const e of [-1, 1]) { k.rbox(C.trim, xm, 1.88 + e * 0.185, s * 0.066, 0.5, 0.05, 0.03, { b: 0.006 }); k.rbox(C.trim, xm + e * 0.225, 1.88, s * 0.066, 0.05, 0.33, 0.03, { b: 0.006 }); }
  }
}

// ───────── 炉火：几条面朝镜头的火舌（着色器里自己跳）＋往上飘的火星 ─────────
export function makeFire(scale = 1) {
  const n = 7, m = 14, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const A = new Float32Array((n + m) * 4), R = (i) => { const v = sin(i * 12.9898 + 4.1) * 43758.5453; return v - floor(v); };
  for (let i = 0; i < n; i++) A.set([(i / (n - 1) - 0.5) * 0.82, 0.09 * (R(i) - 0.5), 0.62 + 0.38 * (1 - abs(i / (n - 1) - 0.5) * 2) + 0.12 * R(i + 9), R(i + 20)], i * 4); for (let i = n; i < n + m; i++) A.set([0.7 * (R(i) - 0.5), 0.2 * (R(i + 50) - 0.5), -1, R(i + 90)], i * 4);
  g.setAttribute('aF', new THREE.InstancedBufferAttribute(A, 4)); g.instanceCount = n + m; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.6, 0), 1.6);
  const U = { uT: { value: 0 }, uK: { value: 1 }, uS: { value: scale } }, mat = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `attribute vec4 aF; uniform float uT, uS; varying vec2 vQ; varying float vS, vL;
void main() { vec4 c = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0); vec3 X = normalize(modelMatrix[0].xyz), Z = normalize(modelMatrix[2].xyz), V = cameraPosition - c.xyz; vec2 v = normalize(V.xz + 1e-4); vec3 side = vec3(v.y, 0.0, -v.x);
  vS = aF.w; if (aF.z < 0.0) { float l = fract(uT * (0.35 + 0.4 * aF.w) + aF.w * 7.0); vL = l; vQ = position.xy * vec2(1.0, 2.0) - vec2(0.0, 1.0); vec3 p = c.xyz + X * (aF.x * (1.0 - 0.5 * l) + 0.05 * sin(uT * 5.0 + aF.w * 40.0)) * uS + Z * aF.y * uS + vec3(0.0, (0.15 + 1.25 * l) * uS, 0.0) + (side * position.x + vec3(0.0, position.y * 2.0 - 1.0, 0.0)) * 0.008 * uS; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); return; }
  vL = -1.0; vQ = vec2(position.x, position.y); float h = aF.z * (0.86 + 0.14 * sin(uT * 7.3 + aF.w * 50.0)) * 0.92; vec3 p = c.xyz + (X * aF.x + Z * aF.y) * uS + (side * position.x * 0.27 + vec3(0.0, position.y * h, 0.0)) * uS; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `uniform float uT, uK; varying vec2 vQ; varying float vS, vL;
float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); } float nz(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + 1.0), f.x), f.y); }
void main() { if (vL >= 0.0) { float r = dot(vQ, vQ); if (r > 1.0) discard; float a = (1.0 - r) * (1.0 - smoothstep(0.5, 1.0, vL)); gl_FragColor = vec4(vec3(2.6, 1.0, 0.25) * a * uK, 0.0); } else {
  float y = vQ.y, t = uT * 1.55 + vS * 31.0, a1 = nz(vec2(vQ.x * 1.7 + vS * 17.0, y * 2.1 - t * 1.25)), a2 = nz(vec2(vQ.x * 3.9 - vS * 9.0, y * 4.6 - t * 2.3)), w = (a1 * 0.66 + a2 * 0.34) - 0.5, x = vQ.x + w * 1.25 * y, e = mix(0.66, 0.02, pow(y, 0.85)) * (0.8 + 0.5 * a2), d = 1.0 - smoothstep(e * 0.25, e + 0.05, abs(x)), a = d * (1.0 - smoothstep(0.5, 0.98, y + w * 0.75)) * smoothstep(0.0, 0.1, y); if (a < 0.01) discard;
  float core = a * a * (1.0 - 0.6 * y); vec3 c = mix(vec3(1.0, 0.17, 0.02), vec3(1.0, 0.58, 0.16), smoothstep(0.1, 0.75, core)); c = mix(c, vec3(1.0, 0.86, 0.5), smoothstep(0.55, 1.0, core)); gl_FragColor = vec4(c * a * (1.5 + 1.9 * core) * uK, a * 0.35); }
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
  mat.name = '木屋的炉火'; const o = new THREE.Mesh(g, mat); o.name = 'conlodge-fire'; o.renderOrder = 6; o.userData.noMirror = true; return { o, U };
}
