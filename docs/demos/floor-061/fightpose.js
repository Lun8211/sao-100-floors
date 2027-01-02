// fightpose.js — 打王时人物的动作：拿剑站着、跑、出剑、闪开、被打到、用剑撑着跪下（2026-12-26）
//   人物模型没有动作档，跟走路、拍照一样用程式摆。每一招＝几个关键姿势（KEY），中间照弧线走；快慢另外写（TIME）：慢慢收 → 停一下 → 很快挥过去 → 慢慢停住
//   座标是角色自己的：脚底正中间＝(0, 0, 0)、+Z＝正面、+X＝他的左手边、单位米（身高 1.72 米写的，每个人照身高缩放）；手的位置从两肩正中间算起
//   剑挂在人身上（不是挂在手的骨头上）：剑往哪里指先决定，手再去握它，剑才走得出漂亮的弧线
import * as THREE from 'three';
import { buildRig } from './heropose.js'; import { SPATS } from './fightspats.js';

const { PI, sin, cos, abs, min, max, hypot, atan2, exp } = Math, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (v, a = 0, b = 1) => min(b, max(a, v)), mix = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const N = 38;   // 一个姿势＝38 个数字，顺序见 pack()
// off 骨盆挪多少、pel／spine／chest／neck 各转多少 [低头, 往左转, 歪]、lf／rf 脚 [x, y, z（从站直的位置算）, 脚尖往外, 脚跟抬]、w 右手腕、u 剑往哪里指、l 左手腕、spin 整个人转几圈
export const pack = (o) => { const a = new Float32Array(N), put = (i, v, n) => { for (let k = 0; k < n; k++) a[i + k] = v[k] || 0; }; put(0, o.off, 3); put(3, o.pel, 3); put(6, o.spine, 3); put(9, o.chest, 3); put(12, o.neck, 3); put(15, o.lf, 5); put(20, o.rf, 5); put(25, o.w, 3); const L = hypot(...o.u); put(28, o.u.map((v) => v / L), 3); put(31, o.l, 3); a[34] = o.spin || 0; a[35] = o.grip ?? 0.25; a[36] = o.two || 0; return a; };
// 只写跟前一个不一样的地方
export const chain = (base, L) => { let c = base; return L.map((o) => pack((c = { ...c, ...o }))); };

// 拿剑站着：左脚在前、身体往右侧、剑尖对着敌人
export const READY = { off: [0.01, -0.075, 0.01], pel: [0.05, -0.40, 0], spine: [0.08, -0.08, 0], chest: [0.03, -0.05, 0], neck: [-0.06, 0.50, 0], lf: [0.03, 0, 0.23, 0.06, 0], rf: [-0.07, 0, -0.22, -0.80, 0], w: [-0.26, -0.37, 0.20], u: [0.24, 0.42, 0.87], l: [0.25, -0.40, 0.14] };
// 細劍：右脚在前（击剑的站法）、剑平平地指着敌人、左手放后面
export const FENCE = { off: [0.0, -0.085, 0.0], pel: [0.03, 0.42, 0], spine: [0.05, 0.06, 0], chest: [0.02, 0.04, 0], neck: [-0.05, -0.50, 0], lf: [0.05, 0, -0.24, 0.95, 0], rf: [-0.02, 0, 0.24, -0.04, 0], w: [-0.14, -0.27, 0.36], u: [0.10, 0.24, 0.96], l: [0.27, -0.34, -0.10] };

// 每一招五个关键姿势：0 收、1 起手、2 打中那一刻、3 挥过去、4 停住
const KEY = {
  // 右上往左下斜劈
  dn: chain(READY, [
    { off: [-0.03, -0.09, -0.07], pel: [0, -0.55, 0], spine: [-0.06, -0.30, 0.04], chest: [-0.06, -0.25, 0.04], neck: [0.02, 0.85, 0], lf: [0.03, 0, 0.18, 0.06, 0], w: [-0.25, 0.15, -0.08], u: [-0.30, 0.78, -0.55], l: [0.20, -0.14, 0.34] },
    { off: [0, -0.11, 0.08], pel: [0.05, -0.20, 0], spine: [0.06, -0.06, 0], chest: [0.05, -0.05, 0], neck: [-0.05, 0.28, 0], lf: [0.03, 0.04, 0.36, 0.05, -0.2], rf: [-0.07, 0, -0.24, -0.85, 0.25], w: [-0.18, 0.13, 0.33], u: [-0.34, 0.74, 0.58], l: [0.29, -0.24, 0.14] },
    { off: [0.02, -0.17, 0.20], pel: [0.08, 0.15, 0], spine: [0.17, 0.15, -0.03], chest: [0.11, 0.15, 0], neck: [-0.15, -0.40, 0], lf: [0.03, 0, 0.46, 0.05, 0], rf: [-0.07, 0, -0.24, -0.75, 0.55], w: [0.02, -0.18, 0.47], u: [0.10, 0.02, 0.99], l: [0.32, -0.30, -0.06] },
    { off: [0.03, -0.20, 0.23], pel: [0.08, 0.35, 0], spine: [0.20, 0.25, -0.05], chest: [0.12, 0.25, 0], neck: [-0.18, -0.72, 0], w: [0.23, -0.35, 0.28], u: [0.74, -0.50, 0.45], l: [0.28, -0.33, -0.18] },
    { off: [0.03, -0.20, 0.23], pel: [0.08, 0.42, 0], spine: [0.20, 0.28, -0.05], chest: [0.12, 0.26, 0], neck: [-0.18, -0.78, 0], w: [0.21, -0.36, 0.15], u: [0.82, -0.44, -0.36], l: [0.26, -0.34, -0.20] }]),
  // 左下往右上反手撩（右脚往前踏）
  up: chain(READY, [
    { off: [0.03, -0.19, 0.06], pel: [0.08, 0.40, 0], spine: [0.18, 0.28, -0.04], chest: [0.10, 0.25, 0], neck: [-0.16, -0.75, 0], lf: [0.03, 0, 0.22, 0.10, 0], rf: [-0.05, 0, -0.16, -0.70, 0.40], w: [0.22, -0.36, 0.12], u: [0.74, -0.46, -0.49], l: [0.24, -0.30, -0.10] },
    { off: [0.02, -0.18, 0.12], pel: [0.07, 0.25, 0], spine: [0.14, 0.20, 0], chest: [0.08, 0.15, 0], neck: [-0.14, -0.50, 0], rf: [-0.05, 0.05, 0.12, -0.35, 0.2], w: [0.22, -0.32, 0.28], u: [0.62, -0.36, 0.70], l: [0.28, -0.28, -0.06] },
    { off: [-0.01, -0.12, 0.20], pel: [0.03, -0.02, 0], spine: [0.02, 0, 0], chest: [0, 0, 0], neck: [-0.05, 0.02, 0], lf: [0.05, 0, -0.10, 0.45, 0.40], rf: [-0.03, 0, 0.34, -0.12, 0], w: [-0.04, -0.04, 0.46], u: [-0.04, 0.22, 0.97], l: [0.30, -0.24, 0.02] },
    { off: [-0.03, -0.08, 0.20], pel: [0, -0.25, 0], spine: [-0.08, -0.18, 0.05], chest: [-0.08, -0.15, 0.04], neck: [0.04, 0.50, 0], w: [-0.33, 0.20, 0.25], u: [-0.70, 0.62, 0.36], l: [0.24, -0.26, 0.20] },
    { off: [-0.03, -0.08, 0.19], pel: [0, -0.34, 0], spine: [-0.09, -0.24, 0.05], chest: [-0.08, -0.22, 0.04], neck: [0.04, 0.68, 0], w: [-0.37, 0.24, 0.04], u: [-0.72, 0.52, -0.46], l: [0.20, -0.26, 0.26] }]),
  // 右往左平斩
  hz: chain(READY, [
    { off: [-0.03, -0.11, -0.05], pel: [0.02, -0.50, 0], spine: [0.02, -0.25, 0], chest: [0, -0.20, 0], neck: [-0.02, 0.80, 0], lf: [0.04, 0, 0.20, 0.06, 0], rf: [-0.08, 0, -0.24, -0.95, 0], w: [-0.40, -0.10, -0.06], u: [-0.74, 0.14, -0.66], l: [0.10, -0.16, 0.38] },
    { off: [-0.01, -0.14, 0.08], pel: [0.05, -0.22, 0], spine: [0.06, -0.13, 0], chest: [0.03, -0.10, 0], neck: [-0.06, 0.40, 0], lf: [0.04, 0.03, 0.34, 0.05, -0.1], w: [-0.38, -0.10, 0.24], u: [-0.80, 0.04, 0.60], l: [0.24, -0.22, 0.22] },
    { off: [0.02, -0.17, 0.18], pel: [0.06, 0.08, 0], spine: [0.10, 0.06, 0], chest: [0.05, 0.06, 0], neck: [-0.10, -0.18, 0], lf: [0.04, 0, 0.44, 0.05, 0], rf: [-0.08, 0, -0.24, -0.75, 0.5], w: [-0.04, -0.12, 0.47], u: [0, 0, 1], l: [0.36, -0.24, 0.0] },
    { off: [0.03, -0.17, 0.20], pel: [0.06, 0.30, 0], spine: [0.10, 0.24, 0], chest: [0.05, 0.20, 0], neck: [-0.10, -0.66, 0], w: [0.25, -0.14, 0.33], u: [0.86, -0.04, 0.50], l: [0.34, -0.26, -0.14] },
    { off: [0.03, -0.16, 0.20], pel: [0.06, 0.40, 0], spine: [0.10, 0.30, 0], chest: [0.05, 0.25, 0], neck: [-0.10, -0.84, 0], w: [0.25, -0.13, 0.17], u: [0.90, 0.04, -0.42], l: [0.30, -0.28, -0.20] }]),
  // 左往右反手平斩
  bk: chain(READY, [
    { off: [0.03, -0.15, 0.04], pel: [0.05, 0.42, 0], spine: [0.10, 0.30, 0], chest: [0.05, 0.25, 0], neck: [-0.10, -0.85, 0], lf: [0.04, 0, 0.26, 0.10, 0], rf: [-0.06, 0, -0.18, -0.70, 0.3], w: [0.25, -0.12, 0.16], u: [0.88, 0.10, -0.46], l: [0.22, -0.32, -0.08] },
    { off: [0.02, -0.16, 0.10], pel: [0.05, 0.22, 0], spine: [0.10, 0.18, 0], chest: [0.05, 0.15, 0], neck: [-0.10, -0.48, 0], w: [0.24, -0.12, 0.33], u: [0.80, 0.04, 0.60], l: [0.28, -0.28, -0.08] },
    { off: [0, -0.16, 0.17], pel: [0.04, 0, 0], spine: [0.08, 0, 0], chest: [0.03, 0, 0], neck: [-0.08, 0, 0], w: [-0.05, -0.11, 0.46], u: [-0.03, 0.02, 1], l: [0.32, -0.24, 0.02] },
    { off: [-0.02, -0.15, 0.18], pel: [0.03, -0.24, 0], spine: [0.04, -0.20, 0], chest: [0.02, -0.16, 0], neck: [-0.05, 0.55, 0], w: [-0.38, -0.08, 0.24], u: [-0.86, 0.06, 0.50], l: [0.26, -0.20, 0.24] },
    { off: [-0.02, -0.14, 0.17], pel: [0.02, -0.36, 0], spine: [0.03, -0.28, 0], chest: [0, -0.22, 0], neck: [-0.02, 0.78, 0], w: [-0.42, -0.06, 0.02], u: [-0.88, 0.14, -0.45], l: [0.18, -0.18, 0.34] }]),
  // 从头顶直直劈下来
  ch: chain(READY, [
    { off: [0, -0.05, -0.05], pel: [-0.06, -0.12, 0], spine: [-0.16, -0.05, 0], chest: [-0.14, -0.03, 0], neck: [0.12, 0.20, 0], lf: [0.02, 0, 0.20, 0.06, 0], rf: [-0.05, 0, -0.22, -0.60, 0], w: [-0.08, 0.35, 0.02], u: [-0.06, 0.50, -0.86], l: [0.06, 0.28, 0.06], two: 1 },
    { off: [0, -0.06, 0.08], pel: [0.02, -0.05, 0], spine: [-0.02, 0, 0], chest: [-0.02, 0, 0], neck: [0.0, 0.05, 0], lf: [0.02, 0.06, 0.38, 0.05, -0.2], rf: [-0.05, 0, -0.24, -0.55, 0.3], w: [-0.07, 0.37, 0.24], u: [0, 0.94, 0.34], l: [0.06, 0.30, 0.22], two: 1 },
    { off: [0, -0.18, 0.24], pel: [0.10, 0, 0], spine: [0.22, 0.02, 0], chest: [0.12, 0.02, 0], neck: [-0.20, -0.03, 0], lf: [0.02, 0, 0.50, 0.05, 0], rf: [-0.05, 0, -0.24, -0.55, 0.6], w: [-0.05, 0.02, 0.46], u: [0, 0.30, 0.95], l: [0.05, -0.04, 0.44], two: 1 },
    { off: [0, -0.28, 0.30], pel: [0.14, 0.02, 0], spine: [0.34, 0.04, 0], chest: [0.16, 0.04, 0], neck: [-0.34, -0.06, 0], w: [-0.05, -0.30, 0.36], u: [0.02, -0.40, 0.92], l: [0.05, -0.33, 0.32], two: 1 },
    { off: [0, -0.30, 0.30], pel: [0.14, 0.02, 0], spine: [0.36, 0.04, 0], chest: [0.16, 0.04, 0], neck: [-0.36, -0.06, 0], w: [-0.05, -0.36, 0.30], u: [0.03, -0.58, 0.81], l: [0.06, -0.38, 0.26], two: 1 }]),
  // 刺（击剑的弓步：右脚往前踏、左手往后甩开）
  th: chain(FENCE, [
    { off: [0, -0.10, -0.12], pel: [0.02, -0.20, 0], spine: [0, -0.20, 0], chest: [0, -0.18, 0], neck: [-0.02, 0.52, 0], rf: [-0.02, 0, 0.16, -0.04, 0], w: [-0.26, -0.13, -0.10], u: [0.10, 0.06, 0.99], l: [0.14, -0.10, 0.42] },
    { off: [0, -0.13, 0.08], pel: [0.04, 0.05, 0], spine: [0.04, 0.02, 0], chest: [0.02, 0, 0], neck: [-0.06, -0.06, 0], rf: [-0.02, 0.05, 0.40, -0.04, -0.25], w: [-0.20, -0.10, 0.20], u: [0.05, 0.03, 1], l: [0.30, -0.18, 0.10] },
    { off: [0, -0.24, 0.32], pel: [0.08, 0.30, 0], spine: [0.10, 0.16, 0], chest: [0.05, 0.14, 0], neck: [-0.14, -0.56, 0], lf: [0.05, 0, -0.34, 0.90, 0.35], rf: [-0.02, 0, 0.64, -0.04, 0], w: [-0.05, -0.04, 0.55], u: [0, 0.01, 1], l: [0.40, -0.20, -0.24] },
    { off: [0, -0.25, 0.34], pel: [0.08, 0.32, 0], spine: [0.11, 0.17, 0], chest: [0.05, 0.15, 0], neck: [-0.14, -0.60, 0], w: [-0.05, -0.03, 0.57], u: [0, 0.02, 1], l: [0.41, -0.18, -0.26] },
    { off: [0, -0.21, 0.24], pel: [0.06, 0.30, 0], spine: [0.08, 0.10, 0], chest: [0.04, 0.10, 0], neck: [-0.10, -0.48, 0], w: [-0.12, -0.12, 0.40], u: [0.04, 0.10, 0.99], l: [0.34, -0.26, -0.18] }]),
  // 往上刺
  tu: chain(FENCE, [
    { off: [0, -0.18, -0.08], pel: [0.04, -0.16, 0], spine: [0.10, -0.18, 0], chest: [0.05, -0.16, 0], neck: [-0.18, 0.46, 0], rf: [-0.02, 0, 0.20, -0.04, 0], w: [-0.24, -0.30, -0.02], u: [0.10, 0.30, 0.95], l: [0.16, -0.16, 0.38] },
    { off: [0, -0.16, 0.08], pel: [0.02, 0.06, 0], spine: [0.02, 0.02, 0], chest: [0, 0, 0], neck: [-0.12, -0.08, 0], rf: [-0.02, 0.05, 0.38, -0.04, -0.2], w: [-0.20, -0.14, 0.22], u: [0.05, 0.42, 0.90], l: [0.30, -0.20, 0.08] },
    { off: [0, -0.14, 0.26], pel: [0, 0.32, 0], spine: [-0.06, 0.16, 0], chest: [-0.06, 0.14, 0], neck: [-0.10, -0.58, 0], lf: [0.05, 0, -0.30, 0.90, 0.5], rf: [-0.02, 0, 0.54, -0.04, 0], w: [-0.06, 0.18, 0.49], u: [0, 0.50, 0.87], l: [0.40, -0.22, -0.20] },
    { off: [0, -0.13, 0.28], pel: [0, 0.34, 0], spine: [-0.07, 0.17, 0], chest: [-0.06, 0.15, 0], neck: [-0.10, -0.62, 0], w: [-0.06, 0.20, 0.50], u: [0, 0.52, 0.85], l: [0.40, -0.20, -0.22] },
    { off: [0, -0.16, 0.22], pel: [0.02, 0.30, 0], spine: [0, 0.12, 0], chest: [0, 0.10, 0], neck: [-0.10, -0.50, 0], w: [-0.12, 0.02, 0.38], u: [0.04, 0.38, 0.92], l: [0.34, -0.26, -0.16] }]),
};
// 转一圈平斩：脚跟着整个人转
KEY.sp = chain(READY, [
  { off: [0.02, -0.17, 0.0], pel: [0.05, 0.40, 0], spine: [0.10, 0.28, 0], chest: [0.05, 0.24, 0], neck: [-0.10, -0.80, 0], lf: [0.05, 0, 0.20, 0.15, 0], rf: [-0.07, 0, -0.16, -0.7, 0.35], w: [0.24, -0.16, 0.18], u: [0.86, 0.02, -0.50], l: [0.22, -0.32, -0.08], spin: 0 },
  { off: [0, -0.18, 0.05], pel: [0.06, 0.10, 0], spine: [0.10, 0.05, 0], chest: [0.05, 0.05, 0], neck: [-0.10, -0.10, 0], rf: [-0.07, 0.03, -0.10, -0.5, 0.3], w: [0.10, -0.14, 0.42], u: [0.45, 0.0, 0.89], l: [0.32, -0.22, 0.02], spin: -0.10 },
  { off: [0, -0.18, 0.08], pel: [0.06, -0.10, 0], spine: [0.08, -0.08, 0], chest: [0.04, -0.06, 0], neck: [-0.10, 0.20, 0], w: [-0.30, -0.12, 0.34], u: [-0.70, 0.02, 0.71], l: [0.36, -0.18, 0.06], spin: -0.55 },
  { off: [0, -0.17, 0.10], pel: [0.06, -0.20, 0], spine: [0.08, -0.16, 0], chest: [0.04, -0.12, 0], neck: [-0.10, 0.44, 0], w: [-0.42, -0.10, 0.16], u: [-0.93, 0.05, 0.36], l: [0.32, -0.18, 0.18], spin: -0.94 },
  { off: [0, -0.15, 0.10], pel: [0.05, -0.30, 0], spine: [0.06, -0.24, 0], chest: [0.02, -0.18, 0], neck: [-0.06, 0.66, 0], w: [-0.43, -0.08, 0.02], u: [-0.90, 0.10, -0.42], l: [0.24, -0.20, 0.28], spin: -1.0 }]);

// 快慢：a 收好、b 挥完、c 停住、e 全部做完（秒）；can＝几秒以后可以接下一招；hit＝几秒到几秒打得到；adv＝往前踏几米；k＝打多痛（几倍）
const TIME = {
  dn: { a: 0.13, b: 0.25, c: 0.42, e: 0.66, can: 0.31, hit: [0.15, 0.26], adv: 1.1, k: 1.0 }, up: { a: 0.11, b: 0.23, c: 0.40, e: 0.64, can: 0.29, hit: [0.13, 0.24], adv: 1.0, k: 1.05 },
  hz: { a: 0.13, b: 0.25, c: 0.42, e: 0.66, can: 0.31, hit: [0.15, 0.26], adv: 1.0, k: 1.1 }, bk: { a: 0.10, b: 0.21, c: 0.38, e: 0.62, can: 0.28, hit: [0.12, 0.22], adv: 0.8, k: 1.0 },
  ch: { a: 0.19, b: 0.31, c: 0.52, e: 0.84, can: 0.48, hit: [0.22, 0.33], adv: 1.5, k: 1.9 }, sp: { a: 0.10, b: 0.34, c: 0.52, e: 0.78, can: 0.42, hit: [0.13, 0.33], adv: 1.2, k: 1.5 },
  th: { a: 0.11, b: 0.20, c: 0.36, e: 0.58, can: 0.27, hit: [0.14, 0.24], adv: 1.5, k: 1.0 }, tu: { a: 0.10, b: 0.19, c: 0.34, e: 0.56, can: 0.25, hit: [0.13, 0.23], adv: 0.9, k: 0.95 },
};
// 三个人的连击（按住或连按左键照这个顺序）；fast＝比上面快几倍
export const COMBO = { kirito: { seq: ['dn', 'up', 'sp', 'ch'], fast: 1.0 }, asuna: { seq: ['th', 'tu', 'bk', 'th'], fast: 1.12, thin: 1 }, yuuki: { seq: ['dn', 'up', 'hz', 'bk', 'th'], fast: 1.10 } };
export const moveTime = (id, n) => { const C = COMBO[id], m = C.seq[n % C.seq.length], T = TIME[m], f = 1 / C.fast, last = n % C.seq.length === C.seq.length - 1; return { m, a: T.a * f, b: T.b * f, c: T.c * f, e: T.e * f, can: T.can * f * (last ? 1.35 : 1), hit: [T.hit[0] * f, T.hit[1] * f], adv: T.adv, k: T.k * (last ? 1.15 : 1), last }; };

const tmp = new Float32Array(N);
// 五个关键姿势中间第 p 个位置（0～4）：Catmull-Rom，转弯的地方不会有棱角
function between(K, p, out) { const n = K.length - 1; p = clamp(p, 0, n); const i = min(n - 1, p | 0), t = p - i, a = K[max(0, i - 1)], b = K[i], c = K[i + 1], d = K[min(n, i + 2)], t2 = t * t, t3 = t2 * t; for (let j = 0; j < N; j++) out[j] = 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3); const L = hypot(out[28], out[29], out[30]) || 1; out[28] /= L; out[29] /= L; out[30] /= L; return out; }
// 现在是第几个位置：收（几乎不动）→ 一下子挥过去 → 慢慢停住
const place = (T, t) => (t < T.a ? 0.14 * ss(0, T.a, t) : t < T.b ? 0.14 + 3.0 * (() => { const s = (t - T.a) / (T.b - T.a); return s * s * (1 - s) * 0.6 + 1 - (1 - s) ** 1.55; })() : 3.14 + 0.86 * (1 - (1 - clamp((t - T.b) / (T.c - T.b))) ** 3));

const AY = V(0, 1, 0), DOWN = V(0, -1, 0);
export function buildFighter(H, animate) {
  const r = buildRig(H), k = H.who.h / 1.72, id = H.who.id, thin = !!COMBO[id].thin, base = pack(thin ? FENCE : READY), names = r.names, B = H.B;
  // 手上的剑：鞘里那把的分身；TIP＝剑尖离握把多远、GUARD＝剑刃从哪里开始
  const TIP = { kirito: 1.022, asuna: 1.122, yuuki: 1.035 }[id], GUARD = 0.13, sword = H.back.clone(true); sword.rotation.set(0, 0, 0); sword.position.set(0, 0, 0); sword.scale.setScalar(1); sword.visible = false; sword.name = 'fight-sword'; sword.traverse((n) => { if (n.isMesh) { n.layers.set(1); n.frustumCulled = false; n.visible = true; } }); H.holder.add(sword);
  // 安全裤：动作大，裙子底下多穿一件深色短裤（同一副骨架、同一批顶点，只多画那几面）。平常走路、拍照不穿，看不出来
  const wear = []; { const L = []; H.holder.traverse((n) => { if (n.isSkinnedMesh) L.push(n); }); (SPATS[H.fine ? id + '_fine' : id] || []).forEach((q, i) => { if (!q.r.length) return; const n = L[i], g = n && n.geometry; if (!g || (g.userData.tris0 /* 后面接了省面版（herolod.js），原本那几面还在最前面 */ || (g.index ? g.index.count : g.attributes.position.count) / 3) !== q.n) { console.warn('安全裤对不上模型：' + id); return; } const ix = []; for (let j = 0; j < q.r.length; j += 2) for (let t = q.r[j] * 3; t < (q.r[j] + q.r[j + 1]) * 3; t++) ix.push(g.index ? g.index.getX(t) : t);
    const g2 = new THREE.BufferGeometry(); for (const a in g.attributes) g2.setAttribute(a, g.attributes[a]); g2.setIndex(ix); const m = new THREE.SkinnedMesh(g2, new THREE.MeshBasicMaterial({ name: '安全裤', color: 0x0d0c12, fog: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })); m.name = 'spats'; m.position.copy(n.position); m.quaternion.copy(n.quaternion); m.scale.copy(n.scale); m.bind(n.skeleton, n.bindMatrix); m.frustumCulled = false; m.layers.set(0); /* 不用画进地上的影子（裙子盖着） */ m.visible = false; n.parent.add(m); wear.push(m); }); }
  const bb = new THREE.Box3(); sword.traverse((n) => { if (n.isMesh) { n.geometry.computeBoundingBox(); bb.union(n.geometry.boundingBox); } }); const wide = bb.max.x - bb.min.x >= bb.max.z - bb.min.z;   // 剑刃是左右宽还是前后宽
  const quats = names.map((n) => B[n].bone.quaternion), save = () => ({ q: quats.map((q) => q.clone()), o: V() }), keep = (s) => { quats.forEach((q, i) => s.q[i].copy(q)); s.o.copy(r.off); return s; }, blend = (s, e) => { quats.forEach((q, i) => { qt.copy(q); q.copy(s.q[i]).slerp(qt, e); }); r.off.lerpVectors(s.o, ot.copy(r.off), e); };
  const qt = new THREE.Quaternion(), ot = V(), A = save(), C = save(), M = V(), W = V(), U = V(), E = V(0, -1, 0), hf = V(), hn = V(), fore = V(), perp = V(), grip = V(), m4 = new THREE.Matrix4(), ex = V(), ez = V(), pU = V(0, 0, 1), pG = V();
  const sway = { x: 0, z: 0, y: 0, vx: 0, vz: 0, vy: 0 }; let spin = 0, fresh = true, held = 0;

  // 衣摆：跟着大腿掀起来（不会被腿穿过去），再加上往后飘的那一份。两位女生（SAFE）掀起来有上限：fightsafe.cjs 从打斗镜头到得了的每个角度看过，不会走光；要改这里一定要重跑
  const SAFE = id !== 'kirito';
  function coat() {
    const inv = r.D('Pelvis').invert(); for (const s of ['L', 'R']) { const g = s === 'L' ? 1 : -1, d = r.P('Calf' + s).sub(r.P('Thigh' + s)).applyQuaternion(inv), f = atan2(d.z, -d.y), o = Math.asin(clamp((d.x * g) / (d.length() || 1), -1, 1)), wx = sway.z, wz = sway.x, tw = sway.y;
      r.bend('Front1' + s, -max(0, f) * 0.88 + clamp(wx, SAFE ? -0.12 : -0.7, 0.10), 0, g * max(0, o) * 0.45 + wz * 0.6); r.bend('Front2' + s, max(0, f) * 0.35 + clamp(wx * 0.6, SAFE ? -0.06 : -0.5, 0.1), 0, wz * 0.4);
      r.bend('Side1' + s, clamp(wx * 0.6, SAFE ? -0.12 : -0.4, SAFE ? 0.16 : 0.5) - max(0, f) * 0.25 + max(0, -f) * 0.3, 0, g * max(0.02, o * 0.8) + wz * 0.8 + tw * 0.25); r.bend('Side2' + s, clamp(wx * 0.4, SAFE ? -0.08 : -0.3, SAFE ? 0.12 : 0.4), 0, wz * 0.5);
      r.bend('Back1' + s, (SAFE ? max(max(0, -f) * 0.66, clamp(wx, -0.12, 0.26)) : min(1.15, max(0, -f) * 0.75 + clamp(wx, -0.12, 0.95))) + 0.04, 0, wz * 0.8 + tw * 0.3); r.bend('Back2' + s, clamp(wx * 0.7, -0.1, SAFE ? 0.12 : 0.6) + 0.02, 0, wz * 0.6 + tw * 0.2); r.bend('Back3' + s, clamp(wx * 0.5, -0.1, SAFE ? 0.10 : 0.5), 0, wz * 0.5); }
    for (const n of ['ManeC1', 'ManeL1', 'ManeR1']) r.bend(n, clamp(sway.z * 0.7, -0.12, 0.7), 0, sway.x * 0.7 + sway.y * 0.35); for (const n of ['ManeC2', 'ManeL2', 'ManeR2', 'LockL2', 'LockR2']) r.bend(n, clamp(sway.z * 0.7, -0.15, 0.7), 0, sway.x * 0.6 + sway.y * 0.3);
  }
  // 手握剑：剑往 u 指；手的方向一半照前臂、一半跟剑垂直，手腕才不会折断
  function wield(w, u, two = 0, lw = null, open = 0.25) {
    W.set(w[0] * k, w[1] * k, w[2] * k).add(M); r.arm('R', W, V(-0.75, -0.65, -0.35)); fore.copy(r.P('HandR')).sub(r.P('ForearmR')).normalize(); U.set(...u);
    perp.copy(fore).addScaledVector(U, -fore.dot(U)); const pl = perp.length(); if (pl < 0.35) perp.addScaledVector(DOWN, 0.35 - pl); perp.normalize(); hf.copy(fore).multiplyScalar(0.45).addScaledVector(perp, 0.55).normalize(); hn.crossVectors(U, hf).normalize(); r.hand('R', hf, hn, 0.92, 0.85);
    grip.copy(r.P('HandR')).addScaledVector(hf, 0.078 * k).addScaledVector(hn, 0.020 * k); sword.position.copy(grip);
    if (two > 0.5) { const h = grip.clone().addScaledVector(U, -0.10); W.copy(h).addScaledVector(hf, -0.06 * k).add(V(0.05, 0, -0.02)); r.arm('L', W, V(0.8, -0.6, -0.3)); const f2 = h.clone().sub(r.P('HandL')).normalize(); r.hand('L', f2, V().crossVectors(f2, U).normalize(), 0.92, 0.8); }
    else if (lw) { W.set(lw[0] * k, lw[1] * k, lw[2] * k).add(M); r.arm('L', W, V(0.8, -0.55, -0.45)); fore.copy(r.P('HandL')).sub(r.P('ForearmL')).normalize(); r.hand('L', fore.clone().add(V(0.05, -0.05, 0.05)), V(-0.85, -0.35, -0.2).addScaledVector(fore, 0.2), open, 0.25); }
  }
  const turn = (e) => { ex.copy(e).addScaledVector(U, -e.dot(U)); if (ex.lengthSq() < 1e-6) return; ex.normalize(); ez.crossVectors(ex, U); if (!wide) { const q = ex.clone(); ex.copy(ez).negate(); ez.copy(q); } m4.makeBasis(ex, U, ez); sword.quaternion.setFromRotationMatrix(m4); };
  // 把一个姿势（38 个数字）摆上去
  function put(a, legs = true) {
    const p = r.p0; r.off.set(a[0] * k, a[1] * k, a[2] * k); r.bend('Pelvis', a[3], a[4], a[5]); r.bend('Spine', a[6], a[7], a[8]); r.bend('Chest', a[9], a[10], a[11]); r.bend('Neck', a[12] * 0.6, a[13] * 0.6, a[14]); r.bend('Head', a[12] * 0.4, a[13] * 0.4, 0);
    if (legs) { r.leg('L', V(p.FootL.x + a[15] * k, p.FootL.y + a[16] * k + heel(a[19]), p.FootL.z + a[17] * k), a[18], a[19]); r.leg('R', V(p.FootR.x + a[20] * k, p.FootR.y + a[21] * k + heel(a[24]), p.FootR.z + a[22] * k), a[23], a[24]); }
    M.copy(r.P('ArmL')).add(r.P('ArmR')).multiplyScalar(0.5); wield([a[25], a[26], a[27]], [a[28], a[29], a[30]], a[36], [a[31], a[32], a[33]], a[35]); spin = a[34] * PI * 2;
  }
  const heel = (q) => (q > 0 ? 0.13 * k * sin(min(1.2, q)) : 0);   // 脚跟抬起来：脚踝要高一点，脚尖才不会插进地里

  // 现在在做什么：{ k: 'ready' | 'run' | 'atk' | 'dash' | 'hurt' | 'slide' | 'down' | 'heal' | 'win' | 自己写的函式, t }
  const S = { k: 'ready', t: 0, T: 0, m: null, dx: 0, dz: 1, amp: 0, ph: 0, mixT: 1, mixD: 0.08 };
  const go = (kind, o = {}) => { keep(A); S.k = kind; S.t = 0; S.mixT = 0; S.mixD = o.mix ?? 0.08; Object.assign(S, o); };
  const ARC = [];   // 这一格剑走过的路：[[剑刃根部, 剑尖, 几秒前], …]（角色自己的座标），剑光带用
  const POSE = {
    ready(t, a) { const q = sin(S.T * 1.9); a.set(base); a[1] += 0.006 * q; a[26] += 0.006 * q; a[29] += 0.012 * sin(S.T * 1.3); put(a); },
    // 冲刺闪开：身体往那边倒、腿跨开、剑拖在后面。(dx, dz)＝往自己的哪个方向
    dash(t, a) { const u = ss(0, 0.10, t) * (1 - ss(0.30, 0.52, t)), x = S.dx, z = S.dz; a.set(base); const m = (i, v) => { a[i] = mix(a[i], v, u); }; m(0, 0.04 * x); const sf = SAFE && z < -0.2 ? 0.30 : 1; m(1, -0.25 * (SAFE && z < -0.2 ? 0.30 : 1)); m(2, 0.03 * z); m(3, 0.30 * z); m(4, 0.30 * x); m(5, -0.24 * x); m(6, 0.20 * z + 0.08); m(7, 0.18 * x); m(8, -0.16 * x); m(9, 0.08); m(10, 0.08 * x); m(12, -0.30 * z); m(13, -0.45 * x);
      m(15, 0.05 + 0.24 * x * sf); m(17, 0.10 + 0.34 * z * sf); m(19, z < 0 ? 0.5 : 0); m(20, -0.05 + 0.22 * x * sf); m(22, -0.10 - 0.34 * z * sf); m(24, 0.65 * max(0, z) + 0.3 * abs(x)); m(25, -0.36 - 0.05 * x); m(26, -0.34); m(27, -0.14 * z + 0.05); a[28] = mix(a[28], -0.35 - 0.5 * x, u); a[29] = mix(a[29], -0.08, u); a[30] = mix(a[30], -0.85 * z - 0.25 * (1 - abs(z)), u); m(31, 0.34 - 0.10 * x); m(32, -0.24); m(33, 0.22 * z - 0.12); const L = hypot(a[28], a[29], a[30]) || 1; a[28] /= L; a[29] /= L; a[30] /= L; put(a); },
    hurt(t, a) { const u = bell(t, 0.05, 0.34); a.set(base); a[1] -= 0.05 * u; a[2] -= 0.12 * u; a[6] -= 0.34 * u; a[9] -= 0.18 * u; a[12] += 0.30 * u; a[7] += 0.20 * u * S.dx; a[25] -= 0.10 * u; a[27] += 0.05 * u; a[31] += 0.12 * u; a[32] += 0.12 * u; a[33] += 0.10 * u; put(a); },
    // 被撞飞：先在半空缩着往后飘 → 落地蹲低、左手撑地滑出去 → 站起来。air＝几秒落地
    slide(t, a) { const q = S.air || 0.34, f = 1 - ss(q - 0.05, q + 0.06, t), g = ss(q - 0.05, q + 0.05, t) * (1 - ss(q + 0.42, q + 0.72, t)); a.set(base); const m = (i, v, u) => { a[i] = mix(a[i], v, u); };
      m(1, -0.06, f); m(3, -0.20, f); m(6, 0.42, f); m(9, 0.20, f); m(12, 0.10, f); m(15, 0.05, f); m(16, 0.16, f); m(17, 0.30, f); m(19, -0.4, f); m(20, -0.06, f); m(21, 0.10, f); m(22, 0.22, f); m(24, -0.4, f); m(25, -0.40, f); m(26, -0.02, f); m(27, 0.24, f); m(31, 0.38, f); m(32, 0.02, f); m(33, 0.28, f);
      m(1, -0.46, g); m(2, -0.10, g); m(3, 0.30, g); m(4, -0.10, g); m(6, 0.42, g); m(9, 0.18, g); m(12, -0.62, g); m(13, 0.10, g); m(15, 0.12, g); m(17, 0.34, g); m(18, 0.20, g); m(20, -0.14, g); m(22, -0.36, g); m(23, -0.55, g); m(24, 0.95, g); m(25, -0.46, g); m(26, -0.28, g); m(27, -0.12, g); m(31, 0.20, g); m(32, -0.52, g); m(33, 0.24, g); a[28] = mix(a[28], -0.72, g); a[29] = mix(a[29], 0.06, g); a[30] = mix(a[30], -0.68, g); const L = hypot(a[28], a[29], a[30]) || 1; a[28] /= L; a[29] /= L; a[30] /= L; put(a); },
    // 没血了：剑插在地上、单膝跪下、低头
    down(t, a) { const g = ss(0, 0.40, t), q = 0.012 * sin(t * 5) * (1 - ss(0.6, 1.6, t)); a.set(base); const m = (i, v) => { a[i] = mix(a[i], v, g); }; m(0, 0); m(1, -0.42 + q); m(2, -0.02); m(3, 0.12); m(4, -0.10); m(5, 0); m(6, 0.30); m(7, 0); m(9, 0.18); m(10, 0); m(12, 0.55 + q); m(13, 0.10); m(15, 0.03); m(17, 0.26); m(18, 0.06); m(20, -0.05); m(21, 0.0); m(22, -0.30); m(23, -0.10); m(24, 1.15); m(25, -0.12); m(26, -0.20); m(27, 0.40); a[28] = mix(a[28], 0.02, g); a[29] = mix(a[29], -0.98, g); a[30] = mix(a[30], 0.18, g); m(31, 0.10); m(32, -0.34); m(33, 0.30); const L = hypot(a[28], a[29], a[30]) || 1; a[28] /= L; a[29] /= L; a[30] /= L; put(a); },
    // 用水晶：左手举到胸前
    heal(t, a) { const u = ss(0, 0.14, t) * (1 - ss(0.52, 0.70, t)); a.set(base); a[31] = mix(a[31], 0.10, u); a[32] = mix(a[32], 0.02, u); a[33] = mix(a[33], 0.36, u); a[12] += 0.10 * u; a[35] = mix(a[35], 0.7, u); put(a); },
    // 赢了：剑往右下一挥收住、站直
    win(t, a) { const g = ss(0.1, 0.8, t), w = ss(0.25, 0.42, t); a.set(base); const m = (i, v) => { a[i] = mix(a[i], v, g); }; m(0, 0.01); m(1, -0.012); m(2, 0); m(3, 0); m(4, -0.10); m(6, 0); m(7, -0.04); m(9, -0.02); m(10, -0.02); m(12, -0.04); m(13, 0.12); m(15, 0); m(17, 0.02); m(18, 0.12); m(20, -0.03); m(22, 0.0); m(23, -0.35); m(25, -0.34 - 0.05 * (1 - w)); m(26, -0.42 + 0.25 * (1 - w) * g); m(27, 0.10); a[28] = mix(a[28], -0.42, g); a[29] = mix(a[29], mix(0.4, -0.78, w), g); a[30] = mix(a[30], 0.40, g); const L = hypot(a[28], a[29], a[30]) || 1; a[28] /= L; a[29] /= L; a[30] /= L; m(31, 0.24); m(32, -0.52); m(33, 0.05); put(a); },
  };
  const bell = (t, a, b) => (t < a ? ss(0, a, t) : 1 - ss(a, b, t));

  // 每一格：dt 秒、st = { v: 一秒几米, lx, lz: 往自己的哪个方向移动（−1～1）, run, ax, az, wy: 自己转多快 }
  function step(dt, st = {}) {
    S.t += dt; S.T += dt; const v = st.v || 0, t = S.t; ARC.length = 0; r.zero(); spin = 0;
    // 衣摆、头发：弹簧追着「走多快、转多快」，停下来还会晃一下
    { const wz = clamp(0.06 * v * (st.lz ?? 1), -0.35, 0.8), wx = clamp(-0.05 * v * (st.lx || 0), -0.5, 0.5), wy = clamp(-0.05 * (st.wy || 0), -0.6, 0.6), n = Math.ceil(dt / 0.012) || 1, h = dt / n; for (let i = 0; i < n; i++) { sway.vz += (150 * (wz - sway.z) - 9 * sway.vz) * h; sway.z += sway.vz * h; sway.vx += (150 * (wx - sway.x) - 9 * sway.vx) * h; sway.x += sway.vx * h; sway.vy += (120 * (wy - sway.y) - 8 * sway.vy) * h; sway.y += sway.vy * h; } }
    if (S.k === 'ready') {
      POSE.ready(t, tmp); S.amp += ((v > 0.4 ? 1 : 0) - S.amp) * (1 - exp(-dt * 11)); if (S.amp > 0.01) {
        keep(C); S.ph += (v * dt) / (0.62 * H.who.stride) * (v > 9.5 ? 0.62 : 0.80); r.off.set(0, 0, 0); animate(H, 1, S.ph, S.T, v > 5); r.off.set(0, abs(cos(S.ph)) * 0.035 - 0.04, 0);
        if (v > 5) { r.add('Spine', 0.10, 0, 0); r.add('Neck', -0.12, 0, 0); } M.copy(r.P('ArmL')).add(r.P('ArmR')).multiplyScalar(0.5); const q = sin(S.ph); wield([-0.36, -0.36 + 0.015 * q, -0.10 - 0.05 * q], [-0.30 + 0.04 * q, -0.16, -0.94], 0, null); blend(C, S.amp); }
    } else if (S.k === 'atk') {
      const T = S.m, p = place(T, t); between(KEY[T.m], p, tmp); const back = ss(T.c, T.e, t); if (back > 0) { for (let i = 0; i < N; i++) if (i !== 34) tmp[i] = mix(tmp[i], base[i], back); const L = hypot(tmp[28], tmp[29], tmp[30]) || 1; tmp[28] /= L; tmp[29] /= L; tmp[30] /= L; } put(tmp);
      if (t > T.a && t - dt < T.b + 0.10) trace(KEY[T.m], (x) => place(T, x), max(T.a, t - dt), min(t, T.b + 0.10)); if (t >= T.e) go('ready', { mix: 0.12 });
    } else if (typeof S.k === 'function') S.k(t, dt, api); else { POSE[S.k](t, tmp); const end = { dash: 0.56, hurt: 0.40, slide: (S.air || 0.34) + 0.74, heal: 0.72 }[S.k]; if (end && t >= end) go('ready', { mix: 0.14 }); }
    if (S.mixT < 1) { S.mixT = min(1, S.mixT + dt / max(0.001, S.mixD)); blend(A, S.mixT * S.mixT * (3 - 2 * S.mixT)); }
    coat(); r.seat(); if (H.flow) H.flow.step(dt); finish(dt);
  }
  // 剑光带：这一格里剑尖走过哪里（一格切成好几段，不管一秒几格，弧线都是圆的）。K＝关键姿势、f(秒)＝第几个位置
  const a2 = new Float32Array(N);
  function trace(K, f, t0, t1, n = 7) { for (let i = 0; i <= n; i++) { const x = mix(t0, t1, i / n); between(K, f(x), a2); const c = cos(a2[34] * PI * 2), s = sin(a2[34] * PI * 2), g = V(a2[25] * k, a2[26] * k, a2[27] * k).add(M).addScaledVector(fore.set(a2[28], a2[29], a2[30]), 0.05), spun = (q) => V(q.x * c + q.z * s, q.y, -q.x * s + q.z * c); ARC.push([spun(g.clone().addScaledVector(fore, GUARD + 0.10)), spun(g.clone().addScaledVector(fore, TIP + 0.06)), t1 - x]); } }
  // 剑刃朝着挥的方向；停着的时候刃朝下
  function finish(dt) { const g = r.P('HandR'); if (fresh) { pU.copy(U); pG.copy(g); fresh = false; } ex.copy(U).sub(pU); const sp = ex.length() / max(dt, 1e-3); pU.copy(U); if (sp > 2.5) E.lerp(ex.normalize(), min(1, dt * 30)); else E.lerp(DOWN, min(1, dt * 5)); if (E.lengthSq() < 0.01) E.copy(DOWN); turn(E.clone()); held = S.k; }

  const api = {
    H, r, S, k, id, sword, ARC, TIP, GUARD, go, step, put, between, trace, pack, KEY, base, thin, M, mix, ss, get spin() { return spin; }, get U() { return U; },
    wear, show(v) { sword.visible = v; H.back.visible = !v; for (const m of wear) m.visible = v; if (v) { fresh = true; S.k = 'ready'; S.t = 0; S.amp = 0; S.mixT = 1; sway.x = sway.z = sway.y = sway.vx = sway.vz = sway.vy = 0; } },
    attack(n) { const T = moveTime(id, n); go('atk', { m: T, mix: T.a * 0.8 }); return T; },
    // 世界座标：剑上的一点（0 握把、1 剑尖）
    point(q, out) { sword.updateWorldMatrix(true, false); return out.set(0, TIP * q, 0).applyMatrix4(sword.matrixWorld); },
  };
  return api;
}
