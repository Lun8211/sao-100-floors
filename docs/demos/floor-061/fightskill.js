// fightskill.js — 三个人各一招劍技（2026-12-26）
//   独立一档：拿掉这个档，fight.js 照样能打，只是没有 E 键。
//   桐人「音速衝擊」跳起来劈（打得到高的地方）、亞絲娜「流星」一直线冲过去刺、有紀「聖母聖詠」十一连刺（先刺出一个 X，最后一下刺正中间）
//   时间＝真的秒、位置＝真的米；人怎么摆＝fightpose.js 的 38 个数字
import { pack, chain, READY, FENCE } from './fightpose.js';

const { sin, cos, min, max, hypot, atan2, exp, PI, abs } = Math, clamp = (v, a = 0, b = 1) => min(b, max(a, v)), mix = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); }, wrap = (a) => atan2(sin(a), cos(a)), out = (x) => 1 - (1 - clamp(x)) ** 3;
// cool 几秒才能再放、reach 多远以内会去找王、top 打得到多高、end 几秒做完、safe 几秒到几秒不会被打到、fly 自己管高度
export const SKILL = {
  kirito: { name: '音速衝擊', en: 'Sonic Leap', cool: 9, reach: 15, top: 8.5, end: 1.12, safe: [0.22, 0.80], fly: true, glow: [0.75, 2.7, 1.25] },
  asuna: { name: '流星', en: 'Shooting Star', cool: 8, reach: 16, top: 3.4, end: 0.98, safe: [0.24, 0.60], glow: [2.9, 1.7, 2.35] },
  yuuki: { name: '聖母聖詠', en: 'Mother\u2019s Rosario', cool: 17, reach: 7, top: 3.4, end: 2.02, safe: [0.10, 1.80], glow: [2.0, 0.85, 3.2] },
};

// ───────── 姿势 ─────────
const LEAP = chain(READY, [
  // 蹲低、剑收到右肩后面
  { off: [0, -0.27, -0.07], pel: [0.12, -0.58, 0], spine: [0.16, -0.30, 0], chest: [0.05, -0.24, 0], neck: [-0.26, 1.02, 0], lf: [0.03, 0, 0.26, 0.05, 0], rf: [-0.07, 0, -0.26, -0.85, 0.40], w: [-0.32, 0.06, -0.16], u: [-0.22, 0.36, -0.90], l: [0.20, -0.10, 0.38] },
  // 跳到最高：身体往后拉满、剑举过头
  { off: [0, 0.0, 0.02], pel: [-0.10, -0.34, 0], spine: [-0.20, -0.14, 0], chest: [-0.16, -0.12, 0], neck: [0.10, 0.52, 0], lf: [0.03, 0.34, 0.30, 0.05, -0.35], rf: [-0.07, 0.16, -0.34, -0.60, 1.0], w: [-0.12, 0.35, 0.00], u: [-0.12, 0.60, -0.79], l: [0.26, 0.04, 0.36] },
  // 劈中
  { off: [0.02, -0.14, 0.14], pel: [0.14, 0.10, 0], spine: [0.28, 0.12, 0], chest: [0.16, 0.12, 0], neck: [-0.28, -0.28, 0], lf: [0.03, 0.16, 0.36, 0.05, -0.1], rf: [-0.07, 0.16, -0.32, -0.70, 0.9], w: [-0.02, 0.0, 0.48], u: [0.05, 0.12, 0.99], l: [0.36, -0.16, -0.04] },
  // 落地、整个人压下去
  { off: [0.03, -0.38, 0.22], pel: [0.14, 0.30, 0], spine: [0.40, 0.22, -0.04], chest: [0.20, 0.22, 0], neck: [-0.48, -0.58, 0], lf: [0.03, 0, 0.50, 0.05, 0], rf: [-0.07, 0, -0.32, -0.75, 0.95], w: [0.18, -0.44, 0.28], u: [0.60, -0.58, 0.55], l: [0.32, -0.22, -0.26] },
  { off: [0.03, -0.38, 0.22], pel: [0.14, 0.36, 0], spine: [0.38, 0.26, -0.04], chest: [0.18, 0.24, 0], neck: [-0.44, -0.68, 0], w: [0.22, -0.40, 0.12], u: [0.84, -0.36, -0.40], l: [0.30, -0.24, -0.28] }]);
const STAR = chain(FENCE, [
  // 收：剑拉到最后面、左手往前瞄准
  { off: [0, -0.23, -0.20], pel: [0.08, -0.46, 0], spine: [0.12, -0.30, 0], chest: [0.04, -0.26, 0], neck: [-0.18, 0.96, 0], lf: [0.05, 0, -0.32, 0.90, 0.15], rf: [-0.02, 0, 0.18, -0.04, 0], w: [-0.33, -0.08, -0.24], u: [0.10, 0.05, 0.99], l: [0.06, -0.05, 0.47] },
  { off: [0, -0.20, 0.08], pel: [0.16, 0.0, 0], spine: [0.16, -0.02, 0], chest: [0.05, -0.02, 0], neck: [-0.26, 0.04, 0], lf: [0.05, 0, -0.42, 0.88, 0.6], rf: [-0.02, 0.08, 0.46, -0.04, -0.2], w: [-0.22, -0.06, 0.18], u: [0.04, 0.03, 1], l: [0.28, -0.14, 0.12] },
  // 刺到底：整个人拉成一条线
  { off: [0, -0.28, 0.38], pel: [0.18, 0.36, 0], spine: [0.18, 0.18, 0], chest: [0.06, 0.16, 0], neck: [-0.30, -0.64, 0], lf: [0.05, 0, -0.56, 0.85, 0.75], rf: [-0.02, 0, 0.68, -0.04, 0], w: [-0.04, 0.02, 0.57], u: [0, 0.015, 1], l: [0.43, -0.12, -0.32] },
  { off: [0, -0.29, 0.39], pel: [0.18, 0.38, 0], spine: [0.18, 0.19, 0], chest: [0.06, 0.17, 0], neck: [-0.30, -0.68, 0], w: [-0.04, 0.02, 0.58], u: [0, 0.015, 1], l: [0.43, -0.10, -0.33] },
  { off: [0, -0.22, 0.24], pel: [0.08, 0.30, 0], spine: [0.10, 0.12, 0], chest: [0.05, 0.10, 0], neck: [-0.14, -0.50, 0], lf: [0.05, 0, -0.36, 0.90, 0.3], rf: [-0.02, 0, 0.44, -0.04, 0], w: [-0.12, -0.12, 0.42], u: [0.05, 0.12, 0.99], l: [0.32, -0.26, -0.16] }]);
// 十一连刺：收着的样子 ↔ 刺出去的样子，两个中间切换；刺哪里另外加
const IN = pack({ ...FENCE, off: [0, -0.18, 0.06], pel: [0.05, -0.12, 0], spine: [0.08, -0.18, 0], chest: [0.03, -0.20, 0], neck: [-0.12, 0.46, 0], lf: [0.05, 0, -0.30, 0.90, 0.25], rf: [-0.02, 0, 0.42, -0.04, 0], w: [-0.27, -0.12, 0.02], u: [0.04, 0.04, 1], l: [0.26, -0.20, 0.20] });
const EX = pack({ ...FENCE, off: [0, -0.21, 0.22], pel: [0.08, 0.20, 0], spine: [0.10, 0.12, 0], chest: [0.05, 0.12, 0], neck: [-0.16, -0.40, 0], lf: [0.05, 0, -0.34, 0.90, 0.45], rf: [-0.02, 0, 0.50, -0.04, 0], w: [-0.05, -0.05, 0.56], u: [0, 0, 1], l: [0.38, -0.24, -0.12] });
const FULL = pack({ ...FENCE, off: [0, -0.29, 0.40], pel: [0.16, 0.38, 0], spine: [0.16, 0.18, 0], chest: [0.06, 0.16, 0], neck: [-0.28, -0.66, 0], lf: [0.05, 0, -0.56, 0.85, 0.75], rf: [-0.02, 0, 0.68, -0.04, 0], w: [-0.04, -0.02, 0.58], u: [0, 0, 1], l: [0.43, -0.10, -0.32] });
const BACK = pack({ ...FENCE, off: [0, -0.24, -0.14], pel: [0.08, -0.40, 0], spine: [0.10, -0.32, 0], chest: [0.02, -0.30, 0], neck: [-0.14, 0.96, 0], lf: [0.05, 0, -0.32, 0.90, 0.15], rf: [-0.02, 0, 0.28, -0.04, 0], w: [-0.33, -0.10, -0.22], u: [0.08, 0.03, 1], l: [0.08, -0.06, 0.46] });
const FIRST = 0.24, EACH = 0.088, LAST = 1.36;   // 第一刺几秒、隔多久一刺、最后一刺几秒
const XY = Array.from({ length: 10 }, (_, i) => { const k = (i % 5) / 4 * 2 - 1; return i < 5 ? [0.62 * k, -0.62 * k] : [-0.62 * k, -0.62 * k]; });   // 右上 → 左下五下、左上 → 右下五下（+X＝自己的左边）

const tmp = new Float32Array(38), unit = (a) => { const L = hypot(a[28], a[29], a[30]) || 1; a[28] /= L; a[29] /= L; a[30] /= L; return a; }, lerp = (a, b, k, o = tmp) => { for (let i = 0; i < 38; i++) o[i] = mix(a[i], b[i], k); return unit(o); };
const pLeap = (t) => (t < 0.24 ? 0.10 * ss(0, 0.24, t) : t < 0.46 ? 0.10 + 1.0 * ss(0.24, 0.46, t) : t < 0.60 ? 1.10 + 1.9 * (((t - 0.46) / 0.14) ** 1.35) : 3.0 + out((t - 0.60) / 0.26));
const pStar = (t) => (t < 0.30 ? 0.10 * ss(0, 0.30, t) : t < 0.42 ? 0.10 + 1.90 * out((t - 0.30) / 0.12) : t < 0.66 ? 2.0 + ss(0.42, 0.66, t) : 3.0 + ss(0.66, 0.90, t));
const POSE = {
  kirito: (t, dt, f) => { const e = SKILL.kirito.end; f.between(LEAP, pLeap(t), tmp); const b = ss(e - 0.26, e, t); if (b > 0) lerp(tmp, f.base, b); f.put(tmp); if (t > 0.46 && t - dt < 0.66) f.trace(LEAP, pLeap, max(0.46, t - dt), min(t, 0.66), 9); },
  asuna: (t, dt, f) => { const e = SKILL.asuna.end; f.between(STAR, pStar(t), tmp); const b = ss(e - 0.22, e, t); if (b > 0) lerp(tmp, f.base, b); f.put(tmp); },
  yuuki: (t, dt, f) => {
    if (t < FIRST - 0.05) lerp(f.base, IN, ss(0, FIRST - 0.06, t)); else if (t < FIRST + EACH * 10 - 0.02) { const s = (t - FIRST + 0.05) / EACH, i = clamp(Math.floor(s), 0, 9), u = s - i, x = u < 0.55 ? out(u / 0.55) : 1 - 0.85 * ss(0.55, 1, u), [a, b] = XY[i]; lerp(IN, EX, x); tmp[25] += a * 0.26 * x; tmp[26] += b * 0.34 * x; tmp[28] += a * 0.26 * x; tmp[29] += b * 0.30 * x; tmp[7] += a * 0.16 * x; tmp[6] -= b * 0.14 * x; unit(tmp); }
    else if (t < LAST - 0.03) lerp(IN, BACK, ss(FIRST + EACH * 10 - 0.02, LAST - 0.10, t)); else if (t < LAST + 0.34) lerp(BACK, FULL, out((t - LAST + 0.03) / 0.09)); else lerp(FULL, f.base, ss(LAST + 0.34, SKILL.yuuki.end, t)); f.put(tmp); },
};
// 只摆动作（检查用的动作拼图也叫它）
export function startSkill(f) { const fn = POSE[f.id]; f.go((t, dt, api) => fn(t, dt, api), { mix: 0.10 }); }

// ───────── 走位、打中 ─────────
let st = {};   // 现在正在算的那个人做到哪一步（记在 P.st；三个人可能同时放剑技）
const past = (t, dt, at) => t >= at && t - dt < at, face = (P, dt, k) => { P.h = wrap(P.h + wrap(P.h1 - P.h) * (1 - exp(-dt * k))); };
const again = (c, K) => { const g = c.target(K.reach, K.top); if (g) { const P = c.P; P.aim = g.q; P.gap = g.d; P.h1 = atan2(g.q.x - P.x, g.q.z - P.z); } };
export function begin(c) { const P = c.P; P.st = st = { y0: P.y, dir: 0, go: 0, d: 0 }; startSkill(c.f); P.vx = P.vz = 0; }
export function move(c, t, dt) {
  st = c.P.st || {}; const P = c.P, id = c.f.id, K = SKILL[id], FX = c.FX, v = c.V, fx = () => sin(P.h), fz = () => cos(P.h); if (dt <= 0) return;
  if (id === 'kirito') {
    // 往前飞多远、跳多高：看要打的地方在哪
    if (t < 0.24) { face(P, dt, 18); if (past(t + dt, dt, 0.24)) again(c, K); } if (!st.go && t >= 0.24) { st.go = 1; P.h = P.h1; st.y0 = P.y; st.d = clamp(P.gap - 1.1, 0.6, 12); st.H = clamp((P.aim ? P.aim.y : 1.5) - 0.9, 1.5, 6.2); FX.ring(P.x, max(0.06, P.y + 0.06), P.z, 2.6, 0.45, K.glow); c.say('swing', 0.7, 0.8); if (c.floorAt(P.x, P.z) < 0) c.R.lair.ripple(P.x, P.z, 1); }
    const s = (x) => 1 - (1 - clamp((x - 0.24) / 0.36)) ** 1.7, u = st.go ? (s(t) - s(t - dt)) * st.d / dt : 0; P.vx = fx() * u; P.vz = fz() * u;
    if (st.go) { const fl = c.floorAt(P.x, P.z), y1 = fl > 0 ? fl : -0.12, up = t < 0.50 ? st.y0 + (st.H - st.y0) * (1 - (1 - clamp((t - 0.24) / 0.24)) ** 2) : mix(st.H, y1, clamp((t - 0.50) / 0.24) ** 1.7); P.y = max(y1, up); P.vy = 0; if (past(t, dt, 0.74)) { const wet = fl < 0; FX.ring(P.x, max(0.06, y1 + 0.08), P.z, 3.4, 0.5, K.glow); FX.motes(P.x, y1, P.z, 1.4, 30, K.glow, 0.7, 2.2); c.shake(0.5); if (wet) { c.R.step(P.x, P.z, true); c.R.lair.ripple(P.x, P.z, 1.6); } } }
    if (past(t, dt, 0.555)) { v.set(P.x + fx() * 1.3, P.y + 1.1, P.z + fz() * 1.3); const q = c.reach(v, 2.7) || (P.aim && P.aim.w && hypot(P.aim.x - v.x, P.aim.y - v.y, P.aim.z - v.z) - P.aim.r < 3.6 ? P.aim : null); c.say('skill', 0.9); if (q) c.strike(q, v.clone(), 6.2, { heavy: 1, crit: 0.15, post: 15, high: 9 }); else c.say('swing', 0.8, 0.8); c.zoom(5); }
  } else if (id === 'asuna') {
    if (t < 0.28) { face(P, dt, 18); if (past(t + dt, dt, 0.28)) again(c, K); } if (!st.go && t >= 0.28) { st.go = 1; P.h = P.h1; st.d = clamp(P.gap - 0.7, 1.0, 13); st.x = P.x; st.z = P.z; c.say('skill', 0.85, 1.15); FX.ring(P.x, max(0.06, P.y + 0.06), P.z, 2.2, 0.4, K.glow); }
    const s = (x) => 1 - (1 - clamp((x - 0.28) / 0.24)) ** 2.2, u = st.go ? (s(t) - s(t - dt)) * st.d / dt : 0; P.vx = fx() * u; P.vz = fz() * u;
    if (st.go && t < 0.56 && (st.ln = (st.ln || 0) + dt) > 0.04) { st.ln = 0; FX.lance(P.x - fx() * 0.6, P.y + 1.22, P.z - fz() * 0.6, fx(), 0, fz(), 2.3, 0.11, 0.24, K.glow.map((q) => q * 0.42)); FX.motes(P.x, P.y + 0.7, P.z, 0.35, 3, K.glow, 0.5, 0.6); }
    if (t > 0.33 && t < 0.60 && !st.hit) { v.set(P.x + fx() * 1.7, P.y + 1.2, P.z + fz() * 1.7); const q = c.reach(v, 1.5); if (q) { st.hit = 1; c.strike(q, v.clone(), 5.4, { heavy: 1, crit: 0.25, post: 13, high: 3.8 }); FX.burst(v.x, v.y, v.z, fx(), 0, fz(), K.glow, 1.5); c.zoom(5); } }
  } else {
    if (t < FIRST) { face(P, dt, 18); if (!st.go && t > 0.08) { st.go = 1; again(c, K); st.d = clamp(P.gap - 0.85, 0, 6); c.say('skill', 0.7, 1.05); } } const s = (x) => ss(0.08, FIRST, x), u = st.go ? (s(t) - s(t - dt)) * st.d / dt : 0, creep = t > FIRST && t < LAST - 0.1 ? 0.35 : 0, l0 = out((t - dt - LAST + 0.03) / 0.10), l1 = out((t - LAST + 0.03) / 0.10), w = u + creep + (l1 - l0) * 0.9 / dt; P.vx = fx() * w; P.vz = fz() * w; if (t > FIRST && t < LAST) { again(c, K); face(P, dt, 5); }
    const sx = cos(P.h), sz = -sin(P.h);   // 自己的左手边
    for (let i = 0; i < 10; i++) if (past(t, dt, FIRST + EACH * i)) { const [a, b] = XY[i]; v.set(P.x + fx() * 1.7 + sx * a, P.y + 1.15 + b, P.z + fz() * 1.7 + sz * a); const m = K.glow; FX.lance(v.x - fx() * 0.5, v.y, v.z - fz() * 0.5, fx() + sx * a * 0.3, b * 0.3, fz() + sz * a * 0.3, 1.5, 0.075, 0.30, m); FX.glow(v.x, v.y, v.z, 0.42, LAST + 0.2 - t, m.map((q) => q * 0.45)); c.say('swing', 0.55, 1.25 + 0.03 * i); const q = c.reach(v, 2.0); if (q) c.strike(q, v.clone(), 0.62, { keep: 1, post: 1.5, high: 3.8 }); }
    if (past(t, dt, LAST)) { v.set(P.x + fx() * 1.9, P.y + 1.15, P.z + fz() * 1.9); const m = K.glow.map((q) => q * 1.4); for (const q of [1, -1]) FX.lance(v.x, v.y, v.z, sx * q, 1, sz * q, 3.1, 0.20, 0.62, m); FX.lance(v.x, v.y, v.z, fx(), 0, fz(), 3.6, 0.22, 0.42, m); FX.glow(v.x, v.y, v.z, 2.2, 0.36, m.map((q) => q * 0.42)); FX.burst(v.x, v.y, v.z, fx(), 0.1, fz(), m, 2.2); c.say('skill', 1, 0.85); c.zoom(7); c.shake(0.8); const q = c.reach(v, 2.6); if (q) c.strike(q, v.clone(), 4.2, { heavy: 1, crit: 0.35, post: 12, high: 3.8 }); }
  }
}
// 剑在发光：收力的时候光点往剑上聚，出招时整把剑亮着
export function glow(c, t, dt) {
  st = c.P.st || {};
  const f = c.f, K = SKILL[f.id], FX = c.FX, a = f.point(0.12, c.V).clone(), b = f.point(1.03, c.V).clone(), on = ss(0.02, 0.18, t) * (1 - ss(K.end - 0.36, K.end - 0.08, t)); if (on < 0.02) return; const d = b.clone().sub(a), L = d.length() || 1, m = K.glow.map((q) => q * 0.60 * on); FX.sheath(a.x + d.x * 0.5, a.y + d.y * 0.5, a.z + d.z * 0.5, d.x / L, d.y / L, d.z / L, L * 0.60, 0.105, m, dt);
  if (t < 0.30) { st.m = (st.m || 0) + dt * 60; while (st.m > 1) { st.m--; const q = Math.random(); FX.gather(a.x + d.x * q, a.y + d.y * q, a.z + d.z * q, 0.75, K.glow, 0.26); } }
}
