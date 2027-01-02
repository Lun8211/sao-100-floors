// kingform.js — 王的两种样子，和「蜕变」（2026-12-27）
//   平常＝kingshape.js（月白、玉绿，素的）；蜕变后＝kingshape2.js（彩窗，华丽的）。两层外壳穿在同一副骨头上，平常只画一层
//   蜕变：一道光从胸口往外走，走过的地方旧壳一片片剥成花瓣飞走、底下露出彩窗；彩玻璃从翅膀根一路长到翅尖
//   交给招式（kingmorph.js）的：K.formNo（0 平常、1 蜕变后）、K.form(0|1)＝马上换、K.morph(k, 裂缝多亮, 裂缝爬到哪, 刚露出来多亮)＝剥到哪（0～1.2）、K.back()＝自己慢慢变回平常、K.petal＝花瓣（petal.js）
import * as ONE from './kingshape.js';
import * as TWO from './kingshape2.js';
import { dress } from './kingskin.js';
import { buildPetals } from './petal.js';
import { buildFlair } from './kingflair.js';
const { min, max, hypot, random, floor } = Math, rr = (a, b) => a + (b - a) * random(), clamp = (x, a = 0, b = 1) => min(b, max(a, x));

export function buildForms({ AI, lair, SH, flow, lo = false, data = null }) {
  const { K, S } = AI, L = [ONE, TWO].map((m, i) => dress({ R: { AI, lair, SH } }, m, { lo, data: data && data[i] })), Z = L.map((q) => q.skin);
  K.levels = () => Z.map((q) => q.levels); K.thin = (on) => { for (const q of Z) q.thin(on); }; K.dist = (d) => { for (const q of Z) q.dist(d); }; K.deep = (v) => { for (const q of Z) q.deep(v); };
  const PT = buildPetals({ lair, lo, U: K.U, uniforms: { uPane: L[1].uPane, uPn: { value: 1 }, uRim: { value: L[0].skin.uRim.clone().set(0.35, 0.22, lo ? 0.30 : 0, 0) }, uHueK: L[1].mesh.material.uniforms.uHueK, uTint: L[0].uTint } }); PT.wire(flow);
  let mo = 0, rev = 0, cut = [0, 0];   // mo＝1 正在蜕变；rev＝正在变回去（剩几成）；cut＝花瓣、玻璃片洒到第几个
  let heavy = false, two = false; const slim = () => { for (const q of Z) q.slim(heavy || two); }; K.slim = (v) => { heavy = Boolean(v); slim(); };   // 省一级：蜕变（两层壳一起画）、或整格快到 150 万个三角形的时候（bossroom.js 的 load）
  const show = (a, b) => { for (const [i, v] of [a, b].entries()) { if (v && !Z[i].on) L[i].fresh(); Z[i].on = Boolean(v); if (!v) L[i].hide(); } two = Boolean(a && b); slim(); };
  K.form = (i) => { mo = rev = 0; K.formNo = i; K.skin = Z[i]; for (const q of Z) q.mo.set(0, 0, 0, 0); show(i === 0, i === 1); };

  // 花瓣从哪里剥下来：旧壳表面挑几百个点（照离胸口多远排好），光走到哪就从哪飞；玻璃片从新翅膀飞
  const pick = (D, n, ok) => { const { position: P, aT: T, aW: W, aL: A, aK: C, normal: N } = D.g.attributes, m = P.count, o = []; let s = 11; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; for (let t = 0; t < n * 40 && o.length < n; t++) { const v = floor(rnd() * m); if (!ok(C.array[v * 4], T.array[v])) continue; o.push({ m: A.array[v * 2] / 65535, p: [P.getX(v), P.getY(v), P.getZ(v)], n: [N.getX(v), N.getY(v), N.getZ(v)], a: T.array[v], b: W.array[v * 4], w: W.array[v * 4 + 1] }); } return o.sort((x, y) => x.m - y.m); };
  const FROM = [pick(L[0].D, lo ? 120 : 380, (k) => k === 217 || k === 218 || k === 219), pick(L[1].D, lo ? 40 : 170, (k) => k === 214)];
  const where = (B, q) => { const f = (o, v, w) => [0, 4, 8].map((r) => B[o + r] * v[0] + B[o + r + 1] * v[1] + B[o + r + 2] * v[2] + B[o + r + 3] * w), at = (v, w) => { const a = f(q.a * 12, v, w); if (q.w <= 0) return a; const b = f(q.b * 12, v, w); return a.map((x, i) => x + (b[i] - x) * q.w); }; return [at(q.p, 1), at(q.n, 0)]; };
  const shed = (k) => { const c = [S.x * AI.size, 7 + (S.alt || 0) * AI.size, S.z * AI.size];
    for (const [j, kind] of ['petal', 'glass'].entries()) { const F = FROM[j], B = Z[j].BM; for (; cut[j] < F.length && F[cut[j]].m < k; cut[j]++) { const [p, n] = where(B, F[cut[j]]), l = hypot(...n) || 1, d = p.map((x, i) => x - c[i]), e = hypot(...d) || 1, v = j ? rr(5, 13) : rr(4, 11); PT.emit(1, kind, () => ({ p, v: [0, 1, 2].map((i) => (n[i] / l * 0.5 + d[i] / e * 0.7) * v + (i === 1 ? rr(2, 6) : rr(-1.5, 1.5))), s: j ? rr(0.7, 1.5) : rr(0.8, 1.7), life: j ? rr(1.6, 3.2) : rr(4.5, 9) })); } } };
  K.morph = (k, crack = 0, reach = 0, glow = 1) => { if (!mo) { mo = 1; cut = [0, 0]; rev = 0; show(true, false); } const on = k > 0.001; if (on && !Z[1].on) show(true, true); Z[0].mo.set(k, 1, crack, reach); Z[1].mo.set(k, 2, glow, 0); if (on) shed(k); if (k >= 1.16) { K.form(1); } };
  // 出场：k＝拼到哪（0 完全没有、1.16 全部好了）；边边发金光
  K.weave = (k) => { if (!Z[0].on || Z[1].on) show(true, false); if (k >= 1.16) Z[0].mo.set(0, 0, 0, 0); else Z[0].mo.set(max(0.0001, k), 2, 0.9, 0); };
  K.back = () => { if (K.formNo && !rev) { rev = 1; } };
  K.petal = PT; K.form(0);
  const api = {
    PT, skins: L, fx: () => [ONE, TWO].filter((m, i) => Z[i].on && m.FX).map((m) => m.FX), tris: L.map((q) => q.tris),
    frame(t) { for (const [i, q] of L.entries()) if (Z[i].on) q.frame(t); },
    step(dt, t) {
      if (rev) { rev = max(0, rev - dt / 1.1); const k = 1.12 * rev; if (!Z[0].on) show(true, true); Z[1].mo.set(k, 2, 0.6, 0); Z[0].mo.set(k, 1, 0, 0); if (!rev) K.form(0); }
      if (S.see && S.mode === 'press') PT.hole(S.see[0], S.see[1], S.see[2], clamp(S.tun || 0) * 0.55); else PT.hole(0, 0, 0, 0); FL.step(dt, t); PT.step(dt, t);
    },
    off() { PT.off(); K.form(0); },
  };
  const FL = buildFlair({ AI, forms: api, lo }); return api;
}
