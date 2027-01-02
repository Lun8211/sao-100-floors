// kingbody.js — 守层王「漣漪蜻王」（Ripplewing）的身体
//   长相照 floors/floor-061/boss.md：深青甲壳、白花岗岩斑、螯状颚、复眼、六只细长的脚、两对透明膜翅、尾刺；全部用程式捏
//   气势：身体压得很低、两只前臂长长地撑开、两支大颚弯成一圈、翅膀根部发蓝光、一串发光的卵绕着尾巴弯到头顶（王会生卵、孵出湖面掠翅蟲）
//     橘色的卵＝快孵出来了，里面看得到卷着的幼虫；绕着卵的光圈＝漣漪；尾巴末端一丛毛刺＝蜻蜓幼虫的尾鳃，中间一根尾刺
//   · 座标：头朝 +Z、左边 +X、上面 +Y，y = 0 是脚踩的地方；单位米。尾巴捏的时候是往后拉直的，弯的样子由骨头摆
//   · 光全部自己算（kLit），不靠场景里的灯：搬到哪个房间都一样，也不会让别的材质重编
import * as THREE from 'three';
import { sculptor, curve, BODY_GLSL, BODY_COLOR, BODY_NORMAL, PALS } from './bugbody.js';
import { buildHead, HEAD_BONES, HEAD_COLOR, HEAD_EYE, hp, PALM, goreGeometry, slimeGeometry, goreV, goreF, slimeV, slimeF, hairOf, GBR, GN, GROSS_COLOR, GROSS_EYE } from './kinghead.js';
import { FINGER, BODY_Y, TAIL, S0, ORB_END, LEGS, BN, LB, HB, FEEL0, MASK, FGB, FG, REST } from './kingbone.js'; import { skinData } from './kingskin.js'; import * as SHAPE from './kingshape.js'; import * as SHAPE2 from './kingshape2.js';
export const NEWKING = true;   // 2026-12-27：身体、翅膀换成 kingskin.js 那一套；这里只剩骨头怎么动、碎开和幻影的数字

// 恶心的地方，一样一个开关（2026-12-25）：1＝要、0＝回到原本的样子
//   eggs 卵、holes 育儿孔、skin 甲壳和疣、molt 蜕到一半的旧皮、mouth 嘴和口水、eyes 眼睛、wings 翅膀、legs 腿、twitch 呼吸抽动
export const GROSS = { eggs: 0, holes: 0, skin: 0, molt: 0, mouth: 1, eyes: 0, wings: 1, legs: 0, twitch: 0 };

const { PI, sin, cos, abs, min, max, sqrt, exp, floor, acos, hypot } = Math, TAU = PI * 2, NL = String.fromCharCode(10), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (x, a = 0, b = 1) => min(b, max(a, x)), mix = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, hump = (x, c, w) => exp(-(((x - c) / w) ** 2)), m3 = (p, q, f) => p.map((x, n) => mix(x, q[n], f));
const RNG = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// ───────── 骨头 ─────────
export { BODY_Y, TAIL, S0, ORB_END, LEGS };
const tailB = (z) => { const x = (TAIL.z - z) / TAIL.L - 0.5; if (x <= -1) return 0; const i = floor(x), f = ss(0.15, 0.85, x - i), a = i < 0 ? 0 : 5 + min(i, TAIL.n - 1), b = 5 + min(i + 1, TAIL.n - 1); return a === b ? a : [a, b, f]; };

// ───────── 一颗颗卵：大的先放，小的塞进缝里 ─────────
const CR0 = curve([0.42, 0.62, 0.68, 0.62, 0.56, 0.51, 0.47, 0.43, 0.38, 0.33, 0.24]), CR = (t) => CR0(t) * (0.90 + 0.20 * sin(t * 31 + 1) + 0.10 * sin(t * 73));
export function eggs(lo = false) {
  const rnd = RNG(61), L = [], ok = (c, r, k) => L.every((o) => hypot(o.c[0] - c[0], o.c[1] - c[1], o.c[2] - c[2]) > k * (o.r + r)), put = (c, r, kind, b) => L.push({ c, r, kind, seed: rnd(), b: b ?? tailB(c[2]) });
  // 种类：0 普通的卵、1 快孵出来的（橘）、2 有光圈的
  const at = (s, a, out) => { const R = CR(s / ORB_END) * out; return [cos(a) * R, TAIL.y + sin(a) * R, S0 - s]; };
  put([0, 2.02, 0.10], 0.25, 1, 0); put(at(1.15, 1.9, 0.80), 0.27, 1); put(at(3.55, 0.6, 0.72), 0.25, 1); put(at(5.55, 2.3, 0.70), 0.23, 1); put(at(7.75, 1.0, 0.66), 0.20, 1); put(at(8.75, 3.9, 0.6), 0.15, 1);
  put(at(2.05, 1.2, 0.42), 0.40, 2); put(at(3.95, 2.4, 0.35), 0.35, 2); put(at(6.55, 1.0, 0.3), 0.29, 2);
  for (const [r0, r1, n, k] of [[0.50, 0.68, 420, 0.90], [0.34, 0.50, 900, 0.88], [0.17, 0.32, lo ? 500 : 1500, 0.86]]) for (let i = 0; i < n; i++) { const s = ORB_END * rnd() ** 0.95, R = CR(s / ORB_END), r = R * mix(r0, r1, rnd()), a = rnd() * TAU, d = max(0, R * 1.16 - r * 0.8) * mix(0.62, 1, rnd()), c = [cos(a) * d, TAIL.y + sin(a) * d, S0 - s]; if (ok(c, r, k)) put(c, r, 0); }
  for (let i = 0; i < 900; i++) { const a = rnd() * TAU, r = mix(0.08, 0.17, rnd()), q = sqrt(rnd()), c = [cos(a) * 0.36 * q, 1.98 + sin(a) * 0.24 * q, mix(0.62, -0.45, rnd())]; if (ok(c, r, 0.84)) put(c, r, 0, 0); }   // 肋骨里面
  for (let i = 0; i < 300; i++) { const c = [mix(-0.42, 0.42, rnd()), mix(2.66, 2.90, rnd()), mix(-0.55, -1.25, rnd())], r = mix(0.09, 0.17, rnd()); if (ok(c, r, 0.88)) put(c, r, 0, tailB(c[2])); }   // 翅膀根后面
  if (GROSS.holes) { const keep = L.filter((o) => { const s = S0 - o.c[2], x = o.c[0], y = o.c[1] - TAIL.y; return !(s > 0.35 && s < 2.75 && y > 0.05 && hypot(x, y) > 0.25 * CR(s / ORB_END) && o.kind !== 2); }); for (const o of keep) if (o.kind === 2 && S0 - o.c[2] < 2.75) { o.c = [o.c[0], TAIL.y - 0.16, o.c[2]]; o.r = 0.34; } L.length = 0; L.push(...keep); }   // 尾巴根部的背上改成育儿的肉囊
  if (GROSS.eggs) {   // 挑几颗露在外面的大卵弄破：o.o＝破口朝哪边
    const c = L.filter((o) => o.kind === 0 && o.r > 0.13 && S0 - o.c[2] > 0.6 && hypot(o.c[0], o.c[1] - TAIL.y) > 0.42 * CR((S0 - o.c[2]) / ORB_END)).sort((a, b) => b.r - a.r), pick = []; for (const o of c) if (pick.length < (lo ? 5 : 9) && pick.every((q) => abs(q.c[2] - o.c[2]) > 0.75)) pick.push(o);
    for (const o of pick) { const n = V(o.c[0], o.c[1] - TAIL.y, 0).normalize().add(V((o.seed - 0.5) * 0.5, 0.1, (o.seed * 7 % 1 - 0.5) * 0.6)).normalize(); o.kind = 3; o.o = n.toArray(); } }
  return L;
}
// 圆球：二十面体切细，点共用
function ball(d) { const t = (1 + sqrt(5)) / 2, P = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map((p) => { const l = hypot(...p); return p.map((x) => x / l); }); let F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  for (let k = 0; k < d; k++) { const m = new Map(), mid = (a, b) => { const q = a < b ? a * 1e5 + b : b * 1e5 + a; let i = m.get(q); if (i === undefined) { const p = P[a].map((x, n) => x + P[b][n]), l = hypot(...p); i = P.push(p.map((x) => x / l)) - 1; m.set(q, i); } return i; }; F = F.flatMap(([a, b, c]) => { const x = mid(a, b), y = mid(b, c), z = mid(c, a); return [[a, x, z], [b, y, x], [c, z, y], [x, y, z]]; }); } return { P, F }; }
function eggGeometry(L, lo) {
  const P = [], C = [], K = [], SI = [], SW = [], I = [], bs = [ball(lo ? 1 : 2), ball(lo ? 2 : 3)];
  for (const o of L) { const g = bs[o.r > 0.21 ? 1 : 0], n0 = P.length / 3, [i, j, w] = Array.isArray(o.b) ? o.b : [o.b, o.b, 0]; for (const p of g.P) { P.push(o.c[0] + p[0] * o.r, o.c[1] + p[1] * o.r, o.c[2] + p[2] * o.r); C.push(...o.c, o.r); K.push(o.seed, o.kind); SI.push(i, j, 0, 0); SW.push(1 - w, w, 0, 0); } for (const f of g.F) I.push(...f.map((x) => x + n0)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aEgg', new THREE.Float32BufferAttribute(C, 4)); g.setAttribute('aKind', new THREE.Float32BufferAttribute(K, 2)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(SW, 4)); g.setIndex(I); return g;
}
// 恶心版的卵：吹胀一点、互相挤扁（碰到的地方是平的），看不到的接触面不画；破掉的那几颗上半边塌进去
function eggGeometryG(L, lo) {
  const P = [], C = [], K = [], QQ = [], SI = [], SW = [], I = [], bs = [ball(1), ball(2), ball(3)], F = 1.24;
  L.forEach((o) => {
    const R = o.r * F, g = bs[lo ? (o.r > 0.24 ? 1 : 0) : o.r > 0.30 ? 2 : o.r > 0.095 ? 1 : 0], n0 = P.length / 3, [i, j, w] = Array.isArray(o.b) ? o.b : [o.b, o.b, 0], N = [], cut = [], sd = o.seed * 40;
    for (const q of L) { if (q === o) continue; const d = [q.c[0] - o.c[0], q.c[1] - o.c[1], q.c[2] - o.c[2]], D = hypot(...d), S = q.r * F; if (D > R + S || D < 1e-4) continue; N.push([d[0] / D, d[1] / D, d[2] / D, (D * D + R * R - S * S) / (2 * D)]); }
    for (const p of g.P) { const full = R * (1 + 0.10 * sin(p[0] * 2.6 + sd) * sin(p[1] * 2.3 + sd * 2) + 0.05 * sin(p[2] * 5 + sd) - 0.05 * p[1]); let h = full, m = 9; for (const n of N) { const c = p[0] * n[0] + p[1] * n[1] + p[2] * n[2]; if (c < 0.08) continue; const e = max(0.25 * R, n[3] / c); m = min(m, e); const k = 0.10 * R, x = clamp(0.5 + (0.5 * (h - e)) / k); h = mix(h, e, x) - k * x * (1 - x); } cut.push(m < full * 0.985);
      let q = [p[0] * h, p[1] * h, p[2] * h], cv = 0; if (o.o) { const n = o.o, c = p[0] * n[0] + p[1] * n[1] + p[2] * n[2], e = 0.40 + 0.07 * sin(sd + 5 * Math.atan2(p[0] * n[2] - p[2] * n[0], p[1])); q = q.map((x, a) => x - n[a] * h * 0.16 * (c + 1) * 0.5); if (c > e) { const dn = (c - e) * 2.35 * h; q = q.map((x, a) => x * 0.94 - n[a] * dn); } cv = ss(e - 0.03, e + 0.10, c); }
      P.push(o.c[0] + q[0], o.c[1] + q[1], o.c[2] + q[2]); C.push(...o.c, o.r); K.push(o.seed, o.kind); QQ.push(...p, cv); SI.push(i, j, 0, 0); SW.push(1 - w, w, 0, 0); }
    for (const f of g.F) if (!(cut[f[0]] && cut[f[1]] && cut[f[2]])) I.push(...f.map((x) => x + n0)); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aEgg', new THREE.Float32BufferAttribute(C, 4)); g.setAttribute('aQ', new THREE.Float32BufferAttribute(QQ, 4)); g.setAttribute('aKind', new THREE.Float32BufferAttribute(K, 2)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(SW, 4)); g.setIndex(I); g.computeVertexNormals(); return g;
}
// 光圈：一条绕成圆的带子，永远把宽的那面转向镜头；光晕：几团软软的光
function haloGeometry(L) {
  const P = [], N = [], H = [], SI = [], SW = [], I = [], n = 72;
  L.filter((o) => o.kind === 2).forEach((o, q) => { const R = o.r * 1.55, T = V([0.35, -0.5, 0.2][q % 3], [0.35, 0.15, -0.4][q % 3], 1).normalize(), X = V(0, 1, 0).cross(T).normalize(), Y = T.clone().cross(X), b = Array.isArray(o.b) ? (o.b[2] > 0.5 ? o.b[1] : o.b[0]) : o.b, n0 = P.length / 3; for (let i = 0; i <= n; i++) for (const s of [-1, 1]) { const a = (i / n) * TAU, c = cos(a), d = sin(a); P.push(o.c[0] + (X.x * c + Y.x * d) * R, o.c[1] + (X.y * c + Y.y * d) * R, o.c[2] + (X.z * c + Y.z * d) * R); N.push(-X.x * d + Y.x * c, -X.y * d + Y.y * c, -X.z * d + Y.z * c); H.push(s, a, R, q); SI.push(b, 0, 0, 0); SW.push(1, 0, 0, 0); } for (let i = 0; i < n; i++) { const a = n0 + i * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aHalo', new THREE.Float32BufferAttribute(H, 4)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(SW, 4)); g.setIndex(I); return g;
}
function glowGeometry() {
  const P = [], H = [], SI = [], SW = [], I = [], add = (c, r, k, a, b) => { const n0 = P.length / 3; for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(...c); H.push(x * r, y * r, k, a); SI.push(b, 0, 0, 0); SW.push(1, 0, 0, 0); } I.push(n0, n0 + 1, n0 + 2, n0, n0 + 2, n0 + 3); };
  add([0, 2.0, 0.1], 1.1, 0.0, 0.10, 0); add([0.5, 2.9, -0.4], 1.7, 0.6, 0.16, 0); add([-0.5, 2.9, -0.4], 1.7, 0.6, 0.16, 0); for (let i = 0; i < 15; i++) add([0, TAIL.y, TAIL.z - (i + 0.5) * TAIL.L], mix(1.35, 0.75, i / 15), (i * 0.37) % 1, mix(0.095, 0.06, i / 15), 5 + i);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aGlow', new THREE.Float32BufferAttribute(H, 4)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(SW, 4)); g.setIndex(I); return g;
}

// ───────── 身体：甲壳、脖子、头、大颚、手脚、脊椎、毛刺 ─────────
//   种类除了小怪那 10 种，多三种：10 黑曜石一样的角和颚、11 毛和刺、12 有骨节的手脚
const RX = curve([0.30, 0.52, 0.64, 0.67, 0.63, 0.55, 0.46, 0.40]), UP = curve([0.28, 0.47, 0.60, 0.63, 0.58, 0.50, 0.43, 0.38]), DN = curve([0.24, 0.36, 0.40, 0.36, 0.28, 0.24, 0.24, 0.26]), zt = (w) => mix(1.25, -1.15, w), D = PI / 180;
const thx = (w, th, off = 0) => { const c = cos(th), s = sin(th), n = 2 / 2.4; return [Math.sign(c) * abs(c) ** n * (RX(w) + off), 2.30 + 0.06 * sin(PI * w) + Math.sign(s) * abs(s) ** n * ((s > 0 ? UP(w) : DN(w)) + off), zt(w)]; };
const curl = (u, w, k) => (GROSS.skin ? w ** 6 * (0.05 + 0.15 * sin(u * 13 + k * 2.1) ** 2) : 0);   // 甲片后缘卷起来
const shieldF = (k) => (u, w) => { const a = [0.62, 0.34, 0.06][k], len = [0.30, 0.34, 0.36][k], x = 2 * u - 1, th = (90 - [50, 56, 60][k] * x * (1 - 0.5 * w * w)) * D; return thx(a + w * (len + 0.16 * (1 - abs(x) ** 1.4)) + 0.010 * sin(u * 31 + k * 2), th, 0.05 + 0.12 * w ** 1.5 + 0.13 * hump(x, 0, 0.13) * (0.4 + 0.6 * w) + 0.03 * hump(abs(x), 0.6, 0.14) + curl(u, w, k)); };
const GC = () => ({ G: GROSS, thx, shieldF, zt, tailB, CR, S0, ORB_END, TAIL, LEGS, LB, JB: HB, MASK, PL: MASK + 1, PR: MASK + 2, RNG });
export function kingGeometry(lo = false) {
  const S = sculptor(lo), { P, A, G, I, Q, v, skin, tube, blob, plate, both, done, next } = S, rnd = RNG(7), hair = hairOf(S), spike = (p, d, l, r, part, ...o) => (part === 11 ? hair(p, d, l, r, part, ...o) : S.spike(p, d, l, r, part, ...o));
  // 胸：前面厚、往后收，外面叠甲片
  { next(); const nr = Q(30), sg = Q(40), g = []; for (let i = 0; i <= nr; i++) { const w = i / nr, row = []; for (let j = 0; j <= sg; j++) { const a = (j / sg) * TAU; row.push(v(thx(w, a, 0.02 * hump(j / sg, 0.25, 0.02) - 0.03 * abs(sin(w * 26)) * ss(0.2, -0.6, sin(a))), 0, w, j / sg, 0.42 + 0.58 * ss(-0.5, 0.5, sin(a)), tailB(zt(w)))); } g.push(row); } skin(g, (i) => [0, 2.3, zt(i / nr)]); }
  both(() => { for (let k = 0; k < 4; k++) { const a = [0.06, 0.25, 0.46, 0.66][k], len = [0.27, 0.28, 0.27, 0.24][k]; plate((u, w) => { const th = mix(-34, [58, 54, 50, 44][k], u) * D, q = 1 - (2 * u - 1) ** 2; return thx(a + 0.08 * sin(th) + w * (len + 0.06 * q) + 0.012 * sin(u * 23 + k), th, 0.02 + (0.13 * w ** 1.6 + 0.015) * (0.25 + 0.75 * q ** 0.6) + curl(u, w, k + 5)); }, 26, 14, 0.035, 8, { ref: [0, 2.3, zt(a + len / 2)], ao: (u, w) => 0.50 + 0.50 * ss(0, 0.35, w) }); } });
  for (let k = 0; k < 3; k++) { const a = [0.62, 0.34, 0.06][k], len = [0.30, 0.34, 0.36][k]; plate(shieldF(k), 38, 18, 0.040, 7, { ref: [0, 2.2, zt(a + 0.2)], ao: (u, w) => 0.55 + 0.45 * ss(0, 0.3, w) }); }   // 背上三片盾，前面盖住后面
  both(() => {   // 肩上往后翘的角、翅膀根的软肉、肋骨
    for (const [w, a, l, r, d, bd] of [[0.16, 52, 0.62, 0.075, [0.75, 0.55, -0.35], [0.02, 0.16, -0.10]], [0.30, 60, 0.50, 0.062, [0.62, 0.72, -0.45], [0, 0.12, -0.12]], [0.30, 28, 0.42, 0.055, [0.95, 0.22, -0.30], [0, 0.10, -0.08]], [0.62, 72, 0.34, 0.045, [0.35, 0.85, -0.5], [0, 0.05, -0.10]]]) { const p = thx(w, a * D, 0.02); spike(p, d, l, r, 10, 0, bd, 10); }
    blob([0.34, 2.74, -0.18], [0.20, 0.15, 0.28], 6, { nu: 10, nv: 16 }); blob([0.30, 2.70, -0.80], [0.18, 0.13, 0.24], 6, { nu: 10, nv: 16 });
    for (let k = 0; k < 6; k++) { const z = 0.66 - k * 0.26, h = 1 - 0.05 * k * k * 0.3; tube([[0.50 * h, 2.20, z + 0.06], [0.62 * h, 1.98, z], [0.50 * h, 1.74, z - 0.04], [0.22 * h, 1.63, z - 0.10], [0.05, 1.70, z - 0.14]], (t) => 0.040 * (1 - 0.55 * t) * (1 + 0.18 * sin(t * 19)), 14, 8, 12, { b: tailB(z), s: (t) => t, ao: (t) => 0.55 + 0.45 * ss(0, 0.3, t) }); }
    for (const [h] of LEGS) blob([h[0] * 0.94, h[1], h[2]], [0.21, 0.20, 0.21], 6, { nu: 9, nv: 14 });
  });
  // 脖子和领子：往外翻的一圈甲，边缘一齿一齿；一大丛往后张开的毛
  tube([[0, 2.34, 0.95], [0, 2.26, 1.40], [0, 2.10, 1.78], [0, 2.02, 2.10]], (t) => 0.30 - 0.07 * sin(t * PI) + 0.018 * cos(t * 44), 26, 20, 6, { b: (t) => (t < 0.5 ? [0, 1, ss(0.05, 0.45, t)] : [1, 2, ss(0.6, 0.95, t)]) });
  plate((u, w) => { const x = 2 * u - 1, th = (90 + 128 * x) * D, k = 1 - abs(x) ** 3, e = w * (0.30 + 0.12 * abs(cos(th * 5.5)) * w + 0.16 * hump(x, 0, 0.4)) * (0.35 + 0.65 * k); return [cos(th) * (0.42 + e), 2.27 + sin(th) * (0.42 + e), 1.16 - 0.20 * w + 0.22 * w ** 3]; }, 76, 10, (u, w) => 0.045 - 0.025 * w, 13, { b: [0, 1, 0.4], ref: [0, 2.2, -2.5], in: 0.6, ao: (u, w) => 0.30 + 0.70 * ss(0.05, 0.7, w) });
  for (let i = 0, n = lo ? 34 : 92; i < n; i++) { const a = (90 + mix(-150, 150, (i + 0.5) / n) + rnd() * 6 - 3) * D, k = 1 - abs((2 * (i + 0.5)) / n - 1) ** 2.5, l = mix(0.45, 1.15, rnd()) * (0.45 + 0.55 * k), r0 = mix(0.30, 0.44, rnd()), z = mix(1.05, 1.45, rnd()); spike([cos(a) * r0, 2.24 + sin(a) * r0, z], [cos(a) * 0.95, sin(a) * 0.95, mix(-0.9, 0.15, rnd())], l, mix(0.012, 0.022, rnd()), 11, 1, [0, -0.10 * l, -0.16 * l], 4); }

  buildHead({ v, skin, tube, spike, blob, plate, both, next }, { lo, rnd, JB: HB, FB: FEEL0, G: GROSS });   // 头：照层主给的图捏（kinghead.js）

  // 手脚：有骨节、有沟的长骨头；前臂内侧一排抓东西的刺；脚掌张开的长爪
  both((sd) => LEGS.forEach(([h, k, a, f], i) => {
    const B0 = LB + (sd > 0 ? 0 : 12) + i * 4, big = i === 0, r = [0.235, 0.130, 0.130][i], up = [0.3, 1, 0.2], o = V(f[0] - h[0], 0, f[2] - h[2]).normalize(), rib = (th, t) => 1 + 0.13 * cos(3 * th + 0.8) * ss(0, 0.2, t) * ss(1, 0.85, t) + 0.05 * cos(7 * th + t * 9);
    tube([h, m3(h, k, 0.30).map((x, n) => x + [0, 0.24, 0][n] * (big ? 1 : 0.7)), m3(h, k, 0.72).map((x, n) => x + [0, 0.16, 0][n] * (big ? 1 : 0.7)), k], (t) => r * (0.44 + 0.62 * hump(t, 0, 0.24) + 0.40 * hump(t, 1, 0.13) + 0.24 * hump(t, 0.38, 0.17)), 30, 16, 12, { b: B0, up, wave: rib, ao: (t) => 0.55 + 0.45 * ss(0, 0.2, t) });
    blob(k, [r * 1.02, r * 0.95, r * 1.02], 6, { b: [B0, B0 + 1, 0.5], nu: 10, nv: 16 }); both.x = 0;
    spike(m3(k, h, 0.03), [o.x * 0.7, 0.75, o.z * 0.7], r * 2.3, r * 0.42, 10, [B0, B0 + 1, 0.5], [o.x * 0.05, 0.03, o.z * 0.05], 8);
    tube([k, m3(k, a, 0.30).map((x, n) => x + [o.x, 0, o.z][n] * r * 1.10), m3(k, a, 0.72).map((x, n) => x + [o.x, 0, o.z][n] * r * 0.10), a], (t) => r * (0.36 + 0.42 * hump(t, 0.02, 0.12) + 0.42 * hump(t, 0.26, 0.17) + 0.14 * hump(t, 0.62, 0.12) + 0.32 * hump(t, 1, 0.08)), 32, 14, 12, { b: B0 + 1, up: [1, 0.2, 0.3], wave: rib, s: (t) => t });
    const cv = new THREE.CatmullRomCurve3([k, m3(k, a, 0.30).map((x, n) => x + [o.x, 0, o.z][n] * r * 1.10), m3(k, a, 0.72).map((x, n) => x + [o.x, 0, o.z][n] * r * 0.10), a].map((p) => V(...p)), false, 'centripetal');
    for (let j = 0, n = big ? (lo ? 6 : 11) : lo ? 3 : 6; j < n; j++) { if (GROSS.legs && (j * 7 + i * 3 + (sd > 0 ? 0 : 2)) % 5 === 1) continue; /* 断掉的刺：断口在 kinghead.js 做 */ const t = 0.12 + (0.74 * j) / (n - 1), p = cv.getPoint(t).toArray(), l = (big ? 0.40 : 0.20) * (0.45 + 0.55 * sin(PI * (0.15 + 0.8 * t))); spike([p[0] - o.x * r * 0.22, p[1], p[2] - o.z * r * 0.22], [-o.x, -0.45, -o.z], l + r * 0.2, l * 0.13, 10, B0 + 1, [0, -0.05, 0], 6); }
    for (let j = 0, n = lo ? 5 : big ? 16 : 10; j < n; j++) { const q = rnd() * TAU, p = m3(k, a, mix(0.72, 0.97, rnd())); spike(p, [cos(q), -0.55, sin(q)], r * mix(1.2, 2.4, rnd()), 0.010, 11, B0 + 1, [0, -0.05, 0], 4); }   // 脚踝的毛（浮在水面上靠它）
    if (GROSS.legs) { const cf = new THREE.CatmullRomCurve3([h, m3(h, k, 0.30).map((x, n) => x + [0, 0.24, 0][n] * (big ? 1 : 0.7)), m3(h, k, 0.72).map((x, n) => x + [0, 0.16, 0][n] * (big ? 1 : 0.7)), k].map((p) => V(...p)), false, 'centripetal'); for (let j = 0, n = lo ? 10 : big ? 74 : 44; j < n; j++) { const up2 = j % 5 < 2, t = up2 ? mix(0.15, 0.95, rnd()) : mix(0.10, 0.97, rnd() ** 0.8), c = (up2 ? cf : cv).getPoint(t), q = rnd() * TAU, cl = Math.round(q * 1.6) / 1.6, l = r * mix(1.1, 2.9, rnd() ** 1.6) * (big ? 0.8 : 1), y = up2 ? -0.35 - rnd() * 0.5 : -0.75; hair([c.x, c.y, c.z], [cos(mix(q, cl, 0.8)), y, sin(mix(q, cl, 0.8))], l + r * 0.4, 0.009, 11, up2 ? B0 : B0 + 1, [0, -0.35 * l, 0]); } }   // 湿湿黏成一撮一撮的毛
    // 脚掌：手背＋长指（两个指节、弯着、尖爪点地）
    const pal = m3(a, [f[0], 0.20, f[2]], big ? 0.42 : 0.5); tube([a, m3(a, pal, 0.6), pal], (t) => r * mix(0.72, big ? 0.90 : 0.70, t), 8, 12, 12, { b: B0 + 2, up, flat: 0.8, wave: rib }); blob(pal, [r * 0.86, r * 0.62, r * 0.86], 6, { b: B0 + 2, nu: 8, nv: 12 });
    const yaw = Math.atan2(f[0] - a[0], f[2] - a[2]), fl = big ? 0.98 : 0.46; for (const [fj, [da, l]] of (big ? FINGER : [[-34, 0.92], [4, 1], [40, 0.88], [172, 0.6]]).entries()) { const f1 = FGB + (sd > 0 ? 0 : 10) + fj * 2, q = yaw + da * D, x = sin(q), z = cos(q), L = fl * l, rr = r * (big ? 0.30 : 0.34), bf = B0 + 3, pt = (d, y) => [pal[0] + x * L * d, y, pal[2] + z * L * d];
      tube([pt(0.05, pal[1]), pt(0.34, pal[1] + L * 0.20), pt(0.66, pal[1] + L * 0.05), pt(0.90, pal[1] * 0.35)], (t) => rr * (0.80 + 0.36 * hump(t, 0.36, 0.09) + 0.30 * hump(t, 0.70, 0.08) - 0.30 * t), 20, 9, 12, { b: big ? (t) => (t < 0.40 ? [B0 + 2, f1, ss(0.02, 0.22, t)] : [f1, f1 + 1, ss(0.46, 0.68, t)]) : (t) => [B0 + 2, bf, ss(0.05, 0.3, t)], up, s: (t) => t });
      tube([pt(0.88, pal[1] * 0.40), pt(1.00, pal[1] * 0.34), pt(1.12, pal[1] * 0.12), pt(1.17, 0.0)], (t) => rr * 0.66 * (1 - t) ** 0.65 + 0.002, 9, 8, 10, { b: big ? f1 + 1 : bf, up }); }
  }));

  // 脊椎：一节一节的，串着卵；每节几只弯钩把卵托住
  const tz = (t) => mix(-0.75, TAIL.z - TAIL.n * TAIL.L, t), LEN = tz(0) - tz(1);
  tube([[0, TAIL.y, tz(0)], [0, TAIL.y, tz(0.34)], [0, TAIL.y, tz(0.67)], [0, TAIL.y, tz(1)]], (t) => mix(0.15, 0.045, t) * (0.72 + 0.55 * abs(cos((t * LEN * PI) / 0.31)) ** 3), lo ? 80 : 160, 8, 12, { b: (t, C) => tailB(C.z), s: (t) => (t * LEN) / 0.31 % 1, ao: () => 0.75 });
  for (let i = 0; i < (lo ? 14 : 30); i++) { const s = 0.5 + (i / 30) * 8.9 * (lo ? 30 / 14 : 1), z = S0 - s, a = i * 2.4, R = CR(s / ORB_END) * 1.04, b = tailB(z), X = cos(a), Y = sin(a); tube([[X * 0.05, TAIL.y + Y * 0.05, z], [X * R * 0.62 - Y * R * 0.25, TAIL.y + Y * R * 0.62 + X * R * 0.25, z + 0.06], [X * R * 1.02, TAIL.y + Y * R * 1.02, z - 0.02], [X * R * 0.90 + Y * R * 0.55, TAIL.y + Y * R * 0.90 - X * R * 0.55, z - 0.12]], (t) => 0.030 * (1 - 0.78 * t) * (0.7 + 0.5 * R), 14, 6, 10, { b, s: (t) => 0.2 + 0.8 * t }); }
  // 尾鳃：一圈圈往外张的毛刺（越中间越长），最后是尾刺和两只弯夹
  { const z0 = S0 - ORB_END + 0.35, z1 = TAIL.z - TAIL.n * TAIL.L + 0.10, nR = lo ? 14 : 38, nB = lo ? 5 : 8; for (let i = 0; i < nR; i++) { const t = i / (nR - 1), z = mix(z0, z1, t), l0 = 0.20 + 0.66 * sin(PI * min(1, 0.12 + 0.86 * t)) ** 0.8, b = tailB(z); for (let j = 0; j < nB; j++) { const a = ((j + (i % 2) * 0.5) / nB) * TAU + rnd() * 0.25, l = l0 * mix(0.82, 1.12, rnd()); spike([cos(a) * 0.03, TAIL.y + sin(a) * 0.03, z], [cos(a), sin(a), -0.62], l, 0.017, 11, b, [cos(a) * -0.02, sin(a) * -0.02, -0.16 * l], 4); } }
    const e = TAIL.z - TAIL.n * TAIL.L + 0.12, b = 4 + TAIL.n; tube([[0, TAIL.y, e + 0.1], [0, TAIL.y + 0.02, e - 0.30], [0, TAIL.y - 0.05, e - 0.75], [0, TAIL.y - 0.22, e - 1.15]], (t) => 0.062 * (1 - t) ** 0.7 + 0.001, 16, 10, 10, { b });
    both(() => tube([[0.03, TAIL.y, e + 0.05], [0.24, TAIL.y + 0.02, e - 0.22], [0.30, TAIL.y, e - 0.56], [0.10, TAIL.y - 0.04, e - 0.86]], (t) => 0.056 * (1 - t) ** 0.6 * (0.8 + 0.4 * sin(t * PI)) + 0.001, 14, 9, 10, { b, flat: 0.7 })); }
  return done();
}

// ───────── 翅膀 ─────────
const HINGE = [[0.34, 2.80, -0.14], [0.30, 2.75, -0.78]], WS = [10.3, 8.5];   // WS＝前翅、后翅多长（王自己的小尺寸，放进房间再乘 3）
const chord = (u, hd) => { const t = u > 0.70 ? sqrt(max(0, 1 - ((u - 0.70) / 0.30) ** 2)) : 1; return (hd ? 0.30 + 3.50 * ss(0.0, 0.58, u) : 0.28 + 3.70 * ss(0.02, 0.68, u)) * (0.02 + 0.98 * t); };
export function kingWings(lo = false) {
  const nu = lo ? 26 : 60, nv = lo ? 8 : 16, P = [], W = [], I = []; for (const hd of [1, 0]) for (const sd of [1, -1]) { const b = P.length / 3; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const u = 1 - (1 - i / nu) ** 1.6; P.push(HINGE[hd][0] * sd, HINGE[hd][1], HINGE[hd][2]); W.push(u, j / nv, chord(u, hd), hd * 2 + (sd > 0 ? 0 : 1)); } for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = b + i * (nv + 1) + j; I.push(a, a + nv + 1, a + 1, a + 1, a + nv + 1, a + nv + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aW', new THREE.Float32BufferAttribute(W, 4)); g.setIndex(I); return g;
}
// 翅脉先画成一张图（只算一次）：红＝网格、绿＝从根部散开的细丝、蓝＝每一格深浅、透明＝主脉
function veinData(lo, hd = 0) {
  const w = lo ? 512 : 1024, h = lo ? 256 : 512, d = new Uint8Array(w * h * 4), H = (x, y) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; }, n1 = (x, y) => { const i = floor(x), j = floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), q = b * b * (3 - 2 * b); return mix(mix(H(i, j), H(i + 1, j), u), mix(H(i, j + 1), H(i + 1, j + 1), u), q); };
  const EN = [[0.02, 0.98], [0.16, 1.0], [0.33, 0.97], [0.52, 0.93], [0.72, 0.84], [0.90, 0.70], [1.0, 0.50]];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = (x + 0.5) / w, v = (y + 0.5) / h, C = chord(u, hd), X = u * WS[hd], Z = (v - 0.3) * C, f = mix(1.8, 3.3, ss(0.15, 0.85, u)) * mix(1, 1.35, ss(0.25, 0.02, min(v, 1 - v))), px = X * mix(1.2, 3.1, ss(0.1, 0.8, u)) * 0.9, py = Z * f * 1.15 + n1(X * 1.7, Z * 1.7) * 0.8, i = floor(px), j = floor(py); let a = 9, b = 9, id = 0;
    for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const cx = i + p + 0.15 + 0.7 * H(i + p, j + q), cy = j + q + 0.15 + 0.7 * H(i + p + 91, j + q + 17), e = hypot(px - cx, py - cy); if (e < a) { b = a; a = e; id = H(i + p + 5, j + q + 3); } else if (e < b) b = e; }
    let mv = 0; for (const [e, ue] of EN) { const c = mix(0.30, e, ss(0, ue, u) ** 1.25), t = abs(v - c) * C; mv = max(mv, ss(0.050 * (1 - 0.65 * u), 0.012 * (1 - 0.5 * u), t) * ss(ue + 0.02, ue - 0.12, u)); } mv = max(mv, ss(0.05, 0.02, v * C) * ss(1, 0.9, u));
    const fan = (v - 0.3) / (0.22 + u * 0.8), fb = 0.62 * n1(fan * 13 + 40, u * 2.2) + 0.38 * n1(fan * 34 + 90, u * 4), k = (y * w + x) * 4; d[k] = 255 * ss(0.10, 0.015, b - a); d[k + 1] = 255 * clamp(fb); d[k + 2] = 255 * id; d[k + 3] = 255 * mv;
  }
  return { d, w, h };
}
function veinTex({ d, w, h }) { const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true; return t; }
// 全部形状和贴图的数字（没有材质）：可以在另外一条线算（geow.js 的 king），主程式拿到再做成王
//   电脑版多算一套面少的（身体、卵、黏肉）：只给水里的倒影用——水会晃、又只画一半大小，看不出来，一格少 19 万个三角形
export function kingData(lo = false) { if (NEWKING) return { n: 0, skin: [skinData(SHAPE, REST, { lo }), skinData(SHAPE2, REST, { lo })] };   /* 两种样子各一份（kingform.js） */ const L = eggs(lo); const C = { ...GC(), eggs: L }, far = () => { const l = eggs(true); return { egg2: (GROSS.eggs ? eggGeometryG : eggGeometry)(L, true), body1: kingGeometry(true), egg1: (GROSS.eggs ? eggGeometryG : eggGeometry)(l, true), gore1: goreGeometry(true, { ...GC(), eggs: l }) }; }; return { n: L.length, body: kingGeometry(lo), egg: (GROSS.eggs ? eggGeometryG : eggGeometry)(L, lo), gore: goreGeometry(lo, C), slime: slimeGeometry(lo, C), glow: glowGeometry(), halo: haloGeometry(L), wing: kingWings(lo), vein: veinData(lo), ...(lo ? {} : far()) }; }

// ───────── 光：石窟里的光，全部自己算 ─────────
export const KING_LIGHT = /* glsl */`
uniform vec4 uKD[2]; uniform vec3 uKC[6]; uniform vec4 uKF, uKH; uniform float uKK; float kFM = 0.15;   // uKH：打在脸上的灯（位置、多亮）；uKD：0 背后高处的洞光、1 前面的弱光（方向、强度）；uKC：0 背光 1 前光 2 上面 3 四周的雾 4 水面反上来的夜光 5 雾；uKF：雾多浓、贴地多厚、水面高度、时间
vec3 kEnv(vec3 d, float r) {   // 反射里看到的石窟：四周是雾、头顶后面一个亮洞、脚下是发光的水、一条条直的湿岩壁
  float y = d.y, a = atan(d.z, d.x), k = 1.0 - 0.8 * r; vec3 c = mix(uKC[3], uKC[2], smoothstep(-0.05, 0.75, y)); c = mix(c, uKC[4], smoothstep(0.02, -0.40, y));
  c *= 1.0 + 0.55 * k * sin(a * 19.0 + 2.0 * sin(a * 5.0 + y * 2.0)) * smoothstep(0.65, 0.05, abs(y - 0.1)); float h = max(dot(d, uKD[0].xyz), 0.0); c += uKC[0] * uKD[0].w * (pow(h, mix(300.0, 7.0, r)) * mix(2.0, 0.10, r) + 0.045 * pow(h, 5.0));
  h = max(dot(d, uKD[1].xyz), 0.0); c += uKC[1] * uKD[1].w * pow(h, mix(120.0, 5.0, r)) * mix(0.9, 0.08, r); return c; }
#ifdef KROOM
// 身体（bossroom.js 填的几颗看不见的球）挡住的阳光：自己就在球里面的那颗不算，不然整个身体都变黑
float kLs = 1.0;   // 放招的灯照不照得到这一点（自己的爪子、翅膀也会挡）
float kShade(vec3 P) { float s = 1.0; if (uS0[3].x > 0.0) s = lum3(kingSun(P)); else for (int i = 0; i < 6; i++) { float R = uLS[i].w; if (R <= 0.0) continue; vec3 q = uLS[i].xyz - P; float d = length(q), t = -dot(q, uLK); if (t <= 0.0 || d < R * 1.02) continue; s *= mix(1.0, smoothstep(0.55, 1.15, length(q + uLK * t) / R), 0.85 * smoothstep(1.02, 1.5, d / R)); } return s; }
vec3 kLit(vec3 P, vec3 N, vec3 V, vec3 alb, float R, float F0, float ao) {
  gSky = kingSky(P); gSun = kingSun(P); float nv = clamp(dot(N, V), 0.02, 1.0), a = max(R * R, 0.02), a2 = a * a, sh = kShade(P); gSun /= uS0[3].x > 0.0 ? max(sh, 0.05) : 1.0; vec4 La = lairAir(P); vec3 sun = lairSun(P) * 0.7, o = alb * (lairLit0(P, N, sh, 1.0) + giLit(P, N) * uGI.w) * ao * 0.80;
  for (int i = 0; i < 2; i++) { vec3 L = i == 0 ? -uLK : normalize(uLH.xyz - P), H = normalize(L + V); float nl = max(dot(N, L), 0.0), nh = max(dot(N, H), 0.0), vh = max(dot(V, H), 0.0), F = F0 + (1.0 - F0) * pow(1.0 - vh, 5.0), q = nh * nh * (a2 - 1.0) + 1.0, g = 0.25 / max(mix(nv * nl, 1.0, 0.12 + 0.5 * a), 1e-3); o += lairLit0(P, L, i == 0 ? sh : 0.0, 1.0) * (i == 0 ? 0.42 : 0.9) * min(F * a2 / (3.1416 * q * q) * g, 12.0) * nl * 3.0 * mix(ao, 1.0, 0.3); }
  { vec3 L = vec3(-0.170, 0.262, 0.950), H = normalize(L + V); float nl = max(dot(N, L), 0.0), w = max(dot(N, L) * 0.8 + 0.2, 0.0), nh = max(dot(N, H), 0.0), F = F0 + (1.0 - F0) * pow(1.0 - max(dot(V, H), 0.0), 5.0), q = nh * nh * (a2 - 1.0) + 1.0, g = 0.25 / max(mix(nv * nl, 1.0, 0.12 + 0.5 * a), 1e-3); o += vec3(0.17, 0.205, 0.215) * uLT.w * uKK * (alb * w * w + min(F * a2 / (3.1416 * q * q) * g, 8.0) * nl) * ao; }   // 正面很弱的补光：不然脸全黑
  { vec3 L = uKH.xyz - P; float d2 = dot(L, L), at = kFM * uKH.w * exp(-d2 / 95.0); if (at > 0.003) { L /= sqrt(d2); vec3 H = normalize(L + V); float nl = dot(N, L), w = clamp((nl + 0.30) / 1.30, 0.0, 1.0), nh = max(dot(N, H), 0.0), F = F0 + (1.0 - F0) * pow(1.0 - max(dot(V, H), 0.0), 5.0), q = nh * nh * (a2 - 1.0) + 1.0, g = 0.25 / max(mix(nv * max(nl, 0.0), 1.0, 0.12 + 0.5 * a), 1e-3); o += vec3(1.0, 0.94, 0.84) * at * (alb * w * w + min(F * a2 / (3.1416 * q * q) * g, 5.0) * max(nl, 0.0)) * ao; } }   // 面光（2026-12-25）：跟着头走，照不到翅膀和尾巴
  vec3 B = normalize(vec3(-0.56, 0.36, -0.74)); o += (vec3(0.20, 0.33, 0.39) * uLT.w + sun * (0.9 * sh)) * pow(1.0 - nv, 3.2) * smoothstep(-0.45, 0.5, dot(N, B)) * mix(ao, 1.0, 0.5);   // 背光勾出来的一圈亮边
  float F = F0 + (max(1.0 - R, F0) - F0) * pow(1.0 - nv, 5.0); return o + kEnv(reflect(-V, N), R) * F * mix(ao, 1.0, 0.2) * 0.75; }
vec3 kFog(vec3 c, vec3 P) { return lairFog(min(max(c, vec3(0.0)), vec3(2.4)), P, cameraPosition); }   // 反光封顶：不然远看只剩一个超亮的点，会糊成一颗白球
vec3 lairAmb() { return (uKC[3] * 1.5 + uKC[1] * 0.16) * uLT.w; }
#else
vec3 lairAmb() { return uKC[3] * 1.1 + uKC[0] * uKD[0].w * 0.10; }
vec3 kLit(vec3 P, vec3 N, vec3 V, vec3 alb, float R, float F0, float ao) {
  float nv = clamp(dot(N, V), 0.02, 1.0), a = max(R * R, 0.02), a2 = a * a; vec3 o = vec3(0.0);
  for (int i = 0; i < 2; i++) { vec3 L = uKD[i].xyz, H = normalize(L + V); float nl = dot(N, L), w = clamp((nl + 0.15) / 1.15, 0.0, 1.0), nh = max(dot(N, H), 0.0), vh = max(dot(V, H), 0.0), F = F0 + (1.0 - F0) * pow(1.0 - vh, 5.0), q = nh * nh * (a2 - 1.0) + 1.0, g = 0.25 / max(mix(nv * max(nl, 0.0), 1.0, 0.12 + 0.5 * a), 1e-3); o += uKC[i] * uKD[i].w * (alb * w * w + min(F * a2 / (3.1416 * q * q) * g, 14.0) * max(nl, 0.0)) * mix(ao, 1.0, 0.3); }
  vec3 ir = mix(mix(uKC[3], uKC[2], smoothstep(0.0, 1.0, N.y)), uKC[4], smoothstep(0.15, -0.85, N.y)) + uKC[4] * exp(-max(P.y - uKF.z, 0.0) * 0.55) * (0.55 - 0.45 * N.y) * 1.4; o += alb * ir * ao;
  o += uKC[0] * uKD[0].w * 0.34 * pow(1.0 - nv, 3.5) * smoothstep(-0.35, 0.55, dot(N, uKD[0].xyz)) * mix(ao, 1.0, 0.5); float F = F0 + (max(1.0 - R, F0) - F0) * pow(1.0 - nv, 5.0); return o + kEnv(reflect(-V, N), R) * F * mix(ao, 1.0, 0.2); }
vec3 kFog(vec3 c, vec3 P) { vec3 d = P - cameraPosition; float L = length(d), h = exp(-max(P.y - uKF.z, 0.0) / uKF.y), f = 1.0 - exp(-max(L - 3.0, 0.0) * uKF.x * (1.0 + 2.2 * h)), s = pow(max(dot(d / L, uKD[0].xyz), 0.0), 5.0); return mix(c, uKC[5] * (0.75 + 0.5 * h) + uKC[0] * uKD[0].w * 0.045 * s, f); }
#endif

// 甲壳变色（2026-12-26；虚幻引擎叫 Substrate）：真的甲虫壳是几十层很薄的膜叠起来，只反射一种颜色的光——正面看是绿的，斜着看变蓝、再斜变紫；最外面还盖着一层水，映得出墙上那一圈灯和高窗
//   uKM：变色多强、水膜多亮
#ifdef KROOM
uniform vec4 uKM;
vec3 kBand(float w) { float x = clamp((w - 400.0) / 300.0, 0.0, 1.0); vec3 a = vec3(3.54585, 2.93225, 2.41594) * (x - vec3(0.69549, 0.49228, 0.27700)), b = vec3(3.90307, 3.21183, 3.96587) * (x - vec3(0.11749, 0.86755, 0.66078)); vec3 c = clamp(1.0 - a * a - vec3(0.02313, 0.15225, 0.52608), 0.0, 1.0) + clamp(1.0 - b * b - vec3(0.84897, 0.88445, 0.73949), 0.0, 1.0); return c / max(max(c.r, max(c.g, c.b)), 0.30); }   // 波长几奈米 → 看起来什么颜色
vec3 kRoom(vec3 P, vec3 d, float r) {   // 往 d 看过去是大殿的哪里：雾和墙（kEnv）＋墙柱上那一圈灯＋左后方七间高窗。r＝表面多粗（越粗越糊）
  vec3 c = kEnv(d, r); float a = max(dot(d.xz, d.xz), 1e-4), b = dot(P.xz, d.xz), t = (-b + sqrt(max(b * b - a * (dot(P.xz, P.xz) - 20022.0), 0.0))) / a; vec3 Q = P + d * t; float an = atan(Q.x, Q.z) * 3.8197186, x = (fract(an) - 0.5) * 37.0, y = Q.y - 15.5, s = 1.1 + r * r * t * 1.7;
  c += uLG[2] * (lairOn(abs(an) * 0.6676 + 0.6) * min(2.6, 9.0 / (s * s)) * exp(-(x * x + y * y) / (s * s)));
  float w = an < 0.0 ? an + 24.0 : an, e = 0.10 + r * 1.2, k = smoothstep(12.5 - e, 12.5 + e, w) * smoothstep(19.5 + e, 19.5 - e, w) * smoothstep(24.0 - 9.0 * r, 30.0 + 9.0 * r, Q.y) * smoothstep(66.0 + 9.0 * r, 58.0 - 9.0 * r, Q.y), g = abs(abs(fract(w + 0.5) - 0.5) * 39.0 - 4.6); return c + uLG[0] * (uLT.y * 0.30 * k * mix(smoothstep(3.6 + 6.0 * r, 2.6, g), 0.45, smoothstep(0.05, 0.35, r))); }
vec3 kOne(vec3 N, vec3 V, vec3 L, vec3 E, float a, float a2, float nv) { vec3 H = normalize(L + V); float nl = max(dot(N, L), 0.0), nh = max(dot(N, H), 0.0), q = nh * nh * (a2 - 1.0) + 1.0; return E * (min(a2 / (3.1416 * q * q) * 0.25 / max(mix(nv * nl, 1.0, 0.12 + 0.5 * a), 1e-3), 60.0) * nl); }   // 一盏灯的反光
vec3 kShine(vec3 P, vec3 N, vec3 V, float R, float sh) {   // 各种灯在表面上的反光（还没乘颜色）：阳光、天窗、正面的弱光、脸上的灯、放招的光（不写成圈圈：显卡编得快很多）
  float a = max(R * R, 0.006), a2 = a * a, nv = clamp(dot(N, V), 0.02, 1.0); vec4 La = clamp(lairAir(P), 0.0, 1.0); vec3 o = kOne(N, V, -uLK, lairSun(P) * (0.85 * sh), a, a2, nv) + kOne(N, V, normalize(uLH.xyz - P), uLG[1] * gSky * (uLT.w * pow(La.g, uLX.y) * uLW.y * 2.9), a, a2, nv) + kOne(N, V, vec3(-0.170, 0.262, 0.950), vec3(0.17, 0.205, 0.215) * uLT.w * uKK, a, a2, nv);
  vec3 L = uKH.xyz - P; float d2 = dot(L, L); o += kOne(N, V, L / (sqrt(d2) + 1e-3), vec3(1.0, 0.94, 0.84) * (kFM * uKH.w * exp(-d2 / 95.0)), a, a2, nv);
  if (uGI.x > 0.0) { L = uGL[0].xyz - P; float q = dot(L, L), l = sqrt(q) + 0.01; o += kOne(N, V, L / l, uGC[0] * (giSweep(l) * giAir(P).a * uGI.w * kLs / (1.0 + q / (uGL[0].w * uGL[0].w))), a, a2, nv); }
  return o; }
#endif
vec3 gTone(vec3 c) { float m = max(c.r, max(c.g, c.b)); return m < 0.20 ? c : c * ((0.20 + 0.42 * (1.0 - exp((0.20 - m) / 0.42))) / m); }   // 恶心版的颜色浅，照到光柱会爆成一片白：亮的压下来
`;
const SKIN_V = /* glsl */`
#include <common>
#include <skinning_pars_vertex>
`;
const OUT = ['#include <tonemapping_fragment>', '#include <colorspace_fragment>'].join(NL), SC = 1 / 2.4;   // SC＝甲壳花纹放大几倍（王比较大，颗粒跟着粗一点）

const bodyV = SKIN_V + /* glsl */`
attribute vec4 aBug; varying vec4 vBug; varying vec3 vBP, vP, vN; uniform vec4 uKF;
${GBR}
void main() {
  #include <skinbase_vertex>
  #include <beginnormal_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  ${GROSS.twitch ? 'transformed = gBr(transformed);' : ''}
  #include <skinning_vertex>
  vBug = aBug; vBP = position * ${SC.toFixed(5)}; vec4 w = modelMatrix * vec4(transformed, 1.0); vP = w.xyz; vN = mat3(modelMatrix) * objectNormal; gl_Position = projectionMatrix * viewMatrix * w; }`;
const KCOL = BODY_COLOR.replace('bC = mix(bC, gr, bGr);', 'bC = mix(bC, gr * 0.52, bGr);').replace('else if (bk == 6)', /* glsl */`else if (bk == 10) { float st = bgN(vec3(bt * 34.0, bs * 5.0, 3.0)); bC = mix(uBc[3] * 1.3, uBc[0] * 0.8, 0.5 * st); bC = mix(bC, uBc[4] * 0.42, bgS(0.55, 1.0, bs + 0.25 * (st - 0.5))); bR = 0.26 + 0.12 * st; bIr = 0.0; bCc = 0.6; }
  else if (bk == 11) { bC = mix(uBc[3] * 1.6, uBc[2] * 0.55, bgS(0.1, 0.9, bs)); bR = 0.42; bIr = 0.0; bCc = 0.3; bEm = 0.20 * bgS(0.45, 1.0, bs); }
  else if (bk == 12) { float md = 1.0 - bgS(0.004, 0.016, bpx), wv = bgN(bp * 7.0), fi = bgN(vec3(bt * 24.0 + 2.2 * wv, bs * 4.5, 7.0)), pit = bgS(0.58, 0.80, bgN(bp * 27.0 + 2.0)), cr = bgS(0.055, 0.0, abs(bgN(bp * vec3(8.0, 5.0, 8.0) + 11.0) - 0.5)) * bgS(0.35, 0.6, bgN(bp * 5.0 + 21.0)), kk = bgS(0.25, 0.90, bao * 0.46 + 0.42 * fi + 0.20 * n1 + 0.08 * cos(bt * 18.85 + 0.8));
    bC = mix(uBc[0] * 0.62, mix(uBc[2], uBc[1], 0.30) * 0.50, kk) * (0.72 + 0.42 * bgN(bp * 44.0)); bC = mix(bC, uBc[3] * 1.4, 0.40 * bgS(0.56, 0.78, bgN(bp * vec3(10.0) + 3.0))); bC *= 1.0 - md * (0.22 * pit + 0.26 * cr); bao *= 1.0 - md * (0.22 * pit + 0.24 * cr + 0.30 * bgS(0.55, 0.15, fi)); bC *= vec3(0.92, 1.02, 0.88); bR = 0.50 - 0.16 * fi + 0.14 * pit; bIr = 0.10; bCc = 0.4; bLm = md * (0.0052 * fi - 0.0034 * pit - 0.0046 * cr); }
  ` + HEAD_COLOR + `else if (bk == 6)`);
const NRM = GROSS.skin ? NL + '{ vec3 a = dFdx(vP), b = dFdy(vP), R1 = cross(b, normal), R2 = cross(normal, a); float d = dot(a, R1) * faceDirection; vec3 g = (dFdx(bHt) * R1 + dFdy(bHt) * R2) * sign(d) / max(abs(d), 1e-12); g /= 1.0 + 0.85 * length(g); normal = normalize(normal - g); }' : BODY_NORMAL.split('21.0').join('44.0');
const bodyF = /* glsl */`
#include <common>
varying vec3 vP, vN; uniform vec4 uKG;   // uKG：整只多亮、眼睛多亮、多湿、受伤闪白
#define uMirK (cameraPosition.y < 0.0 ? 1.0 : 0.0)
` + BODY_GLSL + KING_LIGHT + /* glsl */`
void main() {
  vec3 vViewPosition = cameraPosition - vP, V = normalize(vViewPosition); float faceDirection = gl_FrontFacing ? 1.0 : -1.0; vec3 normal = normalize(vN) * faceDirection; vec4 diffuseColor = vec4(1.0); float roughnessFactor = 0.5, bLm = 0.0;
` + (GROSS.skin ? GROSS_COLOR(GROSS) : KCOL + NL + 'float gwet = 1.0;') + /* glsl */`
  float eyeR = 0.09; if (bk == 10) bHt += 0.0012 * bgN(vec3(vBug.z * 26.0, vBug.y * 4.0, 7.0)) * bfine; bHt += bLm; bHt *= ${(1 / SC).toFixed(3)}; roughnessFactor = bR;
` + NRM + HEAD_EYE + (GROSS.eyes ? GROSS_EYE : '') + /* glsl */`
  float wet = (bk == 14 ? 0.0 : ${GROSS.skin ? '' : 'bk == 13 || bk == 19 ? 0.35 * uKG.z : '}uKG.z) * gwet * smoothstep(${GROSS.skin ? '0.36, 0.60' : '0.42, 0.72'}, bgN(bp * vec3(16.0, 3.5, 16.0) + 4.0)), R = bk == 14 ? eyeR : clamp(mix(bR, bR * 0.42, wet), 0.10, 0.9), ao = clamp(bao, 0.0, 1.0); { vec3 dn = fwidth(normal); R = sqrt(R * R + min(0.30 * dot(dn, dn), 0.25)); }
  kFM = bk > 12 && bk < 20 ? 1.0 : 0.15; vec3 c = kLit(vP, normal, V, diffuseColor.rgb * mix(1.0, 0.72, wet), R, bk == 14 ? 0.06 : ${GROSS.skin ? '' : 'bk == 13 || bk == 19 ? 0.13 : '}mix(0.04, ${GROSS.skin ? '0.095' : '0.075'}, wet), ao)${GROSS.skin ? '' : ' * (bk == 13 || bk == 19 ? vec3(0.96, 1.05, 0.90) : vec3(1.0))'} + eyeAdd;
#ifndef KROOM
  { float nv = clamp(dot(normal, V), 0.0, 1.0); vec3 film = 0.5 + 0.5 * cos(6.2832 * (vec3(0.0, 0.33, 0.67) + 1.5 * nv + 0.6 * bgN(bp * 4.0))); c += film * bIr * pow(1.0 - nv, 2.0) * (uKC[0] * uKD[0].w * 0.02 + uKC[3] * 0.25) * ao; }   // 甲壳上淡淡的彩光
#else
  if (bk != 14 && uMirK < 0.5) {   // 变色的壳＋水膜（倒影里的王不用算这么细）；腿（12）只有边缘一圈珍珠光；vio＝越斜越亮，蓝紫才看得到
    vec3 N1 = normalize(vN) * faceDirection, N2 = normalize(mix(normal, N1, 0.70)); float nv = clamp(dot(normal, V), 0.0, 1.0), n2v = clamp(dot(N2, V), 0.0, 1.0), sh = kShade(vP), big = bgN(bp * 2.6 + 17.0), fin = bgN(bp * 21.0 + 5.0);
    float rim = 1.0 - nv, kI = (bk == 12 ? 0.10 + 0.62 * rim * smoothstep(0.10, 0.75, rim) : clamp(bIr, 0.0, 1.0)) * uKM.x * (0.72 + 0.56 * fin), lam = (520.0 + 74.0 * big + 16.0 * (fin - 0.5)) * sqrt(1.0 - (1.0 - nv * nv) * 0.385); vec3 tint = kBand(max(lam, 430.0)), R1 = reflect(-V, normal), R2 = reflect(-V, N2);
    if (uGI.x > 0.0) kLs = lum3(kingLamp(vP));
    if (kI > 0.02) { float Rb = clamp(R * 0.9 + 0.08, 0.26, 0.6), F = 0.40 + 0.60 * pow(rim, 4.0), vio = 1.0 + 1.5 * rim * rim; c = c * (1.0 - 0.42 * min(kI, 1.0)) + tint * (kI * vio * ao) * (kRoom(vP, R1, Rb) * F * 1.05 + kShine(vP, normal, V, Rb, sh) * 0.62 + lairAmb() * 0.13); }
    float ct = uKM.y * clamp(bCc, 0.0, 1.0) * (0.50 + 0.50 * smoothstep(0.30, 0.66, bgN(bp * vec3(11.0, 2.6, 11.0) + vec3(0.0, uKF.w * 0.10, 3.0)))) * mix(ao, 1.0, 0.35); if (ct > 0.02) { vec3 dn = fwidth(N2); float Rc = sqrt(0.0110 + min(0.30 * dot(dn, dn), 0.20)), Fc = 0.040 + 0.96 * pow(1.0 - n2v, 5.0); c = c * (1.0 - Fc * ct) + (kRoom(vP, R2, Rc) * Fc + kShine(vP, N2, V, Rc, sh) * 0.052) * ct; } }
  else if (bk != 14) { float nv = clamp(dot(normal, V), 0.0, 1.0), k = clamp(bIr, 0.0, 1.0) * min(uKM.x, 1.0) * (bk == 12 ? 0.0 : 0.60); c = mix(c, kBand(max((520.0 + 74.0 * bgN(bp * 2.6 + 17.0)) * sqrt(1.0 - (1.0 - nv * nv) * 0.385), 430.0)) * (dot(c, vec3(0.5)) + 0.02), k); }   // 倒影里的：只换颜色
#endif
  c += mix(uBc[6], uBc[7], 0.35) * bEm * uKG.x; ${GROSS.skin ? 'c = gTone(c);' : ''} c = mix(c, vec3(1.6, 1.8, 2.0), uKG.w); gl_FragColor = vec4(kFog(c, vP), 1.0);
  ${OUT}
}`;

const eggV = SKIN_V + /* glsl */`
attribute vec4 aEgg; attribute vec2 aKind; varying vec3 vP; varying vec4 vC; varying vec2 vK; varying mat3 vM;
void main() {
  #include <skinbase_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  vec3 c = aEgg.xyz; mat3 m = mat3(1.0);
  #ifdef USE_SKINNING
  { vec4 q = bindMatrix * vec4(aEgg.xyz, 1.0); c = (bindMatrixInverse * (boneMatX * q * skinWeight.x + boneMatY * q * skinWeight.y)).xyz; m = mat3(boneMatX) / length(boneMatX[0].xyz); }
  #endif
  vM = m; vC = vec4((modelMatrix * vec4(c, 1.0)).xyz, aEgg.w * length(modelMatrix[0].xyz)); vK = aKind; vec4 w = modelMatrix * vec4(transformed, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
// 卵：玻璃一样的水珠，里面有慢慢转的光雾、一圈圈的漣漪；橘色的里面卷着一只幼虫
const eggF = /* glsl */`
#include <common>
varying vec3 vP; varying vec4 vC; varying vec2 vK; varying mat3 vM; uniform vec4 uKG; uniform vec3 uEg[6];   // uEg：普通的卵三种颜色、橘的两种、边缘的光
float eH(vec3 p) { p = fract(p * 0.3183099 + 0.13); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float eN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(eH(i), eH(i + vec3(1, 0, 0)), f.x), mix(eH(i + vec3(0, 1, 0)), eH(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(eH(i + vec3(0, 0, 1)), eH(i + vec3(1, 0, 1)), f.x), mix(eH(i + vec3(0, 1, 1)), eH(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
` + KING_LIGHT + /* glsl */`
void main() {
  vec3 ro = cameraPosition - vC.xyz, rd = normalize(vP - cameraPosition), q = ro - rd * dot(ro, rd); float r = vC.w, d2 = min(dot(q, q), r * r * 0.9999), h = sqrt(r * r - d2); vec3 N = (q - rd * h) / r, P = vC.xyz + N * r, V = -rd; float nv = clamp(dot(N, V), 0.0, 1.0), t = uKF.w, sd = vK.x, amber = step(0.5, vK.y) * step(vK.y, 1.5), big = step(1.5, vK.y);
  vec3 rr = refract(rd, N, 0.77); float len = -2.0 * dot(N, rr); float an = t * (0.10 + 0.12 * sd) + sd * 40.0, ca = cos(an), sa = sin(an); mat3 rot = mat3(ca, 0.0, -sa, 0.0, 1.0, 0.0, sa, 0.0, ca); vec3 col = vec3(0.0); float tr = 1.0;
  vec3 A = mix(uEg[0], uEg[1], fract(sd * 7.3)), B = mix(uEg[1], uEg[2], fract(sd * 3.7));
  for (int i = 0; i < 5; i++) {   // 看进去：分五层，越里面越暗
    vec3 p = rot * (transpose(vM) * (N + rr * len * (float(i) + 0.5) / 5.0)); float n = eN(p * 2.3 + sd * 31.0 + vec3(0.0, t * 0.10, 0.0)), m = eN(p * 5.2 - sd * 17.0), l = length(p);
    if (amber > 0.5) { float pu = 0.80 + 0.20 * sin(t * 2.1 + sd * 9.0) * sin(t * 1.3), a = atan(p.y, p.x), tp = clamp((a + 2.2) / 4.6, 0.0, 1.0), dn = length(vec2(length(p.xy) - 0.43, p.z)) - mix(0.10, 0.25, tp * tp) * step(abs(a), 2.5) - 0.03 * sin(a * 9.0), bodyD = smoothstep(0.10, -0.05, dn), eye = smoothstep(0.12, 0.03, length(p - vec3(0.10, 0.42, 0.13))) + smoothstep(0.12, 0.03, length(p - vec3(0.10, 0.42, -0.13)));
      col += tr * (mix(uEg[3], uEg[4], n * 0.8 + 0.25 * (1.0 - l)) * (0.35 + 1.1 * (1.0 - l) + 0.5 * m * n) * pu * (1.0 - bodyD) + vec3(1.0, 0.85, 0.5) * eye * 1.5) * 0.36; tr *= 1.0 - 0.80 * bodyD; }
    else { float w = pow(0.5 + 0.5 * sin(length(p - vec3(0.25, 0.1, 0.0)) * (15.0 + 6.0 * sd) - t * 1.6 + sd * 20.0), 10.0) * smoothstep(1.05, 0.5, l), dn = smoothstep(0.46, 0.86, n) * (0.15 + 1.2 * m * m); col += tr * (mix(A, B, m) * dn * 1.9 + B * w * 0.34 + A * 0.025) * 0.34; tr *= 1.0 - 0.30 * dn; }
  }
  col *= uKG.x * (1.0 + 0.45 * big) * mix(0.72, 1.0, amber);
  float F = 0.03 + 0.97 * pow(1.0 - nv, 5.0); vec3 film = 0.5 + 0.5 * cos(6.2832 * (vec3(0.0, 0.33, 0.67) + 1.25 * nv + sd + 0.35 * eN(N * 2.0 + sd * 9.0))), R = kEnv(reflect(rd, N), 0.08);
  vec3 back = kEnv(rr, 0.45) * mix(A, vec3(0.62, 0.66, 0.70), 0.55) * (1.0 - amber * 0.5) * tr * 0.55;   // 后面透过来的一点光
  vec3 c = col + back * (1.0 - F) + R * F * mix(vec3(1.0), film * 1.6, 0.55) + R * 0.05 + mix(uEg[5], uEg[4], amber) * pow(1.0 - nv, 3.0) * mix(vec3(0.5), film, 0.8) * 0.62 * uKG.x;
  { vec3 H = normalize(uKD[1].xyz + V); float sp = dot(N, H); c += uKC[1] * uKD[1].w * (1.0 * smoothstep(0.988, 0.998, sp) + 0.16 * pow(max(sp, 0.0), 60.0)); H = normalize(uKD[0].xyz + V); sp = dot(N, H); c += uKC[0] * uKD[0].w * (0.45 * smoothstep(0.975, 0.998, sp) + 0.10 * pow(max(sp, 0.0), 40.0)); }
  c = mix(c, vec3(1.6, 1.8, 2.0), uKG.w); gl_FragColor = vec4(kFog(c, P), 1.0);
  ${OUT}
}`;

const WING = /* glsl */`
attribute vec4 aW; uniform vec4 uWp[4], uWq[4]; uniform mat4 uWm; varying vec4 vW; varying vec3 vP, vN;   // uWp：举多高、往后收、扭、弯；uWq：拍到哪、拍多大、发亮、没用到
vec3 wAt(float u, float w, float C, int id, float hd) {
  vec4 p = uWp[id], q = uWq[id]; float S = mix(${WS[0].toFixed(2)}, ${WS[1].toFixed(2)}, hd), k = p.w + q.y * 0.9 * sin(q.x - 1.2) + 0.06 * sin(uWq[id].w + u * 2.0), a = k * u, s = abs(k) < 1e-3 ? u : sin(a) / k, c = abs(k) < 1e-3 ? 0.0 : (1.0 - cos(a)) / k;
  float zc = C * (0.30 - w), tw = p.z * (0.3 + 0.7 * u) + q.y * 0.6 * cos(q.x - 0.8 * u), cam = 0.13 * C * sin(3.1416 * w) - C * w * w * (0.20 + 0.10 * sin(uWq[id].w * 1.3 + u * 6.0)) + 0.05 * C * sin(u * 13.0 + w * 5.0) * w; vec3 up = vec3(sin(a), cos(a), 0.0);
  vec3 v = vec3(S * s, -S * c, 0.0) + up * (cam * cos(tw) + zc * sin(tw)) + vec3(0.0, 0.0, zc * cos(tw) - cam * sin(tw)); v.z += 0.30 * u - 1.05 * u * u;
  float b = p.y, e = p.x + q.y * sin(q.x); v = vec3(v.x * cos(b) + v.z * sin(b), v.y, -v.x * sin(b) + v.z * cos(b)); return vec3(v.x * cos(e) - v.y * sin(e), v.x * sin(e) + v.y * cos(e), v.z); }
`;
const wingV = '#include <common>' + NL + WING + /* glsl */`
void main() { int id = int(aW.w + 0.5); float hd = floor(aW.w * 0.5 + 0.01), sd = mod(aW.w + 0.01, 2.0) < 0.5 ? 1.0 : -1.0, u = aW.x, w = aW.y, C = aW.z; vec3 p = wAt(u, w, C, id, hd), pu = wAt(u + 0.01, w, C, id, hd) - p, pw = wAt(u, w + 0.02, C, id, hd) - p, n = normalize(cross(pw, pu)); p.x *= sd; n.x *= sd;
  vec4 q = modelMatrix * uWm * vec4(position + p, 1.0); { float k = q.y - 0.30; if (k < 0.9) q.y = 0.30 + 0.9 * exp((k - 0.9) / 0.9); } vP = q.xyz; vN = mat3(modelMatrix) * mat3(uWm) * n; vW = vec4(u, w, C, hd); gl_Position = projectionMatrix * viewMatrix * q; }`;
const wingF = /* glsl */`
#include <common>
varying vec4 vW; varying vec3 vP, vN; uniform sampler2D tV; uniform vec3 uWk[5]; uniform vec4 uKG, uWe;   // uWk：根部两种蓝、薄膜、翅脉、边缘；uWe：根部多亮、整片多淡、拍快时糊开、水珠
` + KING_LIGHT + /* glsl */`
void main() {
  float u = vW.x, w = vW.y, C = vW.z; vec3 V = normalize(cameraPosition - vP), N = normalize(vN); if (dot(N, V) < 0.0) N = -N; vec4 x = texture2D(tV, vec2(u, w)); float nv = clamp(dot(N, V), 0.0, 1.0), fr = pow(1.0 - nv, 2.5);
  float e = min(min(w, 1.0 - w) * C, (1.0 - u) * 2.2), fib = smoothstep(0.38, 0.92, x.g), rt = smoothstep(0.78, 0.05, u + 0.22 * (x.g - 0.5) + 0.12 * abs(w - 0.32)), out1 = smoothstep(0.18, 0.62, u);   // rt＝靠近根部
  float v = max(x.a, x.r * mix(0.35, 0.85, out1)) * (1.0 - 0.5 * uWe.z);
  vec3 film = 0.5 + 0.5 * cos(6.2832 * (vec3(0.0, 0.33, 0.67) + 0.75 * u + 1.1 * w + 1.4 * fr + 0.15 * x.b)), mem = uWk[2] * (0.75 + 0.5 * x.b), base = mix(mem, uWk[3], v);
  vec3 L = uKD[0].xyz; float thru = pow(max(dot(-V, L), 0.0), 2.0), li = 0.35 + 0.65 * abs(dot(N, L));   // 背后的光透过来：整片亮起来、翅脉更清楚
  vec3 c = base * (uKC[3] * 1.1 + uKC[2] * 0.6 + uKC[4] * 0.5 + uKC[0] * uKD[0].w * li * (0.10 + 0.55 * thru)); c += kEnv(reflect(-V, N), 0.22) * (0.05 + 0.75 * fr) * mix(vec3(1.0), film * 1.7, 0.75);
  vec3 blue = mix(uWk[0], uWk[1], 0.20 + 0.80 * fib * fib + 0.4 * x.a); c = mix(c, c * uWk[0] * 0.8, 0.75 * rt); c += blue * pow(rt, 1.35) * (0.34 + 2.3 * fib * fib + 1.1 * x.a) * uWe.x; c += blue * v * exp(-u * 3.0) * 0.8 * uWe.x;
  float rim = smoothstep(0.16, 0.0, e) * smoothstep(0.12, 0.3, u); c += film * rim * (uKC[0] * uKD[0].w * 0.10 + uKC[3] * 0.8 + 0.05);
  float al = 0.10 + 0.10 * x.b * out1 + 0.42 * fr + v * 0.50 + rim * 0.35 + rt * (0.28 + 0.45 * fib); al = clamp(al, 0.0, 0.94) * uWe.y; c = mix(c, vec3(1.6, 1.8, 2.0), uKG.w * 0.5); gl_FragColor = vec4(kFog(c, vP), al * smoothstep(0.0, 0.012, u));
  ${OUT}
}`;
const haloV = SKIN_V + /* glsl */`
attribute vec4 aHalo; varying vec4 vH; varying vec3 vP; varying float vSl;
void main() {
  #include <skinbase_vertex>
  #include <beginnormal_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  vec4 w = modelMatrix * vec4(transformed, 1.0); vec3 T = normalize(mat3(modelMatrix) * objectNormal), S = cross(T, normalize(cameraPosition - w.xyz)); float sl = length(S); S /= max(sl, 1e-4); w.xyz += S * aHalo.x * aHalo.z * 0.42 * length(modelMatrix[0].xyz); vH = aHalo; vSl = smoothstep(0.04, 0.40, sl); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const haloF = '#include <common>' + NL + 'varying vec4 vH; varying vec3 vP; varying float vSl; uniform vec4 uKG; uniform vec3 uHa;' + NL + KING_LIGHT + /* glsl */`
void main() { float x = vH.x * 0.42, a = vH.y + uKF.w * (0.25 + 0.1 * vH.w), m = 0.35 + 0.65 * smoothstep(-0.5, 0.9, sin(a)), br = 0.85 + 0.15 * sin(uKF.w * 1.7 + vH.w * 2.0); vec3 c = uHa * (2.6 * exp(-x * x * 1100.0) + 0.50 * exp(-x * x * 110.0) + 0.10 * exp(-abs(x) * 9.0)) * m * br * vSl * smoothstep(1.0, 0.75, abs(vH.x)) * uKG.x; float L = length(vP - cameraPosition); gl_FragColor = vec4(c * exp(-L * uKF.x * 0.6), 1.0);
  ${OUT}
}`;
const glowV = SKIN_V + /* glsl */`
attribute vec4 aGlow; varying vec4 vG; varying vec3 vP;
void main() {
  #include <skinbase_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  vec4 v = viewMatrix * modelMatrix * vec4(transformed, 1.0); vP = (modelMatrix * vec4(transformed, 1.0)).xyz; v.xy += aGlow.xy * length(modelMatrix[0].xyz); vG = vec4(aGlow.x == 0.0 ? 0.0 : sign(aGlow.x), sign(aGlow.y), aGlow.zw); gl_Position = projectionMatrix * v; }`;
const glowF = '#include <common>' + NL + 'varying vec4 vG; varying vec3 vP; uniform vec4 uKG; uniform vec3 uEg[6];' + NL + KING_LIGHT + /* glsl */`
void main() { float r = length(vG.xy), k = max(0.0, 1.0 - r); k = k * k * k; vec3 c = ${GROSS.eggs ? 'uEg[5] * 0.16' : 'mix(uEg[0], uEg[1], vG.z)'} * k * vG.w * uKG.x * (0.9 + 0.1 * sin(uKF.w * 1.1 + vG.z * 20.0)); c *= 1.0 - smoothstep(0.05, 0.60, uKX.x); gl_FragColor = vec4(c, 0.0);   /* 透明度给 0：王碎掉时「碎片发光」那段才不会把整张方形的小图加亮 */
  ${OUT}
}`;

// ───────── 恶心版：卵、翅膀 ─────────
const eggGV = SKIN_V + /* glsl */`
attribute vec4 aEgg, aQ; attribute vec2 aKind; uniform vec4 uKF; varying vec3 vP, vN, vQ; varying vec3 vK; varying mat3 vR;
${GBR}
void main() {
  #include <skinbase_vertex>
  #include <beginnormal_vertex>
  #include <skinnormal_vertex>
  float t = uKF.w, sd = aKind.x, sh = pow(0.5 + 0.5 * sin(t * 0.8 + sd * 31.0), 6.0); vec3 c = aEgg.xyz, transformed = gBr(c) + (position - c) * (1.0 + 0.030 * sin(t * (1.6 + sd) + sd * 40.0)) + aEgg.w * (0.018 * sin(t * 13.0 + sd * 90.0) * sh) * vec3(sin(sd * 70.0), cos(sd * 50.0), 0.5);
  mat3 m = mat3(1.0);
  #ifdef USE_SKINNING
  m = mat3(boneMatX) / length(boneMatX[0].xyz);
  #endif
  #include <skinning_vertex>
  float a = sd * 57.0, b = sd * 131.0; mat3 r = mat3(cos(a), 0.0, -sin(a), 0.0, 1.0, 0.0, sin(a), 0.0, cos(a)) * mat3(1.0, 0.0, 0.0, 0.0, cos(b), sin(b), 0.0, -sin(b), cos(b));
  vR = m * r; vQ = transpose(r) * aQ.xyz; vK = vec3(aKind, aQ.w); vec4 w = modelMatrix * vec4(transformed, 1.0); vP = w.xyz; vN = mat3(modelMatrix) * objectNormal; gl_Position = projectionMatrix * viewMatrix * w; }`;
// 胶质的膜（黄绿、尸灰、淤血紫，表面有血丝），里面蜷着一条黑黑的幼虫在扭；cv＝破掉塌进去的地方
const eggGF = /* glsl */`
#include <common>
varying vec3 vP, vN, vQ, vK; varying mat3 vR; uniform vec4 uKG; uniform vec3 uEg[6];
${GN}
` + KING_LIGHT + /* glsl */`
float lv(vec3 p, float sd, float t) { float a = atan(p.y, p.x), w = t * (1.3 + sd) + sd * 40.0, R = 0.44 + 0.050 * a + 0.045 * sin(a * 2.0 + w * 1.3), z = 0.13 * sin(a * 2.0 - w) + 0.05 * a, r = (0.05 + 0.135 * smoothstep(2.8, 1.5, abs(a - 0.2))) * (1.0 + 0.09 * sin(a * 25.0)); return length(vec2(length(p.xy) - R, p.z - z)) - r; }
void main() {
  float t = uKF.w, sd = vK.x, am = step(0.5, vK.y) * step(vK.y, 1.5), cv = vK.z, h = fract(sd * 7.31); vec3 V = normalize(cameraPosition - vP), N = normalize(vN), q = vQ, w3 = vec3(gN(q * 4.4 + sd * 31.0), gN(q * 4.4 + sd * 31.0 + 17.0), gN(q * 4.4 + sd * 31.0 + 41.0)) - 0.5; float f1 = gN(q * 1.7 + sd * 9.0), f2 = gN(q * 12.0 + sd * 70.0);
  N = normalize(N + w3 * 0.42 + (f2 - 0.5) * 0.16 * w3.yzx); float nv = clamp(dot(N, V), 0.0, 1.0); vec3 gel = h < 0.46 ? uEg[0] : h < 0.76 ? uEg[1] : uEg[2]; gel = mix(gel, uEg[0], 0.45 * f1); gel = mix(gel, mix(uEg[3], uEg[4], f1), am);
  vec3 wr = refract(-V, normalize(mix(normalize(vN), N, 0.22)), 0.80), rd = transpose(vR) * wr, p = q; float dm = 1.0, ha = 0.0, has = step(0.20, fract(sd * 3.77)) * (1.0 - cv); for (int i = 0; i < 9; i++) { float d = lv(p, sd, t); if (d < dm) { dm = d; ha = atan(p.y, p.x); } p += rd * max(d * 0.72, 0.06); }
  float mk = gN(q * 1.8 + rd * 1.5 + sd * 11.0 + vec3(0.0, t * 0.07, 0.0)), dk = smoothstep(0.055, -0.010, dm) * has * (0.70 + 0.30 * nv), vn = smoothstep(0.050, 0.0, abs(gN(q * 2.9 + sd * 50.0 + w3 * 0.5) - 0.5)) * smoothstep(0.35, 0.60, gN(q * 1.8 + sd * 19.0)), vf = smoothstep(0.055, 0.0, abs(gN(q * 6.5 + sd * 23.0 + w3 * 0.6) - 0.5));
  vec3 alb = gel * (0.17 + 0.42 * mk); float sg = 0.5 + 0.5 * sin(ha * 25.0); alb = mix(alb, mix(vec3(0.010, 0.007, 0.005), vec3(0.052, 0.030, 0.015), sg), 0.95 * dk); alb = mix(alb, vec3(0.265, 0.245, 0.155), 0.62 * pow(1.0 - nv, 1.6) + 0.07 * smoothstep(0.52, 0.75, f2) * (1.0 - dk)); alb = mix(alb, vec3(0.170, 0.018, 0.020), (0.80 * vn + 0.32 * vf * smoothstep(0.4, 0.7, f1)) * (1.0 - 0.4 * dk));
  alb = mix(alb, mix(vec3(0.060, 0.012, 0.014), vec3(0.330, 0.150, 0.070), f2 * 0.6 + 0.5 * f1), cv);
  vec3 c = kLit(vP, N, V, alb, mix(0.09, 0.19, f2), 0.070, 1.0 - 0.45 * cv);
  c += gel * (kEnv(wr, 0.6) * 1.5 + lairAmb() * 0.9) * (1.0 - dk) * (0.45 + 0.75 * mk) * (1.0 - cv) * (1.0 - 0.75 * vn);   // 后面的光透过胶质
  c += uEg[5] * uKG.x * 0.105 * nv * nv * (1.0 - dk) * (1.0 - cv) * (1.0 - am) * smoothstep(0.55, 0.85, fract(sd * 5.13)) * (0.75 + 0.25 * sin(t * 1.1 + sd * 20.0));   // 里面隐约透出来的冷光
  c = mix(gTone(c), vec3(1.6, 1.8, 2.0), uKG.w); gl_FragColor = vec4(kFog(c, vP), 1.0);
  ${OUT}
}`;
// 翅膀：发黄发褐的膜，一格一格烂掉、边缘撕破，脉络像深色的血管，只剩脉络里一点冷光
// 翅膀的渐变：根部 → 翅尖四个颜色。每一格薄膜深浅差一点（像碎掉的彩色玻璃），破洞边烧焦发黑；阳光从后面照过来会整片透亮
const W2 = ['#4A1290', '#D01C7A', '#FF5A1E', '#FFCF4A'], W3 = ['#0B5A6E', '#0FA86A', '#A4E02C', '#FFE84A'];
//   一种＝{ n 名字, a 颜色（根 → 尖）, b 第二组颜色, m 怎么混：1＝前翅 a 后翅 b、2＝同一片翅膀前缘 a 后缘 b }
export const WING0 = 4;   // 现在用哪一种（下面从 0 数起）
export const WINGC = [{ n: '湖光', a: ['#2A1FD0', '#7A22E6', '#3F7BFF', '#2CF0D4'] }, { n: '夕燒', a: W2 }, { n: '毒綠', a: W3 }, { n: '血墨', a: ['#1A0F30', '#7A0F3A', '#E8182C', '#FF9A5A'] },
  { n: '桃紅→金→青綠', a: ['#7A1690', '#E8287A', '#FF9A28', '#B4E030', '#0FB08E'] }, { n: '青綠→金→桃紅', a: ['#0B6A7E', '#22BC60', '#FFD838', '#FF6A20', '#E0207E'] }, { n: '前翅夕燒、後翅毒綠', a: W2, b: W3, m: 1 }, { n: '前緣夕燒、後緣毒綠', a: W2, b: W3, m: 2 }];
// 翅膀自己换颜色（2026-12-25）：这四种轮流，每 10 秒换到下一种——先停一下，再从翅膀根慢慢流到翅尖
export const WING_RUN = [4, 5, 6, 7], WING_SEC = 10; const WING_FADE = 6;
// 中间色在「亮度、鲜艳、色相」里算（OKLCh），走近的那一边：桃红变青绿会经过橘、金、黄绿，不会变成一团灰
const okl = (c) => { const l = Math.cbrt(0.4122214708 * c.r + 0.5363325363 * c.g + 0.0514459929 * c.b), m = Math.cbrt(0.2119034982 * c.r + 0.6806995451 * c.g + 0.1073969566 * c.b), s = Math.cbrt(0.0883024619 * c.r + 0.2817188376 * c.g + 0.6299787005 * c.b), a = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s, b = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s; return [0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s, hypot(a, b), Math.atan2(b, a)]; };
const unokl = (L, C, h, o) => { const a = C * cos(h), b = C * sin(h), l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3; o.r = max(0, 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s); o.g = max(0, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s); o.b = max(0, -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s); };
const wing5 = (a) => [0, 0.25, 0.5, 0.75, 1].map((t) => { const q = t * (a.length - 1), k = min(a.length - 2, floor(q)); return new THREE.Color(a[k]).lerp(new THREE.Color(a[k + 1]), q - k); });
const wingGF = /* glsl */`
#include <common>
varying vec4 vW; varying vec3 vP, vN; uniform sampler2D tV; uniform vec3 uWg[10]; uniform vec2 uWx; uniform vec4 uKG, uWe;
${GN}
vec3 wS(int o, float g) { g = clamp(g, 0.0, 1.0) * 4.0; int i = int(min(floor(g), 3.0)); return mix(uWg[o + i], uWg[o + i + 1], g - float(i)); }
vec3 wG(float g) { float k = clamp(uWx.x * step(0.5, vW.w) + uWx.y * smoothstep(0.18, 0.72, vW.y), 0.0, 1.0); return mix(wS(0, g), wS(5, g), k); }
` + KING_LIGHT + /* glsl */`
void main() {
  float u = vW.x, w = vW.y, C = vW.z; vec4 x = texture2D(tV, vec2(u, w)); vec3 q = vec3(u * 7.0, w * C * 0.9, vW.w * 9.0 + sign(vP.x) * 3.0); float n1 = gN(q), n2 = gN(q * 3.3 + 5.0), n3 = gN(q * 9.0 + 2.0), te = min((1.0 - w) * C, (1.0 - u) * 2.4), out1 = smoothstep(0.16, 0.50, u);
  float v = max(x.a, x.r * mix(0.45, 0.95, out1)), big = 0.62 * n1 + 0.38 * n2, rot = big + 0.26 * smoothstep(1.0, 0.05, te) * out1 + 0.05 * out1; if (te < (0.34 * n2 * n2 + 0.10 * n3) * out1 * 1.3 && x.a < 0.6) discard;   // 后缘、尖端撕破
  float hole = max(smoothstep(0.700, 0.712, rot), step(0.965 - 0.30 * smoothstep(0.50, 0.70, rot), x.b) * out1) * (1.0 - step(0.42, x.a)) * (rot > 0.745 ? 1.0 : 1.0 - step(0.45, x.r)); if (hole > 0.5) discard; float burn = smoothstep(0.60, 0.70, rot);
  vec3 V = normalize(cameraPosition - vP), N = normalize(vN); if (dot(N, V) < 0.0) N = -N; vec3 N0 = N; N = normalize(N + 0.35 * (vec3(n2, n3, n1) - 0.5)); float nv = clamp(dot(N, V), 0.0, 1.0), fr = pow(1.0 - nv, 2.5), rt = smoothstep(0.62, 0.02, u + 0.2 * (x.g - 0.5)), fib = smoothstep(0.38, 0.92, x.g), sl = smoothstep(0.56, 0.68, gN(vec3(u * 5.0, w * 11.0, 3.0 + vW.w)));
  float gu = u * 1.10 - 0.03 + 0.22 * (w - 0.35) * out1 + 0.08 * (n1 - 0.5) + 0.06 * (x.b - 0.5), vn = clamp(v * 1.05 + 0.35 * rt * fib, 0.0, 1.0), rot2 = smoothstep(0.62, 0.80, n3 * 0.5 + n1 * 0.5);
  vec3 G = wG(gu), Gs = G * G * 0.55 + G * 0.45, mem = Gs * (0.45 + 0.85 * x.b) * (0.75 + 0.50 * n2) * (1.0 - 0.55 * rot2) * mix(1.0, 0.22, burn), al3 = mix(mem, G * 0.018 + 0.003, vn);   // 翅脉几乎全黑，颜色才跳出来
  vec3 c = kLit(vP, N, V, al3 * 0.42, 0.85, 0.012, 1.0) + al3 * (lairAmb() * 1.3 + kEnv(-V, 0.7));
  #ifdef KROOM
  { c += al3 * (lairLit0(vP, dot(N0, uLK) > 0.0 ? -N0 : N0, 1.0, 1.0) + giLit(vP, N) * uGI.w) * 0.55; float fw = pow(max(dot(V, uLK), 0.0), 3.0); c += mem * lairSun(vP) * (fw * 0.9 * (1.0 - vn)); }   // 薄的，光从后面透过来
  #endif
  c += Gs * (0.07 + 0.13 * x.b) * (1.0 - vn) * (1.0 - 0.8 * burn) * uKG.x;   // 自己一点点微光：站在暗处也看得到颜色
  c += wG(gu + 0.22) * (0.55 * smoothstep(0.672, 0.698, rot) * (1.0 - vn)) * uKG.x;   // 破口边缘一圈亮，像还在烧
  c += (0.5 + 0.5 * cos(6.2832 * (vec3(0.0, 0.33, 0.67) + 0.9 * u + 1.1 * w + 1.4 * fr))) * (G * 0.35 + 0.04) * fr * 0.7; { float m = max(c.r, max(c.g, c.b)); if (m > 0.34) c *= (0.34 + 0.36 * (1.0 - exp((0.34 - m) / 0.36))) / m; }
  float al = 0.34 + 0.16 * x.b + 0.10 * n2 + 0.30 * burn + 0.60 * vn + 0.20 * rt + 0.22 * fr; al = clamp(al, 0.0, 0.96) * uWe.y * (1.0 - 0.30 * uWe.z);
  c = mix(c, vec3(1.6, 1.8, 2.0), uKG.w * 0.5); gl_FragColor = vec4(kFog(c, vP), al * smoothstep(0.0, 0.012, u));
  ${OUT}
}`;

// ───────── 拼起来 ─────────
export function kingLight() {   // 预设的石窟光（放进房间时照房间的数字改）
  const C = (...a) => a.map((x) => new THREE.Color(x)); return { uKD: { value: [new THREE.Vector4(...V(0.18, 0.62, -0.76).normalize().toArray(), 3.4), new THREE.Vector4(...V(-0.55, 0.50, 0.67).normalize().toArray(), 0.55)] }, uKC: { value: C('#BFD9E4', '#9FB6D8', '#2A3E48', '#33474E', '#16304A', '#2A3B42') }, uKF: { value: new THREE.Vector4(0.010, 1.6, 0, 0) } };
}
//   room＝{ glsl: LAIR_GLSL, U: lair.U }：照那个房间的光和雾算；不给＝用自己预设的石窟光（单独看王的时候）
export function roomLight() { const C = (...a) => a.map((x) => new THREE.Color(...x)); return { uKD: { value: [new THREE.Vector4(...V(-0.20, 0.30, -0.93).normalize().toArray(), 1), new THREE.Vector4(...V(-0.10, 0.94, -0.31).normalize().toArray(), 1)] }, uKC: { value: C([0.30, 0.50, 0.58], [0.55, 0.80, 0.95], [0.012, 0.018, 0.022], [0.062, 0.108, 0.124], [0.022, 0.050, 0.150], [0.05, 0.09, 0.108]) }, uKF: { value: new THREE.Vector4(0.010, 1.6, 0, 0) } }; }
export function buildKing({ lo = false, geo = null, room = null, light = room ? roomLight() : kingLight(), pal = PALS.lake } = {}) {
  const CRACK = `uniform vec4 uKX; float crackAt(vec3 P) { vec3 q = P * 0.95; vec3 c = floor(q + dot(q, vec3(0.3333))); float h = fract(sin(dot(c, vec3(127.1, 311.7, 74.7))) * 43758.5453); return h * 0.62 + 0.36 * clamp(P.y / 20.0, 0.0, 1.0) + 0.02 - uKX.x; }
uniform vec4 uKS; bool seeAt(vec3 P) { if (uKS.w <= 0.0 || cameraPosition.y < 0.0) return false; vec3 ch = uKS.xyz - cameraPosition, f = P - cameraPosition; float L = length(ch), u = dot(f, ch) / L, d = length(f - ch / L * u), R = uKS.w * (0.40 + 0.60 * clamp(u / L, 0.0, 1.0)), k = smoothstep(R, R * 0.55, d) * smoothstep(L - 0.2, L - 0.85, u) * 0.88; return k > fract(52.9829189 * fract(dot(gl_FragCoord.xy + 5.588238 * mod(floor(uKF.w * 45.0), 64.0), vec2(0.06711056, 0.00583715)))); }`;   // 打王：uKS＝人的胸口、多粗。镜头和人中间那一条，王的身体变成一点一点的（好几格叠起来就是半透明），人才不会被挡住；倒影（镜头在水面下）不挖
  // 石灯里的幻影（走到第一根灯柱时的教学，lesson.js）：蓝蓝的、边缘发亮、看得到后面；从脚往上聚起来，不要了就从上往下散掉
  const GHOST = `uniform vec4 uKY; float gnD() { return fract(52.9829189 * fract(dot(gl_FragCoord.xy + 5.588238 * mod(floor(uKF.w * 45.0), 64.0), vec2(0.06711056, 0.00583715)))); }
float gnH(vec3 P) { vec3 c = floor(P * 1.7); return P.y / 25.0 + 0.16 * fract(sin(dot(c, vec3(127.1, 311.7, 74.7))) * 43758.5453) - uKY.y * 1.22 + 0.04; }
vec4 ghostAt(vec4 c, vec3 P) { vec3 N = normalize(cross(dFdx(P), dFdy(P)) + 1e-9), V = normalize(cameraPosition - P); float r = 1.0 - abs(dot(N, V)), l = dot(c.rgb, vec3(0.25, 0.50, 0.25)), w = 0.5 + 0.5 * sin(P.y * 3.1 - uKF.w * 4.2), h = smoothstep(-0.10, 0.0, gnH(P));
  vec3 g = vec3(0.05, 0.20, 0.62) * (0.10 + 0.10 * w) + vec3(0.20, 0.62, 1.45) * (0.16 * r + 1.15 * pow(r, 3.0)) * (0.80 + 0.35 * w) + vec3(0.55, 0.85, 1.15) * min(l, 1.2) * 0.62 + vec3(0.9, 1.7, 2.8) * h; return vec4(mix(c.rgb, g * c.a, uKY.x), c.a); }`;
  const crack = (f) => { const i = f.lastIndexOf('void main() {'), z = f.lastIndexOf('}'); if (i < 0 || !/varying[^;]*[ ,]vP[ ,;]/.test(f)) return f; return f.slice(0, i) + CRACK + NL + GHOST + NL + 'void main() { if (seeAt(vP)) discard; if (uKY.x > 0.0 && (gnH(vP) > 0.0 || gnD() < uKY.z)) discard; float xK = 1.0; if (uKX.x > 0.0) { xK = crackAt(vP); if (xK < 0.0) discard; }' + f.slice(i + 13, z) + ' if (uKX.x > 0.0) gl_FragColor.rgb += vec3(0.7, 1.5, 2.6) * (smoothstep(0.10, 0.0, xK) * 2.2 + 0.25 * uKX.x) * gl_FragColor.a; if (uKY.x > 0.0) gl_FragColor = ghostAt(gl_FragColor, vP); }' + f.slice(z + 1); };   // 王倒下的时候
  const root = new THREE.Group(); root.name = '漣漪蜻王'; const B = BN.map(([n]) => { const b = new THREE.Bone(); b.name = n; return b; }); BN.forEach(([, p, at], i) => { const q = p < 0 ? [0, 0, 0] : BN[p][2]; B[i].position.set(at[0] - q[0], at[1] - q[1], at[2] - q[2]); if (p >= 0) B[p].add(B[i]); }); root.add(B[0]); root.updateMatrixWorld(true); const sk = new THREE.Skeleton(B);
  const Q = geo || kingData(lo), UG = { uKM: { value: new THREE.Vector4(1, 1, 0, 0) }, uKX: { value: new THREE.Vector4(0, 0, 0, 0) }, uKY: { value: new THREE.Vector4(0, 1, 0, 0) }, uKS: { value: new THREE.Vector4(0, 0, 0, 0) }, uKG: { value: new THREE.Vector4(1, 0.9, 1, 0) }, uKK: { value: 1 }, uKH: { value: new THREE.Vector4(0, 9, 9, 0) } }, U = { ...light, ...UG, ...(room ? room.U : {}) }, glsl = (f) => crack(room ? f.replace(KING_LIGHT, room.glsl + NL + KING_LIGHT) : f), cs = (a) => ({ value: a.map((x) => new THREE.Color(x)) }), EG = { uEg: cs(GROSS.eggs ? ['#74601C', '#78745C', '#5C3448', '#6E3608', '#AD7E26', '#3E9CE0'] : ['#6421B8', '#2A34C4', '#1C8A9A', '#C8430A', '#FFAE3C', '#8A86F2']) };
  const mat = (name, vertexShader, fragmentShader, u, o = {}) => { const m = new THREE.ShaderMaterial({ vertexShader, fragmentShader: glsl(fragmentShader), uniforms: { ...U, ...u }, defines: room ? { KROOM: 1 } : {}, fog: false, lights: false, ...o }); m.name = name; return m; }, add = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }, sm = (g, m, o) => { const s = new THREE.SkinnedMesh(g, m); s.bind(sk, new THREE.Matrix4()); s.frustumCulled = false; s.renderOrder = o; root.add(s); return s; };
  const body = NEWKING ? null : sm(Q.body, mat('王的身体', bodyV, bodyF, { uBc: cs(pal), uBe: { value: new THREE.Vector4() } }), 0), egg = NEWKING ? null : sm(Q.egg, mat('王的卵', GROSS.eggs ? eggGV : eggV, GROSS.eggs ? eggGF : eggF, EG), 0), glow = NEWKING ? null : sm(Q.glow, mat('王的光晕', glowV, glowF, EG, add), 4), halo = NEWKING ? null : sm(Q.halo, mat('漣漪光圈', haloV, haloF, { uHa: { value: new THREE.Color(GROSS.eggs ? '#1C3A48' : '#FF9E78') } }, { ...add, side: THREE.DoubleSide }), 6);
  const W = { uWp: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, uWq: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, uWm: { value: new THREE.Matrix4() }, uWe: { value: new THREE.Vector4(1, 1, 0, 0) }, uWk: cs(['#1A1EF0', '#3E9CFF', '#8FA0B4', '#DCE6F0', '#FFFFFF']), uWg: { value: [...wing5(WINGC[WING0].a), ...wing5(WINGC[WING0].b || WINGC[WING0].a)] }, uWx: { value: new THREE.Vector2(WINGC[WING0].m === 1 ? 1 : 0, WINGC[WING0].m === 2 ? 1 : 0) }, tV: { value: NEWKING ? null : veinTex(Q.vein) } };
  const wing = NEWKING ? null : new THREE.Mesh(Q.wing, mat('王的翅膀', wingV, GROSS.wings ? wingGF : wingF, W, { transparent: true, depthWrite: false, side: THREE.DoubleSide })); if (wing) { wing.frustumCulled = false; wing.renderOrder = 5; root.add(wing); }
  const uSw = { value: V() }, gore = Q.gore ? sm(Q.gore, mat('王的黏肉', goreV, goreF(KING_LIGHT, OUT, GROSS), {}), 0) : null, slime = Q.slime ? sm(Q.slime, mat('王的黏液', slimeV, slimeF(KING_LIGHT, OUT), { uSw }, { transparent: true, depthWrite: false, side: THREE.DoubleSide }), 5.5) : null;

  // 姿势
  const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), eu = new THREE.Euler(), rot = (i, x, y, z) => B[i].quaternion.setFromEuler(eu.set(x, y, z, 'YXZ')), M0 = new THREE.Matrix4(), Mi = new THREE.Matrix4().makeTranslation(0, -BODY_Y, 0), M4 = new THREE.Matrix4(), X = V(), Y = V(), Z = V();
  const basis = (d, p, out) => { X.copy(d).normalize(); Z.crossVectors(X, p).normalize(); Y.crossVectors(Z, X); return out.setFromRotationMatrix(M4.makeBasis(X, Y, Z)); };
  const LG = []; for (const sd of [1, -1]) for (let k = 0; k < 3; k++) { const [h, n, a, f] = LEGS[k].map((p) => V(p[0] * sd, p[1], p[2])), d1 = n.clone().sub(h), d2 = a.clone().sub(n), da = a.clone().sub(h).normalize(), pole = d1.clone().addScaledVector(da, -d1.dot(da)).normalize(), off = a.clone().sub(f); LG.push({ h: h.clone().sub(V(0, BODY_Y, 0)), L1: d1.length(), L2: d2.length(), pole, off, home: f.clone(), q1i: basis(d1, pole, new THREE.Quaternion()).invert(), q2i: basis(d2, pole, new THREE.Quaternion()).invert(), b: LB + (sd > 0 ? 0 : 12) + k * 4, yaw: 0, curl: 0, foot: f.clone(), knee: V(), k, sd, fwd: f.clone().sub(a).normalize(), free: 0, fr: 0, ps: V(), wx: 0.9, fc: 0, elbow: 0, tp: V(), tv: V(), wl: V(), on: false, bend: [0, 0, 0, 0, 0], bv: [0, 0, 0, 0, 0] }); }
  const H = V(), Wp = V(), Dn = V(), Pn = V(), Kn = V(), S1 = V(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qh = new THREE.Quaternion(), qB = new THREE.Quaternion();
  const pt = V(), tail = (n) => { B[4 + min(TAIL.n, n)].getWorldPosition(pt); return root.worldToLocal(pt); };
  // 悬空的手：g.free（0 踩在地上、1 完全放松）、wx 手腕弯多少、fc 手指弯多少、elbow 手肘绕着手臂转多少
  const UB = V(), PH = V(), S2 = V(), S3 = V(), q3 = new THREE.Quaternion(), qI = new THREE.Quaternion(), FAX = FG.map((q) => V(q.z, 0, -q.x)), FHZ = [5.4, 4.6, 3.9, 3.3, 4.4], palmAt = (() => { const [, , a, f] = LEGS[0], pal = m3(a, [f[0], 0.20, f[2]], 0.42), d = V(f[0] - a[0], 0, f[2] - a[2]).normalize(); return [pal[0] - a[0] + d.x * 0.42, pal[1] - a[1] - 0.62, pal[2] - a[2] + d.z * 0.42]; })();
  const palm = (g, o) => { S3.set(palmAt[0] * g.sd, palmAt[1], palmAt[2]); B[g.b + 2].localToWorld(S3); o.x = S3.x; o.y = S3.y; o.z = S3.z; return o; };
  const soft = (x, m) => m * Math.tanh(x / m);   // 弯到 m 就慢慢停，不会撞到底
  // 胸口跟着头转一半、腰跟着尾巴根转一半，各慢一点点；脖子根、尾巴根、前后脚的根部都跟着走
  const QC = new THREE.Quaternion(), QH = new THREE.Quaternion(), qT = new THREE.Quaternion(), qO = new THREE.Quaternion(), N1 = V(...BN[1][2]).sub(V(...BN[0][2])), N5 = V(...BN[5][2]).sub(V(...BN[0][2]));
  const twistB = (dt) => { const f = dt > 0 ? 1 - exp(-dt * 10) : 1; QC.slerp(qT.copy(qO).slerp(B[1].quaternion, 0.55), f); QH.slerp(qT.copy(qO).slerp(B[5].quaternion, 0.55), f); B[1].position.copy(N1).applyQuaternion(QC); B[5].position.copy(N5).applyQuaternion(QH); };
  function leg(g, dt) {   // 脚掌要踩在 g.foot（root 里的座标）→ 算出膝盖在哪
    g.fr += (g.free - g.fr) * (dt > 0 ? 1 - exp(-dt * 30) : 1); if (g.fr < 0.002) g.fr = 0;
    H.copy(g.h); if (g.k !== 1) H.applyQuaternion(g.k ? QH : QC); H.applyQuaternion(qB).add(B[0].position); qh.setFromEuler(eu.set(g.curl, g.yaw, 0, 'YXZ')); Wp.copy(g.off).applyQuaternion(qh).add(g.foot); Dn.copy(Wp).sub(H); const Lm = g.L1 + g.L2, d0 = Dn.length(), d1 = Lm * 0.90, D = clamp(mix(d0, d0 > d1 ? d1 + soft(d0 - d1, Lm * 0.085) : d0, g.fr), abs(g.L1 - g.L2) + 0.05, Lm - 0.02); /* 悬空的手快伸直时慢慢停住，手肘才不会抖 */ Dn.normalize(); Pn.copy(g.pole); if (g.fr > 0 && !g.k) Pn.lerp(PH.set(0.70 * g.sd, -0.22, -0.68), ss(0.10, 0.80, Dn.dot(UB)) * g.fr); Pn.applyQuaternion(qB); Pn.addScaledVector(Dn, -Pn.dot(Dn)).normalize(); if (g.elbow) { S2.crossVectors(Dn, Pn).multiplyScalar(sin(g.elbow) * g.sd); Pn.multiplyScalar(cos(g.elbow)).add(S2); } if (dt > 0 && g.ps.lengthSq() > 0.5) { S2.copy(g.ps).applyQuaternion(qB).lerp(Pn, 1 - exp(-dt * 15)); S2.addScaledVector(Dn, -S2.dot(Dn)); if (S2.lengthSq() > 0.02) Pn.copy(S2).normalize(); } g.ps.copy(Pn).applyQuaternion(q1.copy(qB).invert()); /* 手肘不会一下子翻面 */ const a = acos(clamp((g.L1 * g.L1 + D * D - g.L2 * g.L2) / (2 * g.L1 * D), -1, 1));
    Kn.copy(H).addScaledVector(Dn, cos(a) * g.L1).addScaledVector(Pn, sin(a) * g.L1); g.knee.copy(Kn); basis(S1.copy(Kn).sub(H), Pn, qa).multiply(g.q1i); Wp.copy(H).addScaledVector(Dn, D); basis(S1.copy(Wp).sub(Kn), Pn, qb).multiply(g.q2i);
    let drag = 0; if (g.fr > 0) {   // 放松的手跟着前臂走，再慢半拍：手腕走到哪，手掌才被拖过去，停下来还会晃一下
      q2.copy(qb).multiply(q1.setFromEuler(eu.set(g.wx, 0, 0, 'YXZ'))); qh.slerp(q2, g.fr); S2.copy(g.fwd).applyQuaternion(qh); S3.copy(Wp).addScaledVector(S2, 1.5); if (g.on) g.tp.addScaledVector(Wp, 0.55).addScaledVector(g.wl, -0.55); g.wl.copy(Wp); if (!g.on || dt <= 0 || g.tp.distanceToSquared(S3) > 16) { g.tp.copy(S3); g.tv.set(0, 0, 0); g.on = true; }
      else { const n = Math.ceil(dt / 0.006), h = dt / n, w = TAU * (g.k ? 2.6 : 3.3); for (let i = 0; i < n; i++) { for (const a of ['x', 'y', 'z']) { g.tv[a] += (w * w * (S3[a] - g.tp[a]) - 0.90 * w * g.tv[a]) * h; g.tp[a] += g.tv[a] * h; } } }
      S3.copy(g.tp).sub(Wp).normalize(); q3.setFromUnitVectors(S2, S3); const an = 2 * acos(clamp(abs(q3.w), 0, 1)); if (an > 1e-4) { q2.copy(qI).slerp(q3, soft(an, 0.95) / an * g.fr); S2.cross(S3); S3.set(1, 0, 0).applyQuaternion(qh); drag = soft(S2.dot(S3), 0.8) * g.fr; qh.premultiply(q2); }
    } else g.on = false;
    if (!g.k) for (let j = 0, i0 = FGB + (g.sd > 0 ? 0 : 10); j < 5; j++) {   // 手指一根比一根慢
      const w = TAU * FHZ[j], to = (j < 4 ? g.fc * (0.80 + 0.16 * j) + 0.10 * (j - 1) * min(1, max(0, g.fc) * 2) : 0.55 * g.fc) * g.fr + 1.1 * drag, n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n; for (let i = 0; i < n; i++) { g.bv[j] += (w * w * (to - g.bend[j]) - 1.1 * w * g.bv[j]) * h; g.bend[j] += g.bv[j] * h; }
      const c = g.bend[j] < 0 ? soft(g.bend[j], 0.6) : g.bend[j] > 1.2 ? 1.2 + soft(g.bend[j] - 1.2, 0.9) : g.bend[j]; S3.copy(FAX[j]); S3.y = 0; if (g.sd < 0) S3.z = -S3.z; B[i0 + j * 2].quaternion.setFromAxisAngle(S3, 0.52 * c); B[i0 + j * 2 + 1].quaternion.setFromAxisAngle(S3, 0.86 * c); }
    B[g.b].quaternion.copy(q1.copy(qB).invert()).multiply(qa); B[g.b + 1].quaternion.copy(q1.copy(qa).invert()).multiply(qb); B[g.b + 2].quaternion.copy(q1.copy(qb).invert()).multiply(qh); B[g.b + 3].quaternion.setFromEuler(eu.set(g.grip || 0, 0, 0)); }
  // 尾巴每一节往上弯多少（fc/tailfit.py 算的）：先往后伸、再翘起来弯回来，尾巴尖的花垂在背上面、头上那对角的后面
  const TA = [0.039, 0.065, 0.096, 0.129, 0.163, 0.196, 0.227, 0.254, 0.275, 0.290, 0.300, 0.304, 0.303, 0.297, 0.285, 0.268, 0.244, 0.216, 0.183, 0.148], tw = new Float32Array(TAIL.n * 2);
  const TS = [0.348, 0.493, 0.58, 0.58, 0.30, 0.30, 0.30, 0.30, 0.07, 0.07, 0.07, 0.07, 0.07, 0.07, 0.07, 0.07, 0.07, 0.07, 0.07, 0.07] /* 照算出来的：刚好刺在身体前面 7.7 米的水面 */, TK = [0.187, 0.180, 0.172, 0.163, 0.157, 0.153, 0.154, 0.158, 0.168, 0.181, 0.198, 0.219, 0.243, 0.269, 0.297, 0.325, 0.353, 0.379, 0.401, 0.420];
  // 尾巴自己让开（2026-12-27 层主：尾巴穿模）：头往后仰、身体立起来的时候角会往后倒，尾巴第 4 节以后就张开一点往后让。o＝张开几成（0 照原来弯、1 伸直）
  //   在身体的座标里算（一格＝真的 3 米）：角和脖子后面那圈绒毛当成一面墙（zb＝墙在头后面多远），尾巴每一节都要在墙后面；身体当成一颗球
  const TG = { o: 0, t: -9, p: V(), h: V(), v: V(), q: new THREE.Quaternion(), k: new THREE.Quaternion(), i: new THREE.Quaternion(), e: new THREE.Quaternion() };
  const zb = (y) => 1.85 + 0.012 * y + 0.50 * ss(0.5, 1.1, y) * (1 - ss(2.9, 3.6, y)), near = (p, r) => { TG.v.copy(p).sub(TG.h).applyQuaternion(TG.k); const y = TG.v.y; return max(TG.v.z + zb(y) + r - max(0, y - 9.8, -0.6 - y), 1.45 + r - p.length()); };
  const poke = (o) => { let m = -9; TG.p.copy(B[5].position); TG.q.identity(); for (let i = 0; i < TAIL.n; i++) { if (i) TG.p.add(TG.v.copy(B[5 + i].position).applyQuaternion(TG.q)); if (i > 5) m = max(m, near(TG.p, i > 18 ? 0.42 : 0.32 - 0.010 * i)); TG.e.copy(B[5 + i].quaternion); if (i > 3 && o > 0) TG.e.slerp(TG.i, o * min(1, (i - 3) / 3)); TG.q.multiply(TG.e); } TG.p.add(TG.v.set(0, 0, -0.62).applyQuaternion(TG.q)); m = max(m, near(TG.p, 0.44)); TG.p.add(TG.v.set(0, 0, -0.62).applyQuaternion(TG.q)); return max(m, near(TG.p, 0.30)); };   // 还差几格才让得开（大于 0＝碰到了）
  const need9 = (g) => { if (poke(0) + g <= 0) return 0; let a = 0, b = 1; for (let i = 0; i < 7; i++) { const c = (a + b) / 2; if (poke(c) + g > 0) a = c; else b = c; } return b; };
  const aside = (t, k) => { TG.h.copy(B[2].position).applyQuaternion(B[1].quaternion).add(B[1].position); TG.k.copy(B[1].quaternion).multiply(B[2].quaternion).invert(); const want = need9(0.40) * k, dt = t - TG.t; TG.t = t; if (dt < 0 || dt > 0.3) TG.o = want; else { TG.o += (want - TG.o) * (1 - exp(-dt * (want > TG.o ? 9 : 3))); if (want > 0) TG.o = max(TG.o, need9(0.04) * k); } if (TG.o > 0.002) for (let i = 4; i < TAIL.n; i++) B[5 + i].quaternion.slerp(TG.i, TG.o * min(1, (i - 3) / 3)); };
  let legT = 0, swT = -9; const swP = V(), swV = V(), mask0 = B[MASK].position.clone();
  //   t 时间、dy 身体高低、pitch/roll/yaw 身体歪、look [左右, 上下]、jaw 张多大、curl 尾巴弯几成、sway 往旁边甩、lash 甩下来（0～1）、raise 翅膀举多高、amp/beat 拍翅
  function pose({ t = 0, sx = 0, dy = 0, sz = 0, pitch = 0, roll = 0, yaw = 0, look = [0, 0], jaw = 0.15, curl = 1, sway = 0, lash = 0, cock = 0, raise = 1.02, spread = 0, amp = 0.03, beat = t * 0.9, calm = 1, glow = 1, eye = 0.03, feel = [0, 0], neck = [0, 0, 0], wing = null, base = 0 } = {}) {   // neck＝脖子和头另外低、转、歪多少；wing＝四片翅膀各自的 { r 举多高, s 往后收, b 弯多少 }（没给就左右一样）；base＝尾巴根要接回多少（身体仰起来时尾巴不会插进水里）
    const ld = clamp(t - legT, 0, 0.05); legT = t;
    const br = sin(t * 0.95) * calm; B[0].position.set(sx, BODY_Y + dy + 0.045 * br, sz); qB.setFromEuler(eu.set(pitch + 0.010 * br, yaw, roll + 0.012 * sin(t * 0.6) * calm, 'YXZ')); B[0].quaternion.copy(qB);
    rot(1, look[1] * 0.4 + 0.03 * sin(t * 0.8) * calm + neck[0] * 0.5, look[0] * 0.45 + neck[1] * 0.5, neck[2] * 0.4); rot(2, look[1] * 0.6 + 0.03 * sin(t * 0.8 - 0.6) * calm + neck[0] * 0.5, look[0] * 0.55 + neck[1] * 0.5, 0.05 * sin(t * 0.5) * calm + neck[2] * 0.6); const j = jaw + 0.05 * sin(t * 1.3) * calm; rot(3, -0.10 * j + 0.05 * sin(t * 1.7) * calm, 0.30 * j, 0.62 * j - 0.04 + 0.05 * sin(t * 2.3 + 1) * calm); rot(4, -0.10 * j + 0.05 * sin(t * 1.7 + 0.8) * calm, -0.30 * j, -0.62 * j + 0.04 - 0.05 * sin(t * 2.3) * calm); rot(HB, 0.62 * j - 0.06, 0, 0);
    for (let k = 0; k < 6; k++) { const n = k % 3, f = k < 3 ? 1 : -1; rot(FEEL0 + k, (0.05 + 0.05 * n) * sin(t * 0.9 - n * 0.7 + f) * calm - look[1] * 0.25 - feel[1] * (0.5 + 0.4 * n), -look[0] * 0.18, f * (0.03 + 0.04 * n) * sin(t * 0.7 - n * 0.8 + f * 0.6) * calm + feel[0] * (0.4 + 0.4 * n)); }
    for (let i = 0; i < TAIL.n; i++) { const k = i / (TAIL.n - 1); rot(5 + i, mix(mix(TA[i] * curl, TK[i], cock), TS[i], lash) + (0.018 + 0.034 * k) * sin(t * 0.8 - i * 0.42) * calm * (1 - lash) + tw[i * 2] + (i < 5 ? base * (0.32 - 0.06 * i) : 0), (0.030 + 0.075 * k) * sin(t * 0.55 - i * 0.40) * calm * (1 - lash) + 0.055 * sin(i * 0.47 + 0.6) * (1 - max(lash, cock)) + sway * mix(0.03, 0.09, k) + tw[i * 2 + 1], 0.02 * sin(t * 0.4 + i) * calm); }
    if (GROSS.mouth) {   // 一直在嚼：两瓣一张一合（左右不同步）、下巴跟着磨；嘴张大的时候整块面具往前伸
      const c1 = 0.5 + 0.5 * sin(t * 3.1 + 0.8 * sin(t * 0.7)), c2 = 0.5 + 0.5 * sin(t * 3.1 + 0.9 + 0.8 * sin(t * 0.9)), op = 0.10 + 0.55 * max(0, j), ex = ss(0.45, 0.90, j); rot(HB, 0.62 * j - 0.06 + 0.055 * c1 * calm, 0.030 * sin(t * 1.55), 0.020 * sin(t * 3.1)); rot(MASK, -0.10 * c2 - 0.12 * ex, 0, 0); B[MASK].position.copy(mask0); B[MASK].position.z += 0.24 * ex + 0.02 * c1; rot(MASK + 1, 0.10 * c1, op + 0.36 * c1, -0.10 * c1); rot(MASK + 2, 0.10 * c2, -op - 0.36 * c2, 0.10 * c2); }
    if (GROSS.twitch) {   // 偶尔抽一下：头一甩、身体一抖，尾巴跟着一节节传过去
      const n = floor(t / 3.7), f = t / 3.7 - n, r = abs(sin(n * 12.9898) * 43758.5453) % 1, k = r > 0.35 ? exp(-f * 9) * ss(0, 0.012, f) * calm * (1 - lash) : 0, w = sin(f * 3.7 * 34); if (k > 0.002) { B[2].quaternion.multiply(q1.setFromEuler(eu.set(0.05 * k * w, 0.07 * k * sin(f * 95 + r * 9), 0.10 * k * w * (r > 0.65 ? 1 : -1)))); B[1].quaternion.multiply(q1.setFromEuler(eu.set(0.03 * k * w, 0, 0.03 * k * w))); for (let i = 2; i < TAIL.n; i += 1) { const g = max(0, f * 3.7 - i * 0.035), z = exp(-g * 5) * ss(0, 0.05, g) * k; B[5 + i].quaternion.multiply(q1.setFromEuler(eu.set(0.030 * z * sin(g * 30), 0.022 * z * sin(g * 26), 0))); } } }
    twistB(ld); aside(t, 1 - lash); UB.set(0, 1, 0).applyQuaternion(qB); for (const g of LG) leg(g, ld); B[0].updateWorldMatrix(false, true); M0.compose(B[0].position, B[0].quaternion, S1.set(1, 1, 1)); W.uWm.value.multiplyMatrices(M0, Mi);
    const p = W.uWp.value, q = W.uWq.value; for (let i = 0; i < 4; i++) { const hd = i > 1 ? 1 : 0, f = i % 2 ? -1 : 1; const w = wing && wing[i]; p[i].set((w ? w.r : mix(raise, raise * 0.46, hd)) + 0.05 * sin(t * 0.7 + hd * 1.2 + f * 0.3) * calm, mix(0.16, 0.62, hd) + (w ? w.s : spread), mix(0.30, 0.10, hd), mix(0.98, 0.86, hd) + (w ? w.b : 0) + 0.14 * sin(t * 0.62 + hd * 0.9 + f * 0.5) * calm); q[i].set(beat * TAU - hd * 0.9, amp, 1, t * 0.9 + hd * 1.7 + f); }
    { root.worldToLocal(B[2].getWorldPosition(S1)); const dt = t - swT; if (dt > 0 && dt < 0.2) { const n = Math.ceil(dt / 0.012), h = dt / n; for (const a of ['x', 'y', 'z']) { const g = clamp(-(S1[a] - swP[a]) / dt * 0.16, -0.9, 0.9); for (let i = 0; i < n; i++) { swV[a] += (30 * (g - uSw.value[a]) - 3.2 * swV[a]) * h; uSw.value[a] += swV[a] * h; } } } else { swV.set(0, 0, 0); uSw.value.set(0, 0, 0); } swT = t; swP.copy(S1); }   // 口水和旧皮：头往哪动，它们就慢半拍甩向另一边
    U.uKF.value.w = t; UG.uKG.value.x = glow; UG.uKG.value.y = eye;
  }
  pose({}); let tris = 0; for (const m of [body, egg, glow, halo, wing, gore, slime]) if (m) tris += m.geometry.index.count / 3;
  // 每一种先算好十个颜色（根 → 尖，两组）和怎么混（前翅后翅、前缘后缘）
  const WC = WINGC.map((w) => ({ n: w.n, c: [...wing5(w.a), ...wing5(w.b || w.a)], m: w.m || 0 })), WK = WC.map((w) => w.c.map(okl)); let fixW = -1, lastW = '';
  const setWing = (i) => { const w = WC[i % WC.length]; fixW = i; w.c.forEach((c, k) => W.uWg.value[k].copy(c)); W.uWx.value.set(w.m === 1 ? 1 : 0, w.m === 2 ? 1 : 0); return w.n; };   // 拍图用：固定一种，不轮流
  function wings(sec) {   // sec＝进房间以后真的几秒
    if (fixW >= 0) return; const n = floor(sec / WING_SEC), t = sec - n * WING_SEC - (WING_SEC - WING_FADE), i = WING_RUN[n % WING_RUN.length], j = WING_RUN[(n + 1) % WING_RUN.length], key = t <= 0 ? 'stay' + n : ''; if (key && key === lastW) return; lastW = key; const A = WC[i], Z = WC[j], g = ss(0.1, 0.9, t / WING_FADE);
    for (let k = 0; k < 10; k++) { const u = ss(0, 1, (t - (k % 5) * 0.75) / 3), a = WK[i][k], b = WK[j][k]; let h = b[2] - a[2]; if (h > PI) h -= TAU; if (h < -PI) h += TAU; if (u <= 0) W.uWg.value[k].copy(A.c[k]); else if (u >= 1) W.uWg.value[k].copy(Z.c[k]); else unokl(mix(a[0], b[0], u), mix(a[1], b[1], u), a[2] + h * u, W.uWg.value[k]); }
    const p = A.m ? A.m : Z.m, q = Z.m ? Z.m : A.m; W.uWx.value.set(mix(p === 1 ? 1 : 0, q === 1 ? 1 : 0, g), mix(p === 2 ? 1 : 0, q === 2 ? 1 : 0, g)); }   // 两组颜色一样的那种，怎么混都看不出来 → 直接借隔壁那种的混法
  let away = false; const dist = (d) => { close = d < (close ? 50 : 46); front(close); if (!Q.egg2) return; away = d > (away ? 36 : 42); egg.geometry = away ? Q.egg2 : Q.egg; };   // d＝离镜头几米：远的时候一颗卵才十几个点大，用粗一级的（一颗都不少）
  // 离镜头近的时候，身体先画一次「有多远」（只跑丢点的那几句），正式上色时只算最前面那一层：每个点都可能丢掉的着色器，显卡不会自己先跳过被挡住的
  const pre = lo || NEWKING ? null : (() => { const M = body.material, f = M.fragmentShader, i = f.lastIndexOf('void main() {'), E = 'if (xK < 0.0) discard; }', z = f.indexOf(E, i) + E.length; if (i < 0 || z < E.length) return null;   /* 一直到「碎掉的地方不画」为止都要一样 */ const m = new THREE.ShaderMaterial({ vertexShader: M.vertexShader, fragmentShader: f.slice(0, z) + ' gl_FragColor = vec4(1.0); }', uniforms: M.uniforms, defines: { ...M.defines }, fog: false, lights: false, colorWrite: false }); m.name = '王的身体（先画深度）'; const p = sm(Q.body, m, -3); p.name = m.name; p.visible = false; return p; })();
  let close = false; const front = (on) => { if (!pre || pre.visible === on) return; pre.visible = on; const m = body.material; m.depthFunc = on ? THREE.EqualDepth : THREE.LessEqualDepth; m.depthWrite = !on; };
  const levels = () => (Q.body1 ? [[body, Q.body, Q.body1], [egg, Q.egg, Q.egg1, ...(Q.egg2 ? [Q.egg2] : [])], ...(gore ? [[gore, Q.gore, Q.gore1]] : [])] : []);   // 每一样有哪几级精细度（先偷偷画一次的时候全部都要传上显卡，走远、画倒影时才不会顿）
  const thin = (on) => { front(!on && close); if (!Q.body1) return; body.geometry = on ? Q.body1 : Q.body; egg.geometry = on ? Q.egg1 : away ? Q.egg2 : Q.egg; if (gore) gore.geometry = on ? Q.gore1 : Q.gore; };   // 画倒影的时候换成面少的
  return { skinned: NEWKING, sk, qc: QC, qh: QH, data: Q.skin || null, wingGL: NEWKING ? null : WING, wingCut: NEWKING ? null : [GN, wingGF.slice(wingGF.indexOf('float u = vW.x'), wingGF.indexOf('if (hole > 0.5) discard;') + 24), wingGF.slice(wingGF.indexOf('vec3 wS('), wingGF.indexOf('return mix(wS(0, g), wS(5, g), k); }') + 36)], root, B, body, egg, wing, halo, glow, gore, slime, U, W, EG, thin, dist, levels, setWing, wings, pose, palm, legs: LG, twist: tw, tail, tris, eggs: Q.n, bone: (n) => B[BN.findIndex((b) => b[0] === n)], setPal: (p) => body.material.uniforms.uBc.value.forEach((c, i) => c.set(p[i])) };
}
