// kingflair.js — 每一招的「华丽」（2026-12-27）：只加好看的，不碰判定和时间
//   ① 身上的光：蓄力时翅膀从根一格一格亮到尖、角和眼纹跟着亮；打出去那一下毛领炸开、飘带扬起、尾花张开
//   ② 花瓣：手、尾巴甩得快的时候沿路洒；砸中时一圈花瓣从水面炸起来；振翅时整片吹过去；黑洞把它们全部吸走。蜕变后换成彩玻璃片
//   ③ 平常站着也会有几片慢慢飘下来，落在湖面上漂
//   每招写：[开始蓄力, 打出去的时刻…（王自己的秒数）, 多大（0～1）]
import { SCORE } from './kingdance.js';
import { BLOOM } from './kingmorph.js';
const { PI, sin, cos, exp, max, min, hypot, floor, random } = Math, TAU = PI * 2, clamp = (x, a = 0, b = 1) => min(b, max(a, x)), ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, rr = (a, b) => a + (b - a) * random();
const HIT = {
  slam: [[0.25, SCORE.slam.hit], 0.7], bite: [[0.1, 1.20], 0.5], gust: [[0.2, 0.98, 1.42, 1.86, 2.30], 0.8], skim: [[0.4, 2.2], 0.6],
  trail: [[0.3, 1.12, 2.10], 0.8], cross: [[0.3, 1.15, 1.55, 2.36], 1], cluster: [[0.2, SCORE.cluster.press, SCORE.cluster.boom], 0.9], rings: [[0.1, SCORE.rings.hit, SCORE.rings.hit + 0.44, SCORE.rings.hit + 0.90], 1],
  press: [[0.2, SCORE.press.a, SCORE.press.b], 1], beam: [[0.4, SCORE.beam.fire], 1], warp: [[0.2, SCORE.warpIn.n1], 0.9], anger: [[0.05, 0.70], 1], morph: [[0.0, BLOOM], 1],
};

export function buildFlair({ AI, forms, X = null, lo = false }) {
  const { K, S, F } = AI, Z = AI.size, PT = forms.PT, V = { x: 0, y: 0, z: 0 }, last = [null, null, null]; let mode = '', done = 0, idle = 0;
  const glass = () => K.formNo === 1, kind = () => (glass() ? (random() < 0.62 ? 'glass' : 'petal') : 'petal');
  // 一圈花瓣从水面炸起来：c＝中心（米）、n 几片、R 从多大一圈、v 多快
  const burst = (c, n, R, v, up = 1) => PT.emit(n, glass() ? 'glass' : 'petal', () => { const w = rr(0, TAU), d = R * Math.sqrt(rr(0.15, 1)), q = v * rr(0.45, 1.1); return { p: [c[0] + sin(w) * d, rr(0.3, 1.6), c[2] + cos(w) * d], v: [sin(w) * q * 0.75, q * rr(0.6, 1.2) * up, cos(w) * q * 0.75], s: rr(0.7, 1.5), life: glass() ? rr(1.8, 3.4) : rr(3.5, 7) }; });
  const here = (x, z) => { const c = cos(S.yaw), s = sin(S.yaw); return [(S.x + x * c + z * s) * Z, 0, (S.z - x * s + z * c) * Z]; }, tip = () => { const p = K.tail(20); return [p.x * Z, p.y * Z, p.z * Z]; }, hand = (f) => { K.palm(f.g, V); return [V.x, V.y, V.z]; };
  // 打中那一下花瓣从哪里炸（第几下）
  const BOOM = {
    slam: () => burst(here(0, 6.4), 60, 9, 17), bite: () => burst(here(0, 5.2), 34, 5, 13),
    gust: () => { burst(here(0, 7), 46, 16, 6); PT.blow(S.yaw, 34, here(0, 0), 95); }, cluster: (i) => burst(here(0, i ? 8.6 : 6.9), i ? 90 : 30, i ? 11 : 6, i ? 20 : 11), rings: (i) => burst(here(0, 0), [60, 70, 90][i], [14, 26, 42][i], 14 + 3 * i),
    press: (i) => burst(here(0, 4), i ? 130 : 60, i ? 14 : 10, i ? 26 : 13), trail: (i) => { if (i) burst(here(0, 6), 50, 9, 13); }, cross: (i) => { if (i > 1) burst(here(0, 6), 90, 11, 17); }, beam: () => PT.blow(S.yaw, 30, here(0, 5), 60), anger: () => { burst(here(0, 0), 120, 12, 20); }, warp: () => burst(here(0, 3), 110, 6, 18),
  };
  return {
    step(dt, tR) {
      const t = S.t, m = S.mode, H = HIT[m], FX = forms.fx(), W = PT.wind, c = [S.x * Z, 9 + (S.alt || 0) * Z, S.z * Z]; if (m !== mode) { mode = m; done = 0; } let wing = 0, horn = 0, spot = 0, mane = 0, ribbon = 0, bud = 0, calm = true;
      if (H) {
        const [[t0, ...hits], k] = H; let n = 0; while (n < hits.length && t >= hits[n]) n++; const a = n ? hits[n - 1] : t0, b = hits[n], g = b === undefined ? 0 : ss(n ? a + 0.12 : t0, b - 0.02, t), e = n ? exp(-(t - a) * (b === undefined ? 1.7 : 3.2)) : 0;   // g＝这一下蓄了几成、e＝上一下打完的余光
        wing = max(1.12 * g, 1.15 * ss(0.12, 0.55, e)) * k; horn = max(0.75 * g, e) * k; spot = max(0.6 * g * g, e) * k; mane = max(0.18 * g, 1.1 * e) * k; ribbon = max(0.30 * g, e) * k; bud = max(0.25 * g, e) * k;
        for (; done < n; done++) if (BOOM[m]) BOOM[m](done);
        if (m !== 'morph' && m !== 'press') { calm = false; Object.assign(W, { c, spin: 0.75 * g * k, lift: 2.6 * g * k, pull: 5 * g * k, out: 22 * ss(0.35, 0.95, e) * k }); }
        if (m === 'press') { calm = false; const u = ss(SCORE.press.u, SCORE.press.h, t) * (t < SCORE.press.b ? 1 : 0); Object.assign(W, { c, spin: 0.5 + 0.7 * u, lift: 2.4 + 5 * u, pull: 2 + 3 * u, out: t > SCORE.press.b ? 30 * exp(-(t - SCORE.press.b) * 2.4) : 0 }); }
        if (m === 'morph') { calm = false; const u = t - BLOOM; if (u > 0) { wing = 1.2 * ss(0.05, 1.35, u); horn = ss(0.1, 0.8, u); spot = ss(0.3, 1.0, u); mane = ss(0.35, 0.95, u); ribbon = ss(0.2, 0.7, u); bud = ss(0.5, 1.2, u); } else { wing = 0; ribbon = 0; mane = 0; } }
      } else if (m === 'die') { horn = spot = min(1, t * 0.5); } else if (m === 'rise') { const A = AI.fall, u = t - A.hit, g = t - A.show, h = 1 - ss(-0.1, 0.1, u), e = 1 - ss(A.roar + 1.2, A.end, u); wing = 1.15 * (ss(1.15, 2.2, g) * h + ss(A.open, A.open + 0.9, u) * e); horn = 0.9 * ss(1.4, 2.1, g) * h + ss(A.open - 0.5, A.open + 0.2, u) * e; spot = ss(1.7, 2.1, g) * h + ss(2.1, 2.8, u) * e; mane = ss(A.open, A.open + 0.35, u) * e; ribbon = 0.7 * ss(1.1, 1.9, g) * h + ss(A.open, A.open + 0.4, u) * e; bud = ss(A.roar, A.roar + 0.5, u) * e; if (u > 0 && done < 1) { done = 1; burst(here(0, 0), 150, 12, 24); } if (u > A.open && done < 2) { done = 2; burst(here(0, 0), 170, 13, 26); PT.blow(S.yaw, 16, here(0, 0), 80); } }
      else { const q = S.T; horn = 0.10 + 0.06 * sin(q * 0.7); spot = 0.06 + 0.05 * sin(q * 0.5 + 1); }   // 站着：角和眼纹像在呼吸
      if (S.stunned || m === 'stun') { horn = spot = 0; }
      for (const f of FX) { const u = 1 - exp(-dt * 14), q = [['wing', wing], ['horn', horn], ['spot', spot], ['mane', mane], ['ribbon', ribbon], ['bud', bud]]; for (const [n, v] of q) f[n] += (v - f[n]) * u; }
      if (calm && m !== 'press') { W.spin += (0.10 - W.spin) * min(1, dt * 1.5); W.lift += (0 - W.lift) * min(1, dt * 1.5); W.pull += (0 - W.pull) * min(1, dt * 3); W.out += (0 - W.out) * min(1, dt * 5); W.c = c; }
      if (!K.root.visible || S.gone || dt <= 0) { last[0] = last[1] = last[2] = null; return; }
      // 甩得快的手、尾巴：沿路洒
      const go = [hand(F[0]), hand(F[3]), tip()]; for (let i = 0; i < 3; i++) { const p = go[i], o = last[i]; last[i] = p; if (!o || !H) continue; const v = [0, 1, 2].map((j) => (p[j] - o[j]) / dt), sp = hypot(...v); if (sp < 26 || sp > 400) continue; const n = (lo ? 0.3 : 1) * min(sp, 120) * dt * 0.95 + random(); if (n >= 1) PT.emit(floor(n), kind(), () => { const u = random(); return { p: p.map((x, j) => x + (o[j] - x) * u + rr(-0.9, 0.9)), v: v.map((x) => x * rr(0.10, 0.32) + rr(-2, 2)), s: rr(0.55, 1.25), life: rr(1.8, 4.2) }; }); }
      // 站着也会飘下几片
      idle -= dt; if (idle < 0) { idle = lo ? 1.6 : 0.42; const h = K.bone('頭').matrixWorld.elements, w = rr(0, TAU), d = rr(2, 15); PT.emit(1, 'petal', () => ({ p: [h[12] + sin(w) * d, h[13] + rr(1, 9), h[14] + cos(w) * d], v: [rr(-1, 1), 0, rr(-1, 1)], s: rr(0.6, 1.1), life: rr(8, 13) })); }
      void tR; void X;
    },
  };
}
