// clockwork.js — 会转的东西：大钟的齿轮、星环、剑指针、钟摆（2026-12-27：「那就这样」）
//   形状跟整间大殿是同一大块（排在最后面）、同一支石头着色器，不多叫一次画；多出来的只有「每一组现在转到哪」。碎的时候 hallbreak.js 来问现在转到哪，就从那里裂开
//   一组怎么转（零件摆放表里写 turn）：{ c: 转轴点 [x, y, z], ax: 轴 [0, 0, 1], w: 每秒几弧度（正＝从大门看逆时针）｜ tick: [几秒跳一格, 一格几弧度] ｜ swing: [左右摆几弧度, 几秒一来回], ph: 一开始先转多少（弧度，swing 是先过几秒） }
//   用法：const SP = buildTurn({ G, lo, DEAD })；材质加 SP.U（画面）或 SP.UM（倒影）；每格 SP.update(dt, 多快)；SP.put(组, 原来的点)＝现在在哪、SP.back＝反过来、SP.q＝现在的方向；SP.flow 交给拼图（tsr.js）
import * as THREE from 'three';
import { pick } from './cells.js';

export const NT = 24;   // 最多几组
const { sin, cos, floor, hypot, min, max, exp, PI } = Math, FAR = 1e9, F = (x) => x.toFixed(1);
// 顶点着色器用：第 uT0 个点以后的都会转；看它排在哪一组后面，就照那一组转
export const TURN_GLSL = /* glsl */`uniform vec4 uTq[${NT}], uTc[${NT}]; uniform float uT0;   // 现在的方向（四元数）；转轴点、这一组从第几个点开始；最前面那一组从第几个点开始
vec3 turnBy(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
int turnOf(float id) { int g = 0; for (int i = 1; i < ${NT}; i++) if (id >= uTc[i].w) g = i; return g; }
bool hallTurn(inout vec3 p, inout vec3 n) { float id = float(gl_VertexID); if (id < uT0) return false; int g = turnOf(id); p = uTc[g].xyz + turnBy(uTq[g], p - uTc[g].xyz); n = turnBy(uTq[g], n); return true; }`;

// 指针跳一格：很快转过去、冲过头一点点、弹回来停住
const hop = (t) => { if (t >= 0.42) return 1; const k = t / 0.42; return 1 - exp(-6.5 * k) * cos(k * 9.4) * (1 - k * k); };

export function buildTurn({ G, lo = false, DEAD = new Set(), lod = null }) {
  const L = (G.turns || []).slice(0, NT), n = L.length, of = (i) => { const g = G.list[i].g; return g === undefined ? -1 : g; }, v4 = () => Array.from({ length: NT }, () => new THREE.Vector4(0, 0, 0, 1));
  const flat = (a) => new Float32Array(a.flatMap((v) => v.toArray())) /* 摊平存：每换一个材质就不用重摊一次 */, uTq = { value: flat(v4()) }, uTp = { value: flat(v4()) }, start = (k) => ({ uTc: { value: flat(v4().map((v, i) => (i < n ? v.set(...L[i].c, L[i][k]) : v.set(0, 0, 0, FAR)))) }, uT0: { value: n ? min(...L.map((o) => o[k])) : FAR } }), A = start('v'), B = start('m'), none = { uTc: { value: flat(v4().map((v) => v.set(0, 0, 0, FAR))) }, uT0: { value: FAR } };
  const Q = L.map((o) => { const l = hypot(...o.ax) || 1; return { ...o, ax: o.ax.map((a) => a / l), q: [0, 0, 0, 1], a: 0, v: 0 }; }); let brake = 1, T = 0, boost = 0, pull = 0, first = true;
  // 每一格的盒子要跟着转（cells.js 照盒子决定画不画）
  const boxes = (cell, list) => (cell ? list.flatMap((q, i) => (q.g >= 0 ? [{ i, g: q.g, b: Array.from(cell.bx.subarray(i * 6, i * 6 + 6)), bx: cell.bx }] : [])) : []), BX = [...boxes(G.cell, G.list), ...boxes(G.cellM, G.listM || [])];
  const spin = (q, v, o) => { const [a, b, c, w] = q, x = v[0], y = v[1], z = v[2], tx = b * z - c * y + w * x, ty = c * x - a * z + w * y, tz = a * y - b * x + w * z; o[0] = x + 2 * (b * tz - c * ty); o[1] = y + 2 * (c * tx - a * tz); o[2] = z + 2 * (a * ty - b * tx); return o; }, d3 = [0, 0, 0], e3 = [0, 0, 0];
  const put = (g, p, o = [0, 0, 0]) => { const { c, q } = Q[g]; d3[0] = p[0] - c[0]; d3[1] = p[1] - c[1]; d3[2] = p[2] - c[2]; spin(q, d3, e3); o[0] = c[0] + e3[0]; o[1] = c[1] + e3[1]; o[2] = c[2] + e3[2]; return o; };
  const back = (g, p, o = [0, 0, 0]) => { const { c, q } = Q[g]; d3[0] = p[0] - c[0]; d3[1] = p[1] - c[1]; d3[2] = p[2] - c[2]; spin([-q[0], -q[1], -q[2], q[3]], d3, e3); o[0] = c[0] + e3[0]; o[1] = c[1] + e3[1]; o[2] = c[2] + e3[2]; return o; };
  const at = (o) => { if (o.tick) { const [P, s] = o.tick, k = floor(T / P); return (o.ph || 0) + (k + hop(T - k * P)) * s; } if (o.swing) { const [s, P] = o.swing; return s * sin((T + (o.ph || 0)) / P * 2 * PI); } return (o.ph || 0) + T * (o.w || 0); };
  function set() { for (let g = 0; g < n; g++) { const o = Q[g], a = at(o), h = a / 2, s = sin(h); o.a = a; o.q[0] = o.ax[0] * s; o.q[1] = o.ax[1] * s; o.q[2] = o.ax[2] * s; o.q[3] = cos(h); for (let j = 0, k = g * 4; j < 4; j++, k++) { uTp.value[k] = first ? o.q[j] : uTq.value[k]; uTq.value[k] = o.q[j]; } } first = false;
    const p = [0, 0, 0], r = [0, 0, 0]; for (const c of BX) { const j = c.i * 6, b = c.b, x = c.bx; x[j] = x[j + 1] = x[j + 2] = FAR; x[j + 3] = x[j + 4] = x[j + 5] = -FAR; for (let k = 0; k < 8; k++) { p[0] = b[(k & 1) * 3]; p[1] = b[((k >> 1) & 1) * 3 + 1]; p[2] = b[(k >> 2) * 3 + 2]; put(c.g, p, r); for (let e = 0; e < 3; e++) { x[j + e] = min(x[j + e], r[e]); x[j + 3 + e] = max(x[j + 3 + e], r[e]); } } } }
  if (n) set();
  // 拼图要知道每个点上一格在哪里（跟 hallbreak.js 的 flow 同一招）
  const flow = lo || !n ? null : new THREE.Mesh(G.g, new THREE.ShaderMaterial({ uniforms: { uTq, uTp, ...A }, side: THREE.DoubleSide, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending,
    vertexShader: `${TURN_GLSL} uniform vec4 uTp[${NT}]; uniform mat4 uB; varying vec4 vA, vB; void main() { float id = float(gl_VertexID); int g = turnOf(id); vec3 c = uTc[g].xyz, d = position - c; vA = projectionMatrix * viewMatrix * vec4(c + turnBy(uTq[g], d), 1.0); vB = uB * vec4(c + turnBy(uTp[g], d), 1.0); gl_Position = vA; }`,
    fragmentShader: `uniform highp sampler2D tD; uniform vec2 uN, uJ; uniform vec4 uS; varying vec4 vA, vB;
void main() { float z = texelFetch(tD, ivec2(gl_FragCoord.xy), 0).r, d = ${F(2)} * uN.x * uN.y / (uN.y + uN.x - (z * 2.0 - 1.0) * (uN.y - uN.x)); if (vA.w > d * 1.004 + 0.02) discard; gl_FragColor = vec4(vB.xy / max(vB.w, 1e-3) * 0.5 + 0.5 - (gl_FragCoord.xy - uJ) * uS.zw, vA.w * 0.996, max(vB.w, 1e-3)); }` }));
  if (flow) { flow.material.name = '拼圖 齒輪上一格在哪'; flow.name = 'lair-turn-flow'; flow.matrixAutoUpdate = flow.matrixWorldAutoUpdate = false; flow.renderOrder = -2; pick(flow, G.cell, { lod, take: (i) => of(i) >= 0 && !DEAD.has(i) }); }
  return {
    n, of, L: Q, U: { uTq, ...A }, UM: { uTq, ...B }, U0: { uTq, ...none }, flow, put, back, q: (g) => Q[g].q, get T() { return T; }, set T(v) { T = v; first = true; if (n) set(); },
    // k＝平常多快（房间还没醒来的时候慢）；push(几倍)＝王出重招：整座钟突然转快，再慢慢回来；suck(−几倍)＝黑洞：整座钟倒着转
    update(dt, k = 1) { if (!n || !(dt > 0)) return; boost += (pull - boost) * min(1, dt * (pull ? 1.6 : 0.9)); pull = 0; T += min(dt, 0.1) * (k + boost) * brake; set(); }, hold(v) { brake = v; }, get brakeNow() { return brake; } /* 平常转多快的几成：出场影片里慢慢停下来 */, push(v) { boost = min(14, max(boost, v)); }, suck(v) { pull = v; } /* 这一格一直往回拉（黑洞）：每格叫一次 */,
    // 这个点现在跑多快（碎掉那一刻带着这个速度飞出去）
    vel(g, p) { const { c, ax } = Q[g], w = (Q[g].w || 0) * (1 + boost), x = p[0] - c[0], y = p[1] - c[1], z = p[2] - c[2]; return [(ax[1] * z - ax[2] * y) * w, (ax[2] * x - ax[0] * z) * w, (ax[0] * y - ax[1] * x) * w]; },
  };
}
