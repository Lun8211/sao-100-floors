// concliff.js — 第 61 层 針葉島：外圈断崖、海蚀柱走近看的细版（2026-12-29）
//   一段断崖的柱子并成一整块再雕（concarve.js 的 cliffShape），在另外一条线（Worker）算好才交给 conrock.js 换上去，主程式不用停
//   那条线开不起来 → 回主程式自己一点一点算（一次五毫秒），画面一样。这个档自己就是那条线的程式（最下面）；所以不能引用 three
import { carveRock, cliffShape } from './concarve.js';
import { CI, at, coniH } from './conplan.js';

const { PI, cos, max, min, pow, round, sin, sqrt } = Math, TAU = PI * 2, cl = (x, a = 0, b = 1) => min(b, max(a, x)), mix = (a, b, t) => a + (b - a) * t;
const DIRS = Array.from({ length: 10 }, (_, k) => [cos((k / 10) * TAU + 0.2), sin((k / 10) * TAU + 0.2)]), STEP = [2, 4.5, 9, 18];
// 一段：q＝{ L 柱子清单, e 几米一格, dip 岩层往哪斜 }，G＝{ a 每一米有多高（盖上石头以后）, r 半边几格 }；写成生成器，叫的人决定什么时候让开
export function* cliffJob(q, G) {
  const S = cliffShape(q.L, q.dip, at), b = { p: [], n: [], i: [], w: [], c: [] }; yield* carveRock(S, q.e, coniH, b, 0);
  const n = b.p.length / 3, C = new Uint8Array(n * 3), N = G.r * 2 + 1, hi = (x, z) => { const i = round(x - CI.x) + G.r, j = round(z - CI.z) + G.r; return i < 0 || j < 0 || i >= N || j >= N ? -40 : G.a[j * N + i]; };
  for (let v = 0; v < n; v++) {   // 顶点颜色：红＝看得到几成天 × 缝里多暗、绿＝离地多高、蓝＝多凸（跟 conrock.js 的 tint 同一套）
    const k = v * 3, nx = b.n[k], ny = b.n[k + 1], nz = b.n[k + 2], X = b.p[k], Y = b.p[k + 1], Z = b.p[k + 2], x = X + nx * 2.4, y = Y + ny * 0.6 + 0.6, z = Z + nz * 2.4; let W = 0, A = 0;   // 往外站 2.4 米才看天：雕过的面比原来的柱子凹，贴着算会以为自己埋在石头里
    for (const [dx, dz] of DIRS) { const w = max(0, 0.42 * ny + 0.42 + (nx * dx + nz * dz) * 0.95); if (w <= 0) continue; let m = 0; for (const d of STEP) { const h = hi(x + dx * d, z + dz * d) - y; if (h > 0) { const e = h / sqrt(h * h + d * d); if (e > m) m = e; } } W += w; A += w * (1 - m); }
    let o = 0; for (const [d, w] of [[0.7, 0.42], [1.7, 0.34], [3.4, 0.24]]) o += w * cl((d - S.f(X + nx * d, Y + ny * d + d * 0.25, Z + nz * d, true) * 1.12) / d);   // 石头自己的缝、凹处
    C[k] = round(69 * mix(0.46, 1.16, pow(W ? A / W : 0.4, 0.8) * (1 - 0.46 * o))); C[k + 1] = round(69 * cl((Y - coniH(X, Z)) / 1.5)); C[k + 2] = round(138 * cl(b.c[v])); if (v % 200 === 199) yield;
  }
  // 浪花：石头跟水面相交的那条线，往外铺一条带子（inn＝伸进石头里半米，才不会有缝）；u＝离石头多远（0～1）
  const fp = [], fu = []; if (q.foam) for (let i = 0; i < b.i.length; i += 3) {
    const E = []; for (let k = 0; k < 3; k++) { const a = b.i[i + k] * 3, c = b.i[i + (k + 1) % 3] * 3, ya = b.p[a + 1] - 0.12, yc = b.p[c + 1] - 0.12; if (ya < 0 === yc < 0) continue; const t = ya / (ya - yc), nx = mix(b.n[a], b.n[c], t), nz = mix(b.n[a + 2], b.n[c + 2], t), l = sqrt(nx * nx + nz * nz); if (l < 0.2) break; E.push([mix(b.p[a], b.p[c], t), mix(b.p[a + 2], b.p[c + 2], t), nx / l, nz / l]); } if (E.length !== 2 || coniH(E[0][0], E[0][1]) > 0.6) continue;
    const w = (e) => 1.7 + 0.9 * sin(e[0] * 0.31 + e[1] * 0.17) + 0.6 * sin(e[0] * 0.83 - e[1] * 0.71), V = E.flatMap((e) => [[e[0] - e[2] * 0.5, e[1] - e[3] * 0.5, 0], [e[0] + e[2] * w(e), e[1] + e[3] * w(e), 1]]); for (const k of [0, 1, 2, 2, 1, 3]) { fp.push(V[k][0], 0.14, V[k][1]); fu.push(V[k][2]); }
  }
  const nn = new Int16Array(n * 3); for (let i = 0; i < nn.length; i++) nn[i] = b.n[i] * 32767; return { p: Float32Array.from(b.p), n: nn, c: C, i: n > 65535 ? Uint32Array.from(b.i) : Uint16Array.from(b.i), fp: Float32Array.from(fp), fu: Float32Array.from(fu) };
}
let LINE = null, no = 0, bye = 0, dead = false; const wait = new Map();
const idle = () => { clearTimeout(bye); bye = setTimeout(() => { if (LINE && !wait.size) { LINE.terminate(); LINE = null; } }, 20000); };   // 二十秒没事就关掉
const lost = () => { dead = true; if (LINE) LINE.terminate(); LINE = null; for (const [n, q] of wait) { wait.delete(n); q(null); } };
export async function cliffGeo(q, G, rest) {   // 主程式叫的
  if (!dead && typeof Worker !== 'undefined') {
    try {
      clearTimeout(bye); let first = false; if (!LINE) { LINE = new Worker(new URL('./concliff.js', import.meta.url), { type: 'module' }); first = true; LINE.onmessage = (e) => { const f = wait.get(e.data.n); if (!f) return; wait.delete(e.data.n); f(e.data.r); if (!wait.size) idle(); }; LINE.onerror = lost; }
      const n = ++no, r = await new Promise((ok) => { wait.set(n, ok); LINE.postMessage({ n, q, G: first ? G : null }); }); if (r) return r;
    } catch (e) { lost(); }
  }
  const g = cliffJob(q, G); let a = performance.now(); for (;;) { const s = g.next(); if (s.done) return s.value; if (performance.now() - a > 5) { await rest(); a = performance.now(); } }
}
if (typeof document === 'undefined' && typeof WorkerGlobalScope !== 'undefined' && self.location.pathname.endsWith('/concliff.js')) {
  let G = null; self.onmessage = (e) => { const { n, q } = e.data; if (e.data.G) G = e.data.G; let r = null; try { const g = cliffJob(q, G); let s; do s = g.next(); while (!s.done); r = s.value; } catch (x) { r = null; } self.postMessage({ n, r }, r ? [r.p.buffer, r.n.buffer, r.c.buffer, r.i.buffer, r.fp.buffer, r.fu.buffer] : []); };
}
