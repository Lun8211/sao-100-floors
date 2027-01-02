// kingstar.js — 王的星塵招式八招：每一招第几秒做什么，样子和材质都是自己做的（湖里的夜光藻聚起来的星尘）
//   trail 星塵劃痕：爪子聚一颗光球 → 一挥留下一条星带（贴着水横扫，或从高处斜劈）→ 沿着星带一颗颗炸开
//   cross 雙爪交叉：左右手各划一条，一横一直，最后一起炸
//   cluster 掌中星團：爪子把光球按进水里，星点越聚越多 → 一握，连环炸开
//   rings 星環三踏：六只脚各聚一颗光球、整只升起来 → 重踏，三圈光环一圈比一圈大
//   press 潮汐重壓：往下一拍，整片湖的水和石头往上浮、闪电乱窜 → 牠撑起上半身 → 第二下砸下来，浮着的全部掉回去
//   warp 星湖挪移：双爪合在胸前聚一颗星 → 炸成一颗比牠还大的星空球，整只不见 → 从人旁边另一颗星里出来
//   beam 星光束：嘴前聚一颗大光球 → 一道很亮的光束贴着水面射出去，把湖面劈开
//   姿势全部写在 kingdance.js 的谱里（几秒摆成什么样）；这里只管几秒发什么特效、打在哪里
//   单位照 king.js：位置＝王自己的尺寸（×Z＝米）、时间＝王自己的秒数（÷pace＝真的秒）；X＝starfx.js（位置米、时间真的秒）
const { PI, sin, cos, abs, min, max, hypot, atan2, floor, random } = Math, TAU = PI * 2, clamp = (x, a = 0, b = 1) => min(b, max(a, x)), mix = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, bell = (a, b, c, d, x) => ss(a, b, x) * ss(d, c, x), rr = (a, b) => a + (b - a) * random();
export const STAR_MOVES = ['trail', 'cross', 'cluster', 'rings', 'press', 'warp', 'beam'];
export const STAR_NAME = { trail: '星塵劃痕', cross: '雙爪交叉', cluster: '掌中星團', morph: '彩窗蛻變', rings: '星環三踏', press: '潮汐重壓', warp: '星湖挪移', beam: '星光束' };

import { SCORE, dancer } from './kingdance.js';
import { reach as toWall } from './bladeway.js';
export function starMoves(c) {
  const { S, P, F, K, SP, X, Z, pace, BODY_Y, lair, hall, rot, homeOf, plant, land, ripple, face, stop, first, done, say, hold, rnd, W, head, crash, hurt } = c, real = (t) => t / pace;   // real＝王的秒数 → 真的秒数
  const at = (x, y, z) => { const [a, b] = rot(x, z, S.yaw); return [(S.x + a) * Z, y * Z, (S.z + b) * Z]; };   // 身体前面某处（x＝左右、z＝往前）→ 真的位置
  const { play, limb, palm } = dancer(c), floorY = (x, z) => { const [a, b] = rot(x, z, S.yaw); return lair.floorAt(S.x + a, S.z + b); }, arm = (s) => (s > 0 ? F[0] : F[3]), wet = (x, z) => lair.floorAt(x, z) < 0;
  const splash = (x, z, n, up, out, fog, r0) => { if (wet(x, z)) SP.burst(x, z, n, up, out, fog, r0, 0); }, shake = (k) => { S.shake = max(S.shake, k); }, punch = (k) => { S.jolt = max(S.jolt || 0, k); return 0.05 + 0.045 * k; };   // 在水面溅一下（位置＝王的尺寸）；punch＝砸中那一下整间房停顿一下（回传停几秒）

  // 绕着 c 一圈 n 个地方（半径 q 米）；从 x、z 往 yaw 方向一排 n 根水柱炸过去（隔 step 米、每根晚 dd 秒）；都只挑在水里的
  const ringOf = (c, n, q, fn) => { for (let i = 0; i < n; i++) { const w = (i + rr(-0.35, 0.35)) / n * TAU, x = c[0] + sin(w) * q, z = c[2] + cos(w) * q; if (wet(x / Z, z / Z)) fn(x, z, i); } };
  const line = (x, z, yaw, n, step, R, k, d0 = 0, dd = 0.06) => { for (let i = 0; i < n; i++) { const a = x + sin(yaw) * step * i + rr(-1, 1), b = z + cos(yaw) * step * i + rr(-1, 1); if (wet(a / Z, b / Z)) X.geyser(a, b, R * rr(0.8, 1.2), 1.7, k, d0 + dd * i); } };
  const tide = (c, r, h, v, f) => { if (hall.wave && hall.wave.slam) hall.wave.slam(c[0], c[2], r, h, v, f); };   // 一整圈大浪往外推
  // 星刃：爪子划出来的那条弧，直接从那里往前飞（一样宽、一样斜、一样往上弯），把湖切开。低的那一边贴着水，掀起一条连着的水幕
  const curtain = (p, y0, roll, R, v) => { const y = S.yaw, t = Math.tan(roll); for (const j of abs(t) < 0.35 ? [-0.22 * R, 0.22 * R] : [max(-0.8 * R, min(0.8 * R, -y0 / t))]) line(p[0] + cos(y) * j + sin(y) * 7, p[2] - sin(y) * j + cos(y) * 7, y, 14, 5.6, 3.7, 1.35, 0.07, 5.6 / v); };
  const slash = (p, roll, R, v = 62, k = 1) => { const y = S.yaw, y0 = max(p[1], R * abs(sin(roll)) * 0.35), t = Math.tan(roll); X.blade(p[0], y0, p[2], y, roll, R, v, 1.3, k);
    curtain(p, y0, roll, R, v);
    X.shock(p[0], p[1], p[2], 24, 0.5, 0.035); punch(0.45); shake(1.2); say('slash', 0, [p[0], p[2]]); say('surge', 0.8, [p[0], p[2]]); };

  // 🔴 刀只往前飞：爪子往哪划就往哪去，跟镜头看哪里没有关系（2026-12-26、27 层主两次说「看哪里就打哪里」）。以前还有一道往王背后飞，人一定看着王，所以每次都劈在眼前，已拿掉
  const reach = (a, f, k) => at(a[0] * f.sd * 1.30, max(0.35, a[1] * 1.12 + 0.05 + 0.9 * ss(0.78, 1, k)), a[2] * 1.24 + 0.4);   // 爪子在弧线上的一点 → 星带铺在哪里（真的米）

  // 每一招的渐变色（2026-12-26）：[中心在王的哪里, 往哪个方向渐变（右、上、前）, 中心到一头几米, [一头, 中间, 另一头] 把紫色转多少, 几成是从中心往外渐变]
  //   转多少：-1.45 青、-0.9 蓝、0 紫、0.75 玫瑰、1.3 珊瑚、2.0 金
  const TONE = { trail: [[0, 1, 5], [1, 0.15, 0], 19, [-1.45, 0.05, 1.25], 0], cross: [[0, 2, 5], [1, 0.4, 0], 17, [-1.50, 0.30, 1.95], 0], cluster: [[0, 0.5, 6.9], [1, 0, 0], 32, [1.85, 0.40, -1.35], 0.85], rings: [[0, 0, 0], [1, 0, 0], 44, [1.45, 0.05, -1.50], 1], press: [[0, 3, 3.6], [0.25, 1, 0], 25, [-1.35, 0.0, 1.05], 0.15], warp: [[0, 3.5, 4.4], [1, 0.6, 0], 26, [-1.45, 0.05, 1.35], 0], beam: [[0, 1, 9], [0.2, 0, 1], 25, [1.15, 0.05, -1.45], 0] };
  // 2026-12-27 新王：平常＝月光蓝 → 玉绿 → 金（加三成月白）；蜕变后＝彩窗的钴蓝 → 玫红 → 琥珀
  const DYE = [{ trail: [-0.95, -1.75, -4.1], cross: [-1.0, -1.9, -4.2], cluster: [-4.2, -2.1, -1.1], rings: [-4.2, -1.9, -1.0], press: [-1.2, -1.75, -3.9], warp: [-1.0, -1.8, -4.1], beam: [-4.1, -1.9, -1.2] }, { trail: [-1.0, 0.55, 1.95], cross: [-1.05, 0.6, 2.0], cluster: [2.0, 0.7, -1.0], rings: [1.95, 0.6, -1.1], press: [-1.0, 0.45, 1.9], warp: [-1.0, 0.6, 1.9], beam: [0.45, 0.0, -0.95] }];
  const tone = (m, c = null) => { const q = TONE[m]; if (!q) return; const [p, d, len, , out] = q, a3 = DYE[K.formNo ? 1 : 0][m], y = S.yaw, k = S.sd || 1; X.tone(c || at(...p), [cos(y) * d[0] * k + sin(y) * d[2], d[1], -sin(y) * d[0] * k + cos(y) * d[2]], len, a3, out); };
  const side = () => { S.sd = (S.force && S.force.sd) || (rnd() < 0.5 ? -1 : 1); S.hue = S.mode; };   // 这一招用左手还是右手（連播的时候可以指定）

  // ───────── 爪子划一道 ─────────
  //   手照谱里那条大弧线走（一出手很快、后面慢慢飘上去），星带就铺在手走过的地方，尾端跟着手翘起来
  const NP = 33, TO = 0.965, cut = [{ n: 0, p: [] }, { n: 0, p: [] }];
  // i＝第几条、f＝哪只手、q＝谱里的 a 或 b、w 多宽
  function swing(i, f, D, q, t, dt, s, w = 2.5, end = null) {
    const R = cut[i], Q = D.path[q], { t0 } = Q, tb = D.tb; limb(D, q, f, t);
    if (t < t0) { const g = ss(t0 * 0.34, t0 * 0.92, t); if (first('new' + i)) { R.n = 0; R.p = []; X.tapeStart(i); } const h = palm(f); X.orb(i, ...h, 1.9 * g); if (g > 0) X.gather(...h, 3.6, dt / pace, 0.5 + 0.6 * g); if (g > 0.05 && first('g' + i)) { say('gather', real(t0 * 0.72)); X.dim(0.38, real(tb - t)); } return; }
    if (R.n <= NP) {   // 划：不管一秒几格，星带的点都一样密
      const e = min(1, Q.u(t) / TO); if (first('cut' + i)) { const a = Q.at(0), b = Q.at(TO), g = (q2) => { const w2 = at(q2[0] * f.sd * 1.10, 1, q2[2] * 1.10); return [w2[0], w2[2]]; }; say('cut', i, g(a), g(b)); }
      for (const to = floor(e * NP); R.n <= to; R.n++) { const k = R.n / NP, a = Q.at(k * TO), q2 = reach(a, f, k), gone = real(tb - t) + R.n * 0.026; X.tapeAdd(i, ...q2, w, gone); X.mist(...q2, 1.7, 0.7); R.p.push(q2); if (R.n % 2 === 0) hurt('beam', 0.16, { a: at(a[0] * f.sd * 0.74, max(0.30, a[1]), a[2] * 0.74), b: q2, w: 4.2, dur: 0.06, push: 0.8 });   // 前臂到星带那一整条
        if (a[1] < 1.6 && R.n % 4 === 0) splash(q2[0] / Z, q2[2] / Z, 20, 2.2, 1.6, 1, 0.4); }
      const h = palm(f); X.orb(i, ...h, 1.9 * (1 - 0.75 * e)); if (R.n > NP) { R.q = []; for (let k = 0; k <= NP; k += D.path.b ? 3 : 2) { const q2 = R.p[k], n0 = R.p[max(0, k - 1)], n1 = R.p[min(NP, k + 1)], nl = hypot(n1[0] - n0[0], n1[1] - n0[1], n1[2] - n0[2]) || 1, q = [q2[0] + rr(-2, 2), q2[1] + rr(-0.6, 2.2), q2[2] + rr(-2, 2), rr(1.9, 3.1) * (k % 9 ? 1 : 1.3), k * 0.026 + rr(0, 0.05), [0, 1, 2].map((j) => (n1[j] - n0[j]) / nl), k]; R.q.push(q); X.seed(q[0], q[1], q[2], q[3], real(tb - t) + q[4]); }   // 等一下哪里会炸（泡泡现在就开始鼓）
        X.orb(i, 0, 0, 0, 0); X.lamp(...R.p[NP >> 1], 16, 1.3, 0.9, 2.5, 0.5, max(0.1, real(tb - t))); if (end) end(R.p[NP >> 1]); } return;
    }
    if (t > tb && first('pop' + i)) {
      for (const [x, y, z, w2, d2, dr, k] of R.q || []) { X.pop(x, y, z, w2, d2, dr); const q2 = R.p[k]; if (k % 6 === 0 && wet(q2[0] / Z, q2[2] / Z)) X.geyser(q2[0], q2[2], rr(6, 9), 1.7, 1.6, k * 0.026, 1); } X.dome(R.p[NP >> 1][0], R.p[NP >> 1][2], 30, 0.9, 0.55, 0.42); punch(0.5); const m = [R.p[4], R.p[NP >> 1], R.p[NP - 4]]; m.forEach((q2, j) => X.lamp(...q2, 15, 3.0, 1.5, 4.0, 0.55, 0.05, 0.08 + j * 0.30)); say('pops', 0.9, [R.p[0][0], R.p[0][2]], [R.p[NP][0], R.p[NP][2]]); S.hits++; shake(1.9); X.flash(0.35); X.shock(...m[0], 20, 0.6, 0.030); X.shock(...m[2], 20, 0.6, 0.030, 0.62); tide(m[1], 3.5, 1.1, 28, 2);
    }
    if (t > tb) for (let k = 0; k <= NP; k += 6) if (t > tb + pace * k * 0.026 && first('w' + i + k)) { const q2 = R.p[k]; ripple(q2[0] / Z, q2[2] / Z, 0.9); splash(q2[0] / Z, q2[2] / Z, 34, 3.6, 2.6, 2, 0.6); }
  }
  function trail(t, dt) {
    if (first('side')) { side(); S.kd = S.force && S.force.kd ? S.force.kd : S.kd === 'sweep' ? 'slash' : 'sweep'; } const s = S.sd, D = S.kd === 'slash' ? SCORE.slash : SCORE.sweep; if (t < D.path.a.t0 - 0.16) face(1.5, dt); else stop(dt, 7); stop(dt, 3);
    play(D, t, s); swing(0, arm(s), D, 'a', t, dt, s, 2.5, (p) => slash(p, S.kd === 'slash' ? 0.72 * arm(s).sd : -0.10 * arm(s).sd, S.kd === 'slash' ? 19 : 21)); limb(D, 'b', arm(-s), t); if (t > D.end) done();
  }
  function cross(t, dt) {
    if (first('side')) side(); const s = S.sd, D = SCORE.cross; if (t < 0.80) face(1.4, dt); else stop(dt, 7); stop(dt, 3);
    play(D, t, s); swing(0, arm(s), D, 'a', t, dt, s); swing(1, arm(-s), D, 'b', t, dt, -s, 2.5, (p) => { const c = at(0, 3.4, 5.2); c[1] = 12; slash(c, 0.72, 20, 66, 1.15); X.blade(c[0], 12, c[2], S.yaw, -0.72, 20, 66, 1.3, 1.15); curtain(c, 12, -0.72, 20, 66); punch(0.8); shake(2.0); X.flash(0.4); }); if (t > D.end) done();
  }

  // ───────── 掌中星團 ─────────
  let cl = []; const lay = (O) => { cl = []; for (let i = 0; i < 14; i++) { const a = rr(0, TAU), q = 15 * Math.sqrt(random()); cl.push([O[0] + sin(a) * q, 0.8 + rr(0, 3.6) * (1 - q / 18), O[2] + cos(a) * q, rr(2.1, 3.4) * (i < 3 ? 1.3 : 1) * (1 - 0.018 * q), i * 0.055 + rr(0, 0.04), [sin(a) * 0.7, 0.4, cos(a) * 0.7]]); } cl.push([O[0], 2.6, O[2], 5.0, 0.28, [0, 0, 0]]); };   // 等一下哪十五个地方会炸
  function cluster(t, dt) {
    if (first('side')) side(); const s = S.sd, f = arm(s), Q = SCORE.cluster, D = Q.press, B = Q.boom; if (t < 0.95) face(1.4, dt); else stop(dt, 8); stop(dt, 3); play(Q, t, s); limb(Q, 'a', f, t); limb(Q, 'b', arm(-s), t); const C = at(s * 0.8, 0.5, 6.9);
    if (t < D) { const q = palm(f), g = ss(0.20, 0.80, t); X.orb(0, ...q, 2.1 * g); if (g > 0) X.gather(...q, 3.8, dt / pace, 0.5 + 0.6 * g); if (g > 0.03 && first('g')) { say('gather', real(D - 0.35)); X.dim(0.55, real(B - 0.35)); } }
    else if (first('press')) { punch(0.4); X.orb(0, 0, 0, 0, 0); X.ring(C[0], C[2], 27, real(B - D) + 0.4, 0.9); X.lamp(...C, 20, 1.7, 1.3, 3.3, 0.3, real(B - D)); X.lamp(...C, 22, 4, 3.2, 7, 0.45); ripple(C[0] / Z, C[2] / Z, 1.8); splash(C[0] / Z, C[2] / Z, 130, 5.0, 4.2, 3, 0.7); if (wet(C[0] / Z, C[2] / Z)) X.water(C[0], C[2], 11, 1.5); X.chips(...C, 40, 12, 2); ringOf(C, 9, 21, (x, z) => X.geyser(x, z, rr(3, 5), 1.4, 1.6, 0.10 + rr(0, 0.06))); shake(1.5); say('thud'); say('fuse', real(B - D)); }
    if (t > D && t < B) { const k = (t - D) / (B - D), r = dt / pace, num = (n) => floor(n * r + random()), n = num(18 + 46 * k); if (n) X.motes(C[0], C[1] + 1.6, C[2], 4.0 + 5.0 * k, n, 1.1); X.suck(C[0], 2.2, C[2], 26, num(150 * k)); }
    if (t > D + 0.35 * (B - D) && t < B && first('seed')) { lay([C[0] + sin(S.yaw) * 5, 0, C[2] + cos(S.yaw) * 5]); for (const q of cl) X.seed(q[0], q[1], q[2], q[3], real(B - t) + q[4]); }
    if (t > B && first('boom')) { const O = [C[0] + sin(S.yaw) * 5, 0, C[2] + cos(S.yaw) * 5]; punch(1.0); if (!cl.length) lay(O); for (const q of cl) X.pop(...q); cl = []; X.dome(O[0], O[2], 50, 1.0, 1.0); X.ring(O[0], O[2], 40, 1.4, 1.2); if (wet(O[0] / Z, O[2] / Z)) X.water(O[0], O[2], 21, 2.2, 1.25); ringOf(O, 9, 18, (x, z) => X.geyser(x, z, rr(6, 9), 1.7, 1.6, 0.12 + rr(0, 0.06))); ringOf(O, 12, 33, (x, z) => X.geyser(x, z, rr(6, 9), 1.7, 1.6, 0.34 + rr(0, 0.08)));
      for (let j = 0; j < 3; j++) X.lamp(C[0] + rr(-6, 6), 4, C[2] + rr(-6, 6), 24, 3.2, 1.8, 4.8, 0.6, 0.05, j * 0.30); X.chips(...C, 80, 19, 4); tide(O, 4, 1.7, 32, 3); say('pops', 1); say('slam2', 0); shake(2.5); S.hits++; hurt('ball', 0.26, { x: O[0], y: 0, z: O[2], r: 15, dur: 0.3, push: 1.2 }); X.flash(0.7); X.shock(C[0], 3, C[2], 50, 0.9, 0.055); }
    for (let i = 0; i < 4; i++) if (t > B + i * 0.16 && first('w' + i)) { const a = i * 2.4; ripple(C[0] / Z + sin(a) * i * 0.6, C[2] / Z + cos(a) * i * 0.6, 1.5 - 0.2 * i); splash(C[0] / Z + sin(a) * i * 0.6, C[2] / Z + cos(a) * i * 0.6, 80, 4.8, 3.4, 3, 0.8); } if (t > Q.end) done();
  }

  // ───────── 星環三踏 ─────────
  function rings(t, dt) {
    const D = SCORE.rings, H = D.hit, g = t - H; if (first('side')) side(); if (t < 1.0) face(1.2, dt); stop(dt, 4); play(D, t, S.sd);
    S.fly = t < 0.36 || g >= 0 ? 0 : ss(0.36, 0.50, t); S.alt = g < 0 ? 3.1 * ss(0.36, 1.28, t) * (1 - clamp((t - H + 0.18) / 0.18) ** 2) : 0;
    if (g < 0) { for (const [j, f] of F.entries()) { limb(D, f.k ? (f.k > 1 ? 'h' : 'm') : 'a', f, t, max(1e-4, S.alt)); const u = ss(0.10, 1.0, t), q = palm(f), p = f.k ? [f.ov.x * Z, (f.ov.y - 0.12) * Z, f.ov.z * Z] : q; X.orb(j, ...p, 1.35 * u); if (u > 0) X.gather(...p, 2.4, dt / pace, 0.22); } if (t > 0.10 && first('g')) { say('gather', real(H - 0.25)); X.dim(0.5, real(H - 0.1)); } if (S.fly > 0 && first('up')) { say('jump'); for (const f of F) ripple(f.at.x, f.at.z, 0.8); } }
    if (g >= 0 && first('hit')) { for (const [j, f] of F.entries()) { homeOf(f, f.at); f.yaw = S.yaw; f.w = 0; f.t = 1; f.curl = 0; land(f, 1.2); X.orb(j, 0, 0, 0, 0); splash(f.at.x, f.at.z, 60, 4.6, 3.6, 1, 0.5); if (wet(f.at.x, f.at.z)) X.geyser(f.at.x * Z, f.at.z * Z, 7, 1.6, 1.4); } SP.burst(S.x, S.z, 180, 6.5, 7, 5, 2.4); }
    for (const [i, [w, R, n]] of [[0, 9, 26], [0.44, 18, 40], [0.90, 30, 56]].entries()) if (g >= w && first('r' + i)) {
      const c = [S.x * Z, 0, S.z * Z]; punch([0.8, 0.6, 1.2][i]); X.ring(c[0], c[2], R * Z, 1.35 + 0.15 * i, 1.1 - 0.1 * i); X.dome(c[0], c[2], [34, 60, 105][i], 1.0 + 0.2 * i, [0.7, 0.8, 1.2][i]); ripple(S.x, S.z, 2.8); tide(c, 4, 1.1 + 0.6 * i, 32 + 3 * i, 2 + i); X.flash(0.5 + 0.1 * i); X.shock(c[0], 3, c[2], R * Z * 0.8, 0.8, 0.045); X.lamp(c[0], 4, c[2], 22 + 14 * i, 3.6 - 0.4 * i, 2.9 - 0.4 * i, 6.6 - 0.8 * i, 0.5, 0.06); shake([2.2, 2.0, 3.0][i]); S.hits++; if (!i) hurt('ball', 0.28, { x: c[0], y: 0, z: c[2], r: 11.5, push: 1.3 }); say('ring', i); if (i === 2) say('slam2', 0);
      ringOf(c, [8, 13, 18][i], R * Z * 0.92, (x, z) => X.geyser(x, z, [6, 8, 10][i] * rr(0.8, 1.2), 1.7, 1.6, 0.14 + 0.06 * i + rr(0, 0.05))); for (let k = 0; k < n; k++) { const a = (k + rr(-0.3, 0.3)) / n * TAU, r = R * rr(0.90, 1.0); if (k % 3 === 0 && wet(S.x + sin(a) * r, S.z + cos(a) * r)) X.chips((S.x + sin(a) * r) * Z, 0.1, (S.z + cos(a) * r) * Z, 5, 13); } }
    if (g > 2.3) done();
  }

  // ───────── 潮汐重壓 ─────────
  //   整只跳起来砸第一下 → 湖水、石头往上浮，牠飞上半空 → 双手举起一颗黑洞，把湖、石头、光都吸上去 → 收紧、全场一静 → 连人带黑洞砸进湖里：光冲到屋顶、一圈水墙滚过全场、三圈水柱往外炸
  let core = [0, 0, 0], blast = [0, 0, 0], drops = [], dropAt = 0;   // drops＝炸出去的石头各自几秒落在哪
  function press(t, dt) {
    const D0 = SCORE.press, { a: A, u: U1, h: H1, c: C1, b: B } = D0, DV = 0.22, a = t - A, b = t - B, r = dt / pace, num = (n) => floor(n * r + random()), q = clamp((t - B + DV) / DV), fl = ss(U1, H1, t), up = b < 0 && t > U1;
    if (first('side')) side(); if (t < A - 0.2) face(1.5, dt); else if (t > U1 + 0.4 && b < -DV) face(0.9, dt); if (up && q > 0) { S.vx = sin(S.yaw) * 16 * q * (1.5 - 0.5 * q); S.vz = cos(S.yaw) * 16 * q * (1.5 - 0.5 * q); } else stop(dt, b > 0 ? 14 : 5);   // 砸下来的时候整只往人那边扑
    S.alt = up ? (2.7 * fl + 0.55 * ss(C1, B - DV, t) + 0.07 * sin(t * 4.2) * fl) * (1 - q * q) : 0; S.fly = up ? ss(U1, U1 + 0.18, t) : 0; play(D0, t, S.sd);
    const arms = [arm(S.sd), arm(-S.sd)], al = up ? max(1e-4, S.alt) : 0; limb(D0, 'a', arms[0], t, al); limb(D0, 'b', arms[1], t, al); if (b < 0) for (const f of F) if (f.k) limb(D0, f.k > 1 ? 'h' : 'm', f, t, al);
    const C = at(0, 0, 3.6), p0 = palm(arms[0]), p1 = palm(arms[1]);
    if (a < 0) { const g = ss(0.08, 0.95, t); for (const [j, p] of [p0, p1].entries()) { p[1] = max(p[1], 0.9); X.orb(j, ...p, 1.9 * g); if (g > 0) X.gather(...p, 3.6, r, 0.7 * g); } if (first('g')) { say('gather', real(A - 0.12)); X.dim(0.6, real(A - 0.08)); } }
    if (a >= 0 && first('a')) {   // 第一下
      const fz = punch(0.8); for (let j = 0; j < 2; j++) X.orb(j, 0, 0, 0, 0); X.ring(C[0], C[2], 64, real(B - A) + 0.5, 1.0); X.dome(C[0], C[2], 54, 1.0, 0.9); if (wet(C[0] / Z, C[2] / Z)) X.water(C[0], C[2], 25, 2.1, 1, 3, 1); ringOf(C, 12, rr(16, 20), (x, z) => X.geyser(x, z, rr(5, 8), 1.5, 1.4, 0.08 + 0.12 * random()));
      X.lift(C[0], C[2], 66, 32, 1); X.rise(C[0], 0.1, C[2], 420, 50, 3.8); X.lamp(C[0], 4, C[2], 36, 4.0, 3.3, 7.4, 0.6, 0.05); X.lamp(C[0], 3, C[2], 30, 1.0, 0.8, 2.3, 0.4, real(B - A));
      for (const f of arms) { ripple(f.ov.x, f.ov.z, 1.9); splash(f.ov.x, f.ov.z, 120, 5.4, 4.2, 3, 0.7); } ripple(C[0] / Z, C[2] / Z, 3); if (hall.wave && hall.wave.slam) hall.wave.slam(C[0], C[2], 5, 1.7, 32, 2.5); shake(2.7); S.hits++; hurt('ball', 0.24, { x: C[0], y: 0, z: C[2], r: 15, push: 1.1 }); say('press', real(B - A) + fz); X.flash(0.8); X.dim(0.42, real(C1 - A)); X.shock(C[0], 3, C[2], 54, 0.9, 0.060); X.chips(C[0], 0.2, C[2], 200, 25, 8); ringOf(C, 9, 21, (x, z) => X.chips(x, 0.2, z, 22, 19, 3)); }
    if (t > U1 && first('fly')) { say('jump'); shake(1.1); for (const f of F) { ripple(f.at.x, f.at.z, 1.1); splash(f.at.x, f.at.z, 70, 5.6, 2.6, 1, 0.5); } }
    if (a > 0 && b < -DV) {   // 整片湖往上浮：石头、水珠、闪电
      const n = num(44 + 80 * fl); if (n) X.rise(C[0], 0.1, C[2], n, 48, 2.8); if (t < U1 + 0.5 && random() < (6 - 3.4 * fl) * r) { const d = rr(14, 50), w = rr(0, TAU), h = rr(18, 46), x = C[0] + sin(w) * d, z = C[2] + cos(w) * d; X.bolt(x, 0, z, h, rr(0.28, 0.5)); X.lamp(x, 5, z, 14, 2.4, 1.8, 4.6, 0.30); if (random() < 0.7) say('zap', random(), [x, z]); ripple(x / Z, z / Z, 0.6); } }
    if (t > U1 - 0.7 && t < C1) X.brew();   // 气先卷起来，洞打开时才不是空的
    if (up && t > U1 + 0.5) {   // 黑洞：两只手中间，越吸越大；收紧的时候缩成一点、越来越白
      const g = ss(U1 + 0.50, H1 + 0.75, t), cp = ss(C1, C1 + 0.17, t); const br = 30 * g * (1 + 0.02 * sin(t * 13)) * (1 - 0.68 * cp) * (1 - 0.45 * q), hd = hypot(p0[0] - p1[0], p0[1] - p1[1], p0[2] - p1[2]) / 2, hi = max(1.4, Math.sqrt(max(0, (1.12 * br) ** 2 - hd * hd))); core = [0, 1, 2].map((i) => (p0[i] + p1[i]) / 2 + (i === 1 ? hi : 0));   // br＝黑的那颗半径几米；两只手托在球的下半边，球越大举得越高
      X.hole(...core, br, 0.4 + 0.6 * g, cp, S.yaw); X.pull(...core, max(3, 15 * g * (1 - 0.75 * cp)), ss(H1 - 0.55, C1, t)); S.see = core; S.tun = 0.62 * g + 0.30 * cp; S.grav = (0.64 * g + 0.55 * cp) * (1 - q); S.holeR = 13.5 * g * (1 - 0.42 * cp); S.zoom = 6 * g - 17 * cp; S.suck = cp;
      if (first('lamp')) X.lamp(core[0], core[1] + 6, core[2] + 2, 66, 2.5, 1.4, 4.0, 0.15, real(B - t)); if (first('dark')) X.dim(0.50, real(C1 - t)); if (cp > 0 && first('tight')) { X.dim(0.85, real(B - C1) - 0.02); X.shock(...core, 40, 0.5, -0.05); }
      if (cp > 0) { if (first('gulp')) X.gulp(); } else X.storm(g, r, (x, z, k, w, d) => { if (w) { const f = 0.28; ripple(x / Z, z / Z, 0.5 + 0.6 * k); ripple((x + (core[0] - x) * f) / Z, (z + (core[2] - z) * f) / Z, 0.35 + 0.4 * k); } if (d >= 0) say('zap', d, [x, z]); });   // 四周的雷一道道被吸进去；收紧那一下全部抽光（suckbolt.js）
      if (cp < 0.6) { X.suck(...core, 62, num(320 * g)); for (let i = num(3.4 * g); i > 0; i--) { const m = W(), d = rr(12, 62), w = rr(0, TAU), x = C[0] + sin(w) * d, z = C[2] + cos(w) * d; if (wet(x / Z, z / Z) && (!m || hypot(m.x * Z - x, m.z * Z - z) > 52)) X.geyser(x, z, rr(5, 9), 1.6, 2.9); } } }
    if (b >= 0 && first('b')) {   // 砸中
      const D = blast = at(0, 0, 5.4), dx = D[0] / Z, dz = D[2] / Z, sea = wet(dx, dz); punch(1.9); X.hole(0, 0, 0, 0); X.pull(D[0], 2, D[2], 5, 1); drops = X.drop(S.force && S.force.keep) || []; dropAt = 0; { const big = drops.filter((q) => q.wet).sort((p, q) => q.s - p.s).slice(0, 12); for (const q of big) X.geyser(q.x, q.z, 2.2 + 2.0 * q.s, 1.5, 1.5, q.t); }   // 大块的落水：冲起一根水柱
      S.see = null; S.tun = S.suck = S.grav = 0; S.zoom = 7; for (const f of F) if (f.k) { homeOf(f, f.at); f.yaw = S.yaw; f.w = 0; f.t = 1; f.curl = 0; land(f, 1.2); }
      X.flash(1.5); X.dome(D[0], D[2], 180, 1.5, 1.9); X.dome(D[0], D[2], 90, 0.9, 1.3, 0.08); X.column(D[0], D[2], 9.0, 440, 1.5); X.surge(D[0], D[2], 150, 19, 0.03, 2); X.ring(D[0], D[2], 48, 1.3, 1.3); if (sea) { X.water(D[0], D[2], 58, 3.1, 1.25); X.water(D[0], D[2], 32, 2.8, 2.9, 2); }
      ringOf(D, 8, 26, (x, z) => X.geyser(x, z, rr(10, 14), 2.0, 2.1, 0.06 + rr(0, 0.05))); ringOf(D, 12, 47, (x, z) => X.geyser(x, z, rr(10, 14), 1.9, 2.5, 0.20 + rr(0, 0.06))); ringOf(D, 16, 74, (x, z) => X.geyser(x, z, rr(9, 13), 1.8, 2.8, 0.36 + rr(0, 0.08)));
      if (hall.wave && hall.wave.slam) hall.wave.slam(D[0], D[2], 7.5, 3.0, 40, 8); X.shock(D[0], 4, D[2], 140, 1.1, 0.100); X.shock(D[0], 4, D[2], 40, 0.8, 0.050, 0.14); ripple(dx, dz, 3); X.chips(D[0], 0.2, D[2], 230, 40, 8); X.spark(D[0], 4, D[2], 420, 62, { life: 2.2, size: 0.12, r0: 4, bright: 1.4 });
      for (let i = 0; i < 16; i++) { const d = rr(16, 90), w = i / 16 * TAU; X.bolt(D[0] + sin(w) * d, 0, D[2] + cos(w) * d, rr(40, 130), rr(0.3, 0.6), rr(0, 0.45)); }
      X.lamp(D[0], 12, D[2], 70, 4.4, 3.4, 8.0, 0.55, 0.05); X.lamp(D[0], 24, D[2], 46, 2.0, 1.3, 4.0, 1.5, 0.10); shake(4.4); S.hits++; hurt('ball', 0.55, { x: D[0], y: 0, z: D[2], r: 27, dur: 0.25, push: 2 }); say('doom'); }
    if (b > 0.04 && first('spray')) SP.burst(blast[0] / Z, blast[2] / Z, 420, 10, 9, 8, 3.4);   // 水珠等停顿完才飞（不然会定在镜头前面）
    for (const [i, [w, R]] of [[0.13, 86], [0.31, 128]].entries()) if (b > w && first('r' + i)) { X.ring(blast[0], blast[2], R, 1.5 + 0.2 * i, 1.0 - 0.2 * i); shake(2.6 - 0.8 * i); }
    if (b > 0.6) S.zoom = 0; if (b > 0.55 && b < 2.3) X.rain(blast[0], blast[2], 62, num(110)); for (; b > 0 && dropAt < drops.length && b > drops[dropAt].t * pace; dropAt++) { const q = drops[dropAt], x = q.x / Z, z = q.z / Z; if (q.wet) { if (q.s > 0.6 || dropAt % 3 === 0) { splash(x, z, floor(12 + 22 * q.s), 3.2 + 0.8 * q.s, 1.4 + 0.4 * q.s, 1, 0.12 + 0.10 * q.s); ripple(x, z, 0.35 + 0.30 * q.s); } if (dropAt % 9 === 0 || q.s > 1.9) say('plop', undefined, [q.x, q.z]); } else X.chips(q.x, 0.5, q.z, floor(5 + 7 * q.s), 6, 0.6); }   // 炸出去的石头掉回湖里、砸在石台上
    if (t > D0.r && first('howl')) { const o = {}; head(o); say('howl'); shake(1.7); ripple(S.x, S.z, 2.6); X.shock(o.x * Z, o.y * Z, o.z * Z, 48, 1.2, 0.045); SP.burst(S.x, S.z, 180, 3.6, 7, 2, 2.4); } if (t > D0.end) { S.see = null; done(); }
  }

  // ───────── 星湖挪移 ─────────
  let spot = [0, 0, 0]; function where() {   // 挑一个离人不远、又跟现在不一样的地方
    const m = W(); if (!m) return hold(-S.x, S.z); let best = null, top = -9; for (let i = 0; i < 14; i++) { const w = rnd(0, TAU), r = rnd(7.4, 9.6), [x, z] = hold(m.x + sin(w) * r, m.z + cos(w) * r), d = hypot(x - m.x, z - m.z), v = -abs(d - 8.6) + 0.35 * min(8, hypot(x - S.x, z - S.z)); if (v > top) { top = v; best = [x, z]; } } return best; }
  function warp(t, dt) {
    const N1 = SCORE.warpIn.n1, S2 = N1 + 0.58, N2 = S2 + 1.21, k = t - N2, out = k > 0, D = out ? SCORE.warpOut : SCORE.warpIn, q = out ? k : t; if (first('side')) side(); if (t < 0.8) face(1.0, dt); stop(dt, 6); play(D, q, S.sd); limb(D, 'a', arm(S.sd), q, 0, out); limb(D, 'b', arm(-S.sd), q, 0, out);
    if (t > 0.20 && first('s1')) { spot = at(0, 3.55, 4.4); X.star(...spot, 2.7, real(N1 - 0.20)); say('slip', real(N1 - 0.20)); X.dim(0.72, real(N1 - 0.20)); } const boom = (id) => { tone('warp', spot); X.nova(...spot, 22); punch(id ? 1.0 : 0.6); X.dome(spot[0], spot[2], 58, 1.0, 0.7, 0.10); ringOf(spot, 12, 27, (x, z) => X.geyser(x, z, rr(6, 9), 1.6, 1.5, 0.08 + rr(0, 0.08))); tide(spot, 5, 1.4, 32, 2.5); shake(2.3); ripple(spot[0] / Z, spot[2] / Z, 2.6); for (let i = 0; i < 9; i++) { const w = i / 9 * TAU, r = 4.8; splash(spot[0] / Z + sin(w) * r, spot[2] / Z + cos(w) * r, 26, 3.4, 2.6, 1, 0.5); } say('slipout'); };
    if (t > N1 && first('n1')) boom(0); for (const [j, n] of [N1, N2].entries()) if (t > n + 0.69 && first('w' + j)) { X.flash(0.32); shake(0.9); }   // 球缩成一点的时候闪一下、震一下
   
    S.sc = t < N1 ? 1 : out ? ss(0.06, 0.24, k) : 1 - ss(0.05, 0.20, t - N1); S.pin = [spot[0] / Z, spot[1] / Z, spot[2] / Z]; if (S.sc < 0.01) S.gone = true;
    if (t > N1 + 0.32 && first('go')) { const [x, z] = S.spot || where(), m = W(); S.x = x; S.z = z; S.vx = S.vz = S.yv = 0; if (m) S.yaw = atan2(m.x - x, m.z - z); for (const f of F) { homeOf(f, f.at); f.yaw = S.yaw; f.t = 1; } }
    if (t > S2 && first('s2')) { spot = at(0, 3.55, 4.4); X.star(...spot, 2.7, real(N2 - S2)); say('slip', real(N2 - S2)); X.dim(0.72, real(N2 - S2)); }
    if (out && first('n2')) { boom(1); S.hits++; for (const f of F) if (f.k) land(f, 0.7); } if (k > D.end) done(0.3, 0.9);   // 一出来很快就接下一招
  }

  // ───────── 星光束 ─────────
  const hp = { x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: 1 };   //   先瞄着人的一边，射出来以后整道光从这边扫到那边；扫过的地方先溅水，半秒后一路炸开
  const SW = 0.40, HIT = 12, lo9 = Boolean(X.lo); let ray = null;
  // 闪电落在 (cx, cz) 外面 r0～r1 米；会挡住镜头的就换地方，换六次都不行就不放。回传落在哪
  const bolt9 = (cx, cz, r0, r1, h, life, wait = 0) => { const a = ray ? ray.a : S.yaw, K9 = [[S.x * Z, S.z * Z], ...[18, 40, 65].map((d) => [S.x * Z + sin(a) * d, S.z * Z + cos(a) * d])]; for (let i = 0; i < 6; i++) { const w = rr(0, TAU), d = rr(r0, r1), x = cx + sin(w) * d, z = cz + cos(w) * d; if (X.open(x, z, K9)) { X.bolt(x, 0, z, h, life, wait); return [x, z]; } } return null; }; function beam(t, dt) {
    if (first('side')) side(); const D = SCORE.beam, B = D.fire, L1 = 1.42, k = t - B, sw = S.sd * (k < 0 ? -ss(B - 0.5, B - 0.05, t) : k < L1 ? -1 + 2 * ss(0.02, L1, k) : 1 - ss(L1, L1 + 0.5, k)); if (t < B - 0.42) face(1.5, dt); else stop(dt, 9); stop(dt, 3); play(D, t, S.sd); P.yaw += sw * SW * 0.62; P.ny += sw * SW * 0.45; P.roll -= sw * 0.10; limb(D, 'a', arm(S.sd), t); limb(D, 'b', arm(-S.sd), t);
    head(hp); const g = ss(0.42, 2.0, t), M = [hp.x + hp.fx * 2.05 * Z, max(1.6, hp.y + (hp.fy * 2.05 - 0.30) * Z), hp.z + hp.fz * 2.05 * Z];   // 光球在嘴巴正前面，跟着头甩
    const wallOf = (a) => { const f = [sin(a), cos(a)], d = min(260, toWall(M[0], M[2], f[0], f[1], 9) || 90); return [M[0] + f[0] * d, 3.4, M[2] + f[1] * d, d]; };   // 看得到的光束一路射到墙上
    if (k < 0) { const hu = ss(B - 0.24, B - 0.05, t), cr = 1 - 0.80 * hu, r = dt / pace, num = (n) => floor(n * r + random()), sz = (0.4 + 4.6 * g) * cr, my = max(M[1], sz * 0.62); X.orb(0, M[0], my, M[2], sz, 1); X.charge(M[0], my, M[2], (0.3 + 2.3 * g) * (1 - 0.55 * hu) * ss(0.30, 0.50, t), real(B) + 0.3); S.zoom = -5 * g + 3 * hu;   // hu＝开火前那一瞬间：全部缩成一点，静一下
      if (t > 0.25 && hu < 0.3) { X.gather(M[0], my, M[2], 3.8 + 4.0 * g, r, 0.8 + 0.8 * g); X.suck(M[0], my, M[2], 52, num(320 * g)); const far = mix(66, 17, g); for (let i = num(11 * ss(0.4, 1.0, t)); i > 0; i--) { const w = rr(0, TAU), d = far * rr(0.85, 1.25); X.jet(M[0] + sin(w) * d, M[2] + cos(w) * d, rr(3.5, 6.5), 1.6 + 1.6 * g); }   // 一圈水柱越收越近
        if (random() < (2 + 6 * g) * r) { const p = bolt9(M[0], M[2], far * 0.9, far * 1.5, rr(22, 60), rr(0.22, 0.4)); if (p) { X.lamp(p[0], 6, p[1], 17, 1.9, 1.5, 3.8, 0.26); if (random() < 0.6) say('zap', random(), p); } } }
      if (t > 0.25 && first('g')) { say('gather', real(B - 0.3)); X.dim(0.80, real(B - 0.25)); } if (hu > 0 && first('hush')) { X.dim(0.95, real(0.24)); X.shock(M[0], my, M[2], 46, 0.40, -0.055); } if (t > 0.9 && first('l')) X.lamp(M[0], M[1], M[2], 19, 1.5, 1.1, 2.9, 0.1, real(B - 0.9)); if (t > B - 0.45 && first('aim')) { const m = W(); ray = { a: m ? atan2(m.x * Z - M[0], m.z * Z - M[2]) : S.yaw, L: m ? max(14, hypot(m.x * Z - M[0], m.z * Z - M[2])) : 40 }; } }
    if (k >= 0 && k < L1 + 0.12 && ray) {
      const a = ray.a + sw * SW, full = min(115, ray.L * M[1] / max(0.8, M[1] - 1.5)), E = [M[0] + sin(a) * full, 0.15, M[2] + cos(a) * full], q = (u) => [mix(M[0], E[0], u), mix(M[1], E[1], u), mix(M[2], E[2], u)];   // 飞到人那里时离地 1.5 米，再往后一点打进水里
      const V = wallOf(a), vd = V.pop(); if (first('fire')) { punch(0.9); X.orb(0, 0, 0, 0, 0); X.charge(0, 0, 0, 0); X.beam(M, E, 2.7, real(L1) + 0.35); X.ray(M, V, 5.4, real(L1) + 0.42); X.split(M[0], M[2], min(vd - 3, 105), 27, real(L1), lo9 ? 1 : 3);
        X.spark(...M, 380, 55, { life: 1.3, size: 0.16, r0: 3, bright: 1.4 }); X.lamp(...M, 40, 1.3, 0.9, 3.0, 0.5, 0.25); X.dome(M[0], M[2], 40, 0.9, 0.6); shake(S.far9 ? 1.8 : 4.0); S.hits++; say('beam'); X.flash(1.3); X.shock(...M, 120, 0.9, 0.095); X.shock(...M, 40, 0.6, 0.050, 0.12); S.zoom = S.far9 ? 0 : 9; for (let i = 0; i < 6; i++) bolt9(M[0], M[2], 24, 70, rr(34, 90), rr(0.25, 0.5), rr(0, 0.25)); }
      else { X.aim(M, E); X.rayTo(M, V); } if (k < L1) { S.shake = max(S.shake, S.far9 ? 0.8 : 1.5); S.zoom = S.far9 ? 0 : mix(9, 4, ss(0, L1, k)); const j9 = floor(k / 0.16); if (first('w9' + j9)) { X.spark(V[0], V[1] + 3, V[2], 90, 34, { life: 1.1, size: 0.15, r0: 4, bright: 1.3 }); X.jet(V[0] - sin(a) * 9, V[2] - cos(a) * 9, rr(12, 16), 2.4); } }   // 射到墙上的地方：星屑往外喷、墙脚的水冲起来
      for (let i = 0; i < 18; i++) if (k > 0.03 + i * 0.012 && first('j' + i)) { const d = 7 + full * i / 17, x = M[0] + sin(a) * d, z = M[2] + cos(a) * d; if (wet(x / Z, z / Z)) X.geyser(x, z, 5 + 3 * i / 17, 1.3, 0.6); }   // 射出去那一下：光底下的水一路炸开
      for (let i = 0; i < HIT; i++) if (k > L1 * (i + 0.5) / HIT && first('x' + i)) { for (const [d, w] of [[0.42, 0.40], [0.74, 0.54]]) { const x = M[0] + sin(a) * ray.L * d, z = M[2] + cos(a) * ray.L * d, big = rr(0.85, 1.2); if (wet(x / Z, z / Z)) { X.geyser(x, z, 5, 1.1, 1.2); X.geyser(x, z, 10 * big, 2.0, 1.7, w); } if (i % 2 === 0 || d < 0.5) { hurt('ball', 0.11, { x, y: 1.9, z, r: 3.6 * big, wait: w + 0.03, dur: 0.14, push: 0.5 }); X.spark(x, 1.5, z, 46, 24, { life: 0.8, size: 0.11, up: 9, r0: 1.5, delay: w, bright: 1.3 }); } X.chips(x, 0.2, z, 12, 16, 2.5); ripple(x / Z, z / Z, 1.4); if (d < 0.5 && i % 2) X.lamp(x, 4, z, 24, 2.3, 1.2, 3.4, 0.5, 0.05, w); if (i % 4 === 1 && d > 0.5) { X.shock(x, 3, z, 28, 0.7, 0.035, w); X.ring(x, z, 26, 1.2, 0.9); } } } }
    if (k > 0.35 && first('chain')) { say('pops', 1); say('surge', 1); tide(at(0, 0, 14), 4, 1.5, 32, 3); } if (k > 0.62 && first('sh')) shake(2.3); if (k > 0.95 && first('chain2')) { say('pops', 0.9); shake(2.2); }
    if (k > L1 + 0.30 && ray && first('last')) {   // 收尾：光束停下来的那一头整个炸开（只看得到，打人照旧）
      const a = ray.a + S.sd * SW, w = wallOf(a), d = max(30, min(w[3] - 24, ray.L * 1.2)), C = [M[0] + sin(a) * d, 0, M[2] + cos(a) * d]; X.flash(1.0); X.dome(C[0], C[2], 60, 1.0, 0.9); X.pillar(C[0], C[2], 4.4, 260, 1.15); if (wet(C[0] / Z, C[2] / Z)) { X.jet(C[0], C[2], 17, 2.3); X.jet(C[0] + 5, C[2] - 4, 12, 1.9, 0.10); } ringOf(C, 7, 20, (x, z) => X.jet(x, z, rr(7, 9), 1.5, 0.05 + rr(0, 0.08)));
      X.spark(C[0], 5, C[2], 380, 58, { life: 1.9, size: 0.13, r0: 4, bright: 1.4 }); X.chips(C[0], 0.3, C[2], 160, 34, 7); X.lamp(C[0], 12, C[2], 56, 1.0, 0.65, 2.3, 0.6, 0.05); X.shock(C[0], 5, C[2], 120, 1.0, 0.085); for (let i = 0; i < 9; i++) bolt9(C[0], C[2], 10, 60, rr(40, 110), rr(0.28, 0.5), rr(0, 0.35)); shake(S.far9 ? 1.8 : 4.2); say('crash', 1, [C[0], C[2]]); say('surge', 1, [C[0], C[2]]); S.zoom = S.far9 ? 0 : 7; }
    if (k > L1 + 0.42) X.airy(ss(L1 + 0.42, L1 + 0.85, k)); if (k > L1 + 0.75) S.zoom = 0; if (t > D.end) done();
  }

  const tinted = (f) => (t, dt) => { f(t, dt); if (S.hue === S.mode && t < 1.3) tone(S.mode); };   // 身体还在转向人的时候，颜色的方向跟着转
  return { trail: tinted(trail), cross: tinted(cross), cluster: tinted(cluster), rings: tinted(rings), press: tinted(press), warp: tinted(warp), beam: tinted(beam), fx: { ringOf, line, tide, punch, wet } };
}
