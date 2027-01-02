// kingmorph.js — 蜕变：平常的样子 → 彩窗的样子，做完马上接潮汐重壓（2026-12-27）
//   ① 收：全场暗下来，牠把翅膀合起来、头埋进胸口、前爪抱住，像一颗花苞；湖面的光点一圈圈卷过来
//   ② 心跳：四下，一下比一下快；每跳一下，身上的金色裂缝就从胸口爬远一截，湖面荡开一圈
//   ③ 绽放：光从胸口炸开，白壳一片片剥成花瓣飞上天，彩玻璃从翅膀根一路长到翅尖；翅膀慢慢张到最大、整只立起来
//   ④ 仰头吼，花瓣绕着牠转 → 接重压（花瓣最后会被黑洞吸走）
//   姿势写在 kingdance.js 的 SCORE.morph；换外壳在 kingform.js（K.morph）
import { SCORE, dancer } from './kingdance.js';
const { PI, sin, cos, exp, max, min, floor, random } = Math, TAU = PI * 2, clamp = (x, a = 0, b = 1) => min(b, max(a, x)), ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, rr = (a, b) => a + (b - a) * random();
export const BEATS = [0.98, 1.36, 1.66, 1.88], BLOOM = 2.04;   // 心跳、绽放在第几秒（王自己的秒数）

export function morphMove(c, fx) {
  const { S, P, F, K, X, Z, pace, hall, first, done, say, stop, face, ripple, hurt, head } = c, { play, limb } = dancer(c), real = (t) => t / pace, arm = (s) => (s > 0 ? F[0] : F[3]);
  return function morph(t, dt) {
    const D = SCORE.morph, o = [S.x * Z, 0, S.z * Z], r = dt / pace, num = (n) => floor(n * r + random()), b = t - BLOOM, PT = K.petal; if (first('side')) { S.sd = 1; S.see = null; }
    if (t < 0.7) face(1.2, dt); stop(dt, 5); play(D, t, 1); limb(D, 'a', arm(1), t); limb(D, 'b', arm(-1), t);
    // ① 收
    if (first('in')) { for (let i = 0; i < 6; i++) X.orb(i, 0, 0, 0, 0);   /* 手上举着的光球先收掉 */ X.dim(0.72, real(BLOOM - 0.05)); say('gather', real(BLOOM - 0.25)); X.tone([o[0], 6, o[2]], [1, 0.4, 0], 34, [-1.75, -2.9, -4.2], 0.7);   /* 玉绿 → 金，绕过紫色 */ }
    if (b < 0) {
      const g = ss(0.05, 0.9, t); X.suck(o[0], 7, o[2], 46, num(150 * g)); if (t < 1.5) X.motes(o[0] + rr(-12, 12), 3 + rr(0, 8), o[2] + rr(-12, 12), 5, num(14 * g), 1.0);
      if (PT) { Object.assign(PT.wind, { c: [o[0], 8, o[2]], spin: 0.9 * g, lift: 2.4 * g, pull: 7 * g, out: 0 }); const n = num(46 * g); if (n) PT.emit(n, 'petal', () => { const w = rr(0, TAU), d = rr(24, 44); return { p: [o[0] + sin(w) * d, rr(0.3, 3), o[2] + cos(w) * d], v: [0, rr(1, 3), 0], s: rr(0.6, 1.1), life: rr(2.2, 3.4) }; }); }
      // ② 心跳：裂缝一截一截爬开
      let cr = 0, z = 0; for (const [i, h] of BEATS.entries()) if (t > h) { cr = 0.16 + 0.26 * (i + min(1, (t - h) / 0.22)); z = 0.35 + 0.12 * i + 0.9 * exp(-(t - h) * 6); if (first('h' + i)) { say('thud'); X.ring(o[0], o[2], 26 + 14 * i, 1.0, 0.6 + 0.12 * i); ripple(S.x, S.z, 1.0 + 0.4 * i); X.lamp(o[0], 7, o[2], 20 + 5 * i, 2.6 + i * 0.5, 1.9 + i * 0.3, 0.8, 0.28, 0.04); S.shake = max(S.shake, 0.5 + 0.35 * i); } }
      if (K.morph) K.morph(0, z, cr); P.glow = 0.5 + z * 0.5; return;
    }
    // ③ 绽放
    if (first('fire')) {
      X.flash(0.42); say('nova', 0); if (hall.spin && hall.spin.push) hall.spin.push(9);   /* 背后的大钟跟着狂转 */ if (hall.wave && hall.wave.slam) hall.wave.slam(o[0], o[2], 6, 2.2, 36, 4); X.shock(o[0], 7, o[2], 70, 1.1, 0.060); X.shock(o[0], 7, o[2], 34, 0.7, 0.040, 0.16); X.dome(o[0], o[2], 84, 1.3, 0.9); X.ring(o[0], o[2], 70, 1.6, 1.2); ripple(S.x, S.z, 3); fx.punch(1.2); S.shake = max(S.shake, 2.8);
      X.spark(o[0], 8, o[2], 260, 34, { life: 1.8, size: 0.10, r0: 3, bright: 1.3 }); fx.ringOf(o, 12, 26, (x, z) => X.geyser(x, z, rr(6, 9), 1.8, 1.6, 0.06 + rr(0, 0.10))); hurt('wind', 0, { x: o[0], z: o[2], yaw: S.yaw, a: 9, r: 60, dur: 0.35, push: 1.8 });
      // 四片翅膀底下各一盏彩光：钴蓝、玉绿、玫红、琥珀，把湖面染成一块块的
      for (const [i, q] of [[14, 9, [0.5, 1.1, 4.2]], [-14, 9, [0.5, 3.6, 1.6]], [11, -11, [4.0, 0.8, 1.8]], [-11, -11, [4.2, 2.2, 0.5]]].map(([x, z, k]) => [[x, z], k]).entries()) { const [[x, z], k] = q, w = S.yaw; X.lamp(o[0] + x * cos(w) + z * sin(w), 8, o[2] - x * sin(w) + z * cos(w), 27, ...k, 0.9, 0.9, 0.10 * i); }
    }
    const k = 1.18 * (1 - (1 - clamp(b / 1.42)) ** 1.7); if (K.morph && !K.formNo) K.morph(max(0.002, k), 0.9 * (1 - ss(0.5, 1.1, k)), 1.2, 1.0);
    if (PT) Object.assign(PT.wind, { c: [o[0], 11, o[2]], spin: 0.25 + 0.95 * ss(0.25, 1.1, b), lift: 4.2 * ss(0.1, 0.7, b), pull: 3.0 * ss(0.9, 1.6, b), out: 16 * (1 - ss(0.0, 0.7, b)) });
    if (b < 1.3) X.rise(o[0], 0.1, o[2], num(60), 34, 2.4);
    // ④ 仰头吼
    if (b > 0.92 && first('roar')) { const h = {}; head(h); say('howl'); X.shock(h.x, h.y, h.z, 54, 1.2, 0.050); ripple(S.x, S.z, 2.4); S.shake = max(S.shake, 2.2); X.ring(o[0], o[2], 90, 1.8, 0.9); }
    if (t > D.end) { if (K.morph && !K.formNo) K.form(1); if (PT) Object.assign(PT.wind, { spin: 0.7, lift: 3.2, pull: 1.4, out: 0 }); if (!(S.force && S.force.solo)) S.pend = 'press'; done(0.1, 0.2); }
  };
}
