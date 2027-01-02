// 第 61 层修道院的「搭积木工具」：墙（窗是真的挖进去的洞）、扶壁、飞扶壁、小尖塔、栏杆、屋顶、圆塔……
// 2026-12-23：照 1877 年 Corroyer 的平面图（公有领域）量的尺寸盖
// 座标全部用真实的米：x＝往东、z＝往南、y＝比教堂地面高多少（教堂地面＝0）；放进游戏时再一起放大（abbey.js）
// 每个顶点带：aAU＝墙面上几米（横、竖）、aAM＝[料编号, 遮暗, 色差, 随机数]、aAV＝[离墙脚多高, 离墙顶多少]
import * as THREE from 'three';

// 料编号（abbeymat.js 照这个上色）
export const M = { ASH: 0, RUB: 1, SLATE: 2, LEAD: 3, GOLD: 4, GLASS: 5, WOOD: 6, DARK: 7, CARVE: 8, PAVE: 9, GRASS: 10, PIERCE: 11, ROCK: 12, COPPER: 13, FARWIN: 14, LEAF: 15 };

const hash = (n) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
const V2 = (p) => new THREE.Vector2(p[0], p[1]);

// lod 0＝近看（全部做）、1＝远看（省面：不挖洞、不做小零件）
// 运货滑道（圣米歇尔山的 poulain：监狱时代拿大木轮把粮食拉上去的石坡）：从住所下面的拱洞一路直下，落到最下层花园的地上
//   a 上头、b 下头 [东, 南]；ha / hb 两头的石面多高；hw 石面半宽、cu 两边矮墙多厚（都是修道院米）。abbeyparts.js 盖它，abbeybase.js 的挡土墙、树、草坡让开它
export const RAMP = { a: [-25.5935, 24.1572], b: [-29.204, 44.769], ha: -9.6, hb: -44.38, hw: 1.0, cu: 0.47 };
// 这一点在滑道的哪里：t 从上头往下走了几米（全长 L）、o 离中线多远（有正负）、h 那里的石面多高
export function rampAt(x, z) {
  const { a, b, ha, hb } = RAMP, L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L, t = (x - a[0]) * dx + (z - a[1]) * dz;
  return { t, L, o: (z - a[1]) * dx - (x - a[0]) * dz, h: ha + (hb - ha) * Math.max(0, Math.min(1, t / L)) };
}
export function makeKit(lod = 0) {
  const FAR = lod > 0;
  const P = [], N = [], U = [], A = [], W = [], R = [], I = [], wins = [], stat = {};
  const st = { m: M.ASH, ao: 1, t: 0.5, foot: -26, top: 1e3, seed: 0, rc: 0 };   // rc＝1：正在做窗洞、门洞里面（记凹多深，里面太阳照得少）
  let cnt = 0, sd = 1;
  const marks = [];   // 远看那一整份：从第几个顶点起是第几块（走近时把那块淡掉）
  const mark = (i) => { marks.push([cnt, i]); };
  const set = (o) => { Object.assign(st, o); return K; };
  const withSt = (o, fn) => { const s0 = { ...st }; Object.assign(st, o); const r = fn(); Object.assign(st, s0); return r; };
  const rnd = () => hash(sd++ * 1.317);
  function vtx(p, n, u, v, ao = 1) {
    P.push(p[0], p[1], p[2]); N.push(n[0], n[1], n[2]); U.push(u, v);
    A.push(st.m, Math.max(0, Math.min(255, st.ao * ao * 255)), Math.max(0, Math.min(255, st.t * 255)), st.seed);
    W.push(p[1] - st.foot, st.top - p[1]); if (!FAR) R.push(p.ro ? p.ro[0] : 0, p.ro ? p.ro[1] : 0, p.ro && st.rc ? Math.hypot(p.ro[0], p.ro[1]) : 0);
    return cnt++;
  }
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const lerp = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
  function newell(p) {
    let x = 0, y = 0, z = 0;
    for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; x += (a[1] - b[1]) * (a[2] + b[2]); y += (a[2] - b[2]) * (a[0] + b[0]); z += (a[0] - b[0]) * (a[1] + b[1]); }
    return norm([x, y, z]);
  }
  // 这个朝向的面，贴图横的、竖的往哪走
  function axes(n) {
    const l = Math.hypot(n[0], n[2]);
    if (l < 0.05) return [[1, 0, 0], [0, 0, -1]];
    const t = [n[2] / l, 0, -n[0] / l];
    return [t, cross(n, t)];
  }
  // 一片平的凸多边形（从外面看逆时针）；ao 可以给每个角一个
  function face(p, o = {}) {
    const n = o.n || newell(p), [t, b] = axes(n), i0 = cnt;
    const t0 = st.t, s0 = st.seed;   // ts / ss：每个角自己的 t（草多还是石头多）、seed（岩坡用），草和石头的交界才不会是三角形的硬边
    p.forEach((q, i) => { if (o.ts) st.t = o.ts[i]; if (o.ss) st.seed = o.ss[i]; vtx(q, o.ns ? o.ns[i] : n, o.uv ? o.uv[i][0] : dot(q, t), o.uv ? o.uv[i][1] : dot(q, b), Array.isArray(o.ao) ? o.ao[i] : o.ao ?? 1); if (o.off) { W[W.length - 2] = o.off[i][0]; W[W.length - 1] = o.off[i][1]; } });
    st.t = t0; st.seed = s0;
    for (let i = 1; i + 1 < p.length; i++) I.push(i0, i0 + i, i0 + i + 1);
  }
  const quad = (a, b, c, d, o) => face([a, b, c, d], o);
  function faceO(p, ref, o = {}) {   // 不确定绕向时用：自动朝着远离 ref 的那边
    const n = newell(p), c = p.reduce((s, q) => [s[0] + q[0] / p.length, s[1] + q[1] / p.length, s[2] + q[2] / p.length], [0, 0, 0]);
    face(dot(n, sub(c, ref)) < 0 ? p.slice().reverse() : p, o);
  }
  // 平面上带洞的多边形：outline / holes 用 [u, h]，at(u, h) → 立体位置
  function flat(outline, holes, at, o = {}) {
    const all = [...outline, ...holes.flat()], tr = THREE.ShapeUtils.triangulateShape(outline.map(V2), holes.map((h) => h.map(V2)));
    const q0 = at(...outline[0]), n = o.n || newell(outline.map((q) => at(q[0], q[1]))), [t, b] = axes(n), i0 = cnt; void q0;
    for (const q of all) { const w = at(q[0], q[1]); vtx(w, n, dot(w, t), dot(w, b), o.ao ?? 1); }
    for (const [i, j, k] of tr) {
      const [a, c, d] = [all[i], all[j], all[k]], ar = (c[0] - a[0]) * (d[1] - a[1]) - (d[0] - a[0]) * (c[1] - a[1]);
      if (Math.abs(ar) < 1e-9) continue;
      if (ar > 0) I.push(i0 + i, i0 + j, i0 + k); else I.push(i0 + i, i0 + k, i0 + j);
    }
  }
  // ---------- 窗、门洞的轮廓（[u, h]，逆时针）----------
  //   k：rect 方、lan 尖拱（r＝弧的半径是宽的几倍，1＝等边尖拱）、arc 半圆拱、seg 平拱、round 圆
  function contour(k, u, h, w, H, r = 1, q = FAR ? 2 : 5) {
    const a = w / 2, out = [];
    if (k === 'round') { const m = FAR ? 8 : 20; for (let i = 0; i < m; i++) { const t = (i / m) * Math.PI * 2; out.push([u + a * Math.cos(t), h + a + a * Math.sin(t)]); } return out; }
    out.push([u - a, h], [u + a, h]);
    if (k === 'rect') { out.push([u + a, h + H], [u - a, h + H]); return out; }
    if (k === 'lan') {
      const R = w * r, ap = Math.sqrt(Math.max(0.01, R * R - (R - a) * (R - a))), hs = Math.max(h + 0.05, h + H - ap), th = Math.atan2(ap, R - a);
      for (let i = 0; i <= q; i++) { const t = (i / q) * th; out.push([u + a - R + R * Math.cos(t), hs + R * Math.sin(t)]); }
      for (let i = q - 1; i >= 0; i--) { const t = (i / q) * th; out.push([u - a + R - R * Math.cos(t), hs + R * Math.sin(t)]); }
      return out;
    }
    const rise = k === 'seg' ? w * 0.18 : a, hs = h + H - rise, m = q * 2, R = (a * a + rise * rise) / (2 * rise), th = Math.asin(Math.min(1, a / R));
    for (let i = 0; i <= m; i++) { const t = th - (i / m) * 2 * th; out.push([u + R * Math.sin(t), hs + rise - R + R * Math.cos(t)]); }
    return out;
  }
  // 顺着一条线（墙面座标）做一根石条：正面 + 两边
  function bar(F, pts, w, o0, o1, close = false, ends = false) {
    const m = pts.length, hw = w / 2, off = [];
    for (let i = 0; i < m; i++) {
      const a = pts[close ? (i - 1 + m) % m : Math.max(0, i - 1)], b = pts[close ? (i + 1) % m : Math.min(m - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
      off.push([-dy / l, dx / l]);
    }
    const seg = close ? m : m - 1;
    for (let i = 0; i < seg; i++) {
      const j = (i + 1) % m, a = pts[i], b = pts[j], na = off[i], nb = off[j];
      const L0 = [a[0] + na[0] * hw, a[1] + na[1] * hw], L1 = [b[0] + nb[0] * hw, b[1] + nb[1] * hw], R0 = [a[0] - na[0] * hw, a[1] - na[1] * hw], R1 = [b[0] - nb[0] * hw, b[1] - nb[1] * hw];
      quad(F.at(...R0, o1), F.at(...R1, o1), F.at(...L1, o1), F.at(...L0, o1));
      quad(F.at(...L0, o1), F.at(...L1, o1), F.at(...L1, o0), F.at(...L0, o0), { ao: 0.7 });
      quad(F.at(...R1, o1), F.at(...R0, o1), F.at(...R0, o0), F.at(...R1, o0), { ao: 0.7 });
    }
    if (ends && !close) for (const [i, j] of [[0, 1], [m - 1, m - 2]]) { const a = pts[i], n = off[i], L0 = [a[0] + n[0] * hw, a[1] + n[1] * hw], R0 = [a[0] - n[0] * hw, a[1] - n[1] * hw]; faceO([F.at(...L0, o0), F.at(...R0, o0), F.at(...R0, o1), F.at(...L0, o1)], F.at(pts[j][0], pts[j][1], (o0 + o1) / 2), { ao: 0.8 }); }   // 两头的端面
  }
  const lanTop = (w, r = 1) => { const R = w * r; return Math.sqrt(R * R - (R - w / 2) * (R - w / 2)); };
  // 窗里的石头花格（fill）：none、cross 十字、mull 一根竖的、g2 两个小尖拱 + 圆、g3 / g4 火焰式花格、bars 铁条
  function tracery(F, op, dep) {
    const { u, h, w, H, fill, r = 1 } = op, b = op.bw || Math.max(0.09, w * 0.055), o0 = -dep, o1 = -dep + 0.2;
    if (!fill || fill === 'none') return;
    withSt({ m: M.CARVE, ao: 0.92 }, () => {
      if (fill === 'cross') { bar(F, [[u, h], [u, h + H]], b, o0, o1); bar(F, [[u - w / 2, h + H * 0.58], [u + w / 2, h + H * 0.58]], b, o0, o1); return; }
      if (fill === 'mull') { bar(F, [[u, h], [u, h + H]], b, o0, o1); return; }
      const n = fill === 'g2' ? 2 : fill === 'g3' ? 3 : 4, lw = w / n, hs = h + H - lanTop(w, r), hl = hs - (n > 2 ? lw * 0.1 : lw * 0.35);
      for (let i = 1; i < n; i++) bar(F, [[u - w / 2 + lw * i, h], [u - w / 2 + lw * i, hl]], b, o0, o1);
      if (H > 7) for (const t of [0.36, 0.7]) bar(F, [[u - w / 2, h + (hl - h) * t], [u + w / 2, h + (hl - h) * t]], b * 0.55, o0, o1 - 0.05);
      const ap = lanTop(lw);
      for (let i = 0; i < n; i++) {
        const x0 = u - w / 2 + lw * i, xc = x0 + lw / 2, pts = [];
        for (let k = 0; k <= 4; k++) { const t = (k / 4) * (Math.PI / 3); pts.push([x0 + lw - lw + lw * Math.cos(t), hl + lw * Math.sin(t)]); }
        const mir = pts.slice(0, -1).reverse().map((q) => [2 * xc - q[0], q[1]]);
        bar(F, [...pts, ...mir], b * 0.8, o0, o1 - 0.03);
      }
      const ring = (x, y, rr, m = 12) => bar(F, Array.from({ length: m }, (_, i) => [x + rr * Math.cos((i / m) * 6.2832), y + rr * Math.sin((i / m) * 6.2832)]), b * 0.7, o0, o1 - 0.03, true);
      if (n === 2) ring(u, hl + ap + lw * 0.32, lw * 0.4);
      else {
        // 火焰式：每两个小尖拱上面一颗水滴（S 形两条弧合起来），最顶上再一颗大的
        const drop = (x, y, a, hh, lean) => {
          const L = [], R = [];
          for (let k = 0; k <= 6; k++) { const t = k / 6, wv = Math.sin(t * Math.PI) * a * (1 - 0.35 * t), sx = lean * Math.sin(t * Math.PI * 0.5) * a; L.push([x - wv + sx, y + hh * t]); R.push([x + wv + sx, y + hh * t]); }
          bar(F, L, b * 0.65, o0, o1 - 0.04); bar(F, R, b * 0.65, o0, o1 - 0.04);
        };
        for (let i = 1; i < n; i++) drop(u - w / 2 + lw * i, hl + ap * 0.35, lw * 0.36, lw * 1.35, i * 2 === n ? 0 : (i * 2 < n ? 0.35 : -0.35));
        const y2 = hl + ap * 0.35 + lw * 1.15;
        if (n === 4) { drop(u - lw * 0.5, y2, lw * 0.34, lw * 1.0, 0.4); drop(u + lw * 0.5, y2, lw * 0.34, lw * 1.0, -0.4); } else drop(u, y2, lw * 0.4, lw * 0.95, 0);
      }
    });
  }
  // 一扇窗 / 一个门洞：洞的侧边、外圈斜边、玻璃、花格、窗外一圈凸起的石框
  function opening(F, op) {
    const { k = 'rect', u, h, w, H = w, r = 1, sp = 0, dep = 0.55, glass = true, hood = 0, lit = true } = op;
    st.seed = 1 + Math.floor(rnd() * 254);
    const see = op.see, c1 = contour(k, u, h, w, H, r);
    if (glass && lit && !see && !op.blind) { const p = F.at(u, h + H * 0.5, 0.25); wins.push([p, Math.min(w, H), w * H]); }
    if (FAR && op.blind) { withSt({ ao: sp + dep > 0.8 ? 0.77 : 0.8 }, () => face(c1.map((q) => F.at(q[0], q[1], 0.04)))); (op.sub || []).forEach((q) => opening(F, q)); return; }
    if (FAR && !op.cut) {   // cut：远看也真的挖空（大门的门洞）
      withSt({ m: see || !glass ? M.DARK : M.FARWIN, ao: 1 }, () => { face(c1.map((q) => F.at(q[0], q[1], 0.07)), { uv: c1.map((q) => [(q[0] - u) / w + 0.5, (q[1] - h) / H]) }); });
      return;
    }
    const rc0 = st.rc; st.rc = 1;
    const c0 = sp > 0 ? contour(k, u, h - sp * 0.5, w + sp * 2, H + sp * 1.5, r) : c1;
    if (sp > 0) for (let i = 0; i < c1.length; i++) { const j = (i + 1) % c1.length; quad(F.at(...c0[i]), F.at(...c0[j]), F.at(...c1[j], -sp), F.at(...c1[i], -sp), { ao: 0.88 }); }
    const d0 = -sp, d1 = -sp - dep;
    for (let i = 0; i < c1.length; i++) { const j = (i + 1) % c1.length; quad(F.at(...c1[i], d0), F.at(...c1[j], d0), F.at(...c1[j], d1), F.at(...c1[i], d1), { ao: [0.8, 0.8, 0.42, 0.42] }); }
    if (!see) {
      if (op.blind) withSt({ m: op.blind === true ? st.m : op.blind, ao: 0.82 }, () => {
        const inner = (op.sub || []).map((q) => ({ dep: 0.4, ...q }));
        const F2 = { at: (a, b, o = 0) => F.at(a, b, o + d1), n: F.n, L: F.L };
        flat(c1, inner.map((q) => contour(q.k || 'rect', q.u, (q.h) - (q.sp || 0) * 0.5, q.w + (q.sp || 0) * 2, (q.H || q.w) + (q.sp || 0) * 1.5, q.r || 1)), (a, b) => F.at(a, b, d1), {});
        inner.forEach((q) => opening(F2, q));
      });
      else withSt({ m: op.wood ? M.WOOD : glass ? M.GLASS : M.DARK, ao: 1, t: op.wood ? op.wood - 1 : op.gt ?? st.t }, () => flat(c1, [], (a, b) => F.at(a, b, d1 + 0.02)));
      if (!op.blind) tracery(F, op, -d1);
    }
    if (hood && !FAR) withSt({ m: M.CARVE }, () => {   // 窗外凸起的石框（只有拱那一段，底下收在两边）
      const g = 0.12 + sp, cc = contour(k, u, h, w + g * 2, H + g, r).slice(1), pts = k === 'rect' ? [[u - w / 2 - g, h], [u - w / 2 - g, h + H + g], [u + w / 2 + g, h + H + g], [u + w / 2 + g, h]].reverse() : cc.concat([[u - w / 2 - g, h]]);
      const cut = pts.filter((q) => q[1] > h + (H - (k === 'rect' ? H : w)) * 0.75 - 0.2 || k === 'rect');
      if (cut.length > 1) bar(F, cut, 0.2, 0, hood, false, true);
    });
    if (op.sill) withSt({ m: M.CARVE }, () => fbox(F, u - w / 2 - sp - 0.15, u + w / 2 + sp + 0.15, h - sp * 0.5 - 0.22, h - sp * 0.5, 0, 0.16));
    st.rc = rc0;
  }
  // ---------- 墙 ----------
  //   p0 → p1＝从外面看的左 → 右（[东, 南]）；prof＝墙顶的折线（山墙用）；ops＝窗
  function frame(p0, p1) {
    const de = p1[0] - p0[0], ds = p1[1] - p0[1], L = Math.hypot(de, ds), dx = de / L, dz = ds / L, nx = -dz, nz = dx;
    return { L, d: [dx, dz], n: [nx, nz], p0, p1, at: (u, h, out = 0) => { const p = [p0[0] + dx * u + nx * out, h, p0[1] + dz * u + nz * out]; if (out < 0) p.ro = [-nx * out, -nz * out]; return p; } };   // ro＝凹在墙面后面多深（往外推这么多就回到墙面，算影子用，见 abbeymat.js 的 aRO）
  }
  function wall(p0, p1, h0, h1, o = {}) {
    const F = frame(p0, p1); F.h0 = h0; F.h1 = h1;
    const prof = o.prof || [[0, h1], [F.L, h1]], ops = o.ops || [];
    const go = () => {
      const line = [[0, h0], [F.L, h0], ...prof.slice().reverse()];
      flat(line, (FAR ? ops.filter((q) => q.cut) : ops).map((q) => { const sp = q.sp || 0; return contour(q.k || 'rect', q.u, q.h - sp * 0.5, q.w + sp * 2, (q.H || q.w) + sp * 1.5, q.r || 1); }), (u, h) => F.at(u, h));
      for (const q of ops) opening(F, q);
    };
    withSt({ top: o.top ?? Math.max(...prof.map((q) => q[1])), foot: o.foot ?? st.foot, m: o.m ?? st.m, t: o.t ?? st.t, seed: 0 }, go);
    return F;
  }
  // 贴在墙上的石块：u0~u1、h0~h1、往外 o0~o1
  function fbox(F, u0, u1, h0, h1, o0, o1, skip = '') {
    const a = (u, h, o) => F.at(u, h, o);
    quad(a(u0, h0, o1), a(u1, h0, o1), a(u1, h1, o1), a(u0, h1, o1));
    if (!skip.includes('t')) quad(a(u0, h1, o1), a(u1, h1, o1), a(u1, h1, o0), a(u0, h1, o0));
    if (!skip.includes('b')) quad(a(u0, h0, o0), a(u1, h0, o0), a(u1, h0, o1), a(u0, h0, o1), { ao: 0.5 });
    if (!skip.includes('s')) { quad(a(u0, h0, o0), a(u0, h0, o1), a(u0, h1, o1), a(u0, h1, o0)); quad(a(u1, h0, o1), a(u1, h0, o0), a(u1, h1, o0), a(u1, h1, o1)); }
  }
  // 横线脚：上面斜的、下面倒角（滴水线）
  function band(F, u0, u1, h, hh = 0.3, d = 0.22) {
    withSt({ m: M.CARVE }, () => {
      const a = (u, y, o) => F.at(u, y, o);
      if (FAR) { quad(a(u0, h, d), a(u1, h, d), a(u1, h + hh, d), a(u0, h + hh, d)); quad(a(u0, h + hh, d), a(u1, h + hh, d), a(u1, h + hh, 0), a(u0, h + hh, 0)); return; }
      const pr = [[0, h - hh * 0.35], [d * 0.55, h], [d, h + hh * 0.1], [d, h + hh * 0.6], [0, h + hh * 1.25]];
      for (let i = 0; i + 1 < pr.length; i++) quad(a(u0, pr[i][1], pr[i][0]), a(u1, pr[i][1], pr[i][0]), a(u1, pr[i + 1][1], pr[i + 1][0]), a(u0, pr[i + 1][1], pr[i + 1][0]), { ao: i === 0 ? 0.55 : 1 });
      for (const [u, s] of [[u0, 1], [u1, -1]]) { const q = pr.map((x) => a(u, x[1], x[0])); face(s > 0 ? q : q.reverse()); }   // 两头的端面（2026-12-23 以前朝反了，从旁边看进去是空心的）
    });
  }
  // 檐口：一排托石 + 上面一条石檐
  function corb(F, u0, u1, h, o = {}) {
    const { sp = 0.95, w = 0.34, d = 0.38, hh = 0.42, lip = 0.3 } = o;
    band(F, u0, u1, h, lip, d + 0.1);
    if (FAR) return;
    withSt({ m: M.CARVE }, () => {
      const n = Math.max(1, Math.round((u1 - u0) / sp));
      for (let i = 0; i < n; i++) {
        const u = u0 + ((i + 0.5) * (u1 - u0)) / n, a = u - w / 2, b = u + w / 2, y0 = h - hh, y1 = h + lip * 0.12;   // 顶伸进上面那条石檐里
        const pr = [[0, y0], [d * 0.5, y0 + hh * 0.18], [d * 0.92, y0 + hh * 0.55], [d, y1]];
        for (let j = 0; j < 3; j++) quad(F.at(a, pr[j][1], pr[j][0]), F.at(b, pr[j][1], pr[j][0]), F.at(b, pr[j + 1][1], pr[j + 1][0]), F.at(a, pr[j + 1][1], pr[j + 1][0]), { ao: 0.62 + 0.12 * j });
        const L = pr.map((x) => F.at(a, x[1], x[0])).concat([F.at(a, y1, 0)]), R = pr.map((x) => F.at(b, x[1], x[0])).concat([F.at(b, y1, 0)]);
        face(L, { ao: 0.7 }); face(R.reverse(), { ao: 0.7 });   // 左右两侧（2026-12-23 以前朝反了，几百块托石从旁边看都是空心的）
      }
    });
  }
  // 檐口下一排小连拱（方塔、墙顶那种盲拱）
  function arcade(F, u0, u1, h, H, n, d = 0.22) {
    if (FAR) { band(F, u0, u1, h + H - 0.2, 0.25, d); return; }
    const lw = (u1 - u0) / n;
    withSt({ m: M.CARVE }, () => {
      for (const [u, s] of [[u0, 1], [u1, -1]]) { const q = [F.at(u, h, 0), F.at(u, h, d), F.at(u, h + H, d), F.at(u, h + H, 0)]; face(s > 0 ? q : q.reverse(), { ao: 0.8 }); }   // 两头的端面
      for (let i = 0; i < n; i++) {
        const xc = u0 + lw * (i + 0.5), r = lw * 0.36, top = h + H, pts = [];
        for (let k = 0; k <= 6; k++) { const t = Math.PI - (k / 6) * Math.PI; pts.push([xc + r * Math.cos(t), h + H * 0.45 + r * Math.sin(t)]); }
        const L = [[xc - lw / 2, h], [xc - r, h], ...pts, [xc + r, h], [xc + lw / 2, h], [xc + lw / 2, top], [xc - lw / 2, top]];
        flat(L, [], (a, b) => F.at(a, b, d));
        const arc = [[xc - r, h], ...pts, [xc + r, h]];
        for (let k = 0; k + 1 < arc.length; k++) quad(F.at(...arc[k + 1], d), F.at(...arc[k], d), F.at(...arc[k], 0), F.at(...arc[k + 1], 0), { ao: 0.55 });
        quad(F.at(xc - lw / 2, h, 0), F.at(xc - r, h, 0), F.at(xc - r, h, d), F.at(xc - lw / 2, h, d), { ao: 0.5 }); quad(F.at(xc + r, h, 0), F.at(xc + lw / 2, h, 0), F.at(xc + lw / 2, h, d), F.at(xc + r, h, d), { ao: 0.5 });
      }
    });
  }
  // 城齿（一齿一齿的矮墙），每齿中间可以有射箭缝
  function crenel(F, u0, u1, h, o = {}) {
    const { mw = 1.9, gap = 1.0, hh = 1.3, d = 0.6, low = 0.75, slit = true } = o, n = Math.max(1, Math.round((u1 - u0 + gap) / (mw + gap))), pit = (u1 - u0 + gap) / n, w = pit - gap;
    (FAR ? box2 : box6)(F, u0, u1, h, h + low, -d, 0.06);
    for (let i = 0; i < n; i++) {
      const a = u0 + i * pit; box2(F, a, a + w, h + low, h + low + hh, -d, 0.06);
      if (!FAR) withSt({ m: M.CARVE }, () => box6(F, a - 0.06, a + w + 0.06, h + low + hh, h + low + hh + 0.14, -d - 0.06, 0.14));
      if (!FAR && slit) withSt({ m: M.DARK }, () => quad(F.at(a + w / 2 - 0.06, h + low + 0.15, 0.075), F.at(a + w / 2 + 0.06, h + low + 0.15, 0.075), F.at(a + w / 2 + 0.06, h + low + hh - 0.2, 0.075), F.at(a + w / 2 - 0.06, h + low + hh - 0.2, 0.075)));
    }
  }
  function box2(F, u0, u1, h0, h1, o0, o1) {   // 四面 + 顶都有的石块（跟墙同方向）
    fbox(F, u0, u1, h0, h1, o0, o1, 'b');
    quad(F.at(u1, h0, o0), F.at(u0, h0, o0), F.at(u0, h1, o0), F.at(u1, h1, o0));
  }
  function box6(F, u0, u1, h0, h1, o0, o1) { fbox(F, u0, u1, h0, h1, o0, o1); quad(F.at(u1, h0, o0), F.at(u0, h0, o0), F.at(u0, h1, o0), F.at(u1, h1, o0)); }   // 六面都有（底下看得到的用：盖石、栏杆横条）
  // 透空的石栏杆（花纹在着色器里挖空），上下各一条石条、每隔一段一根小柱
  function balu(F, u0, u1, h, H = 1.15, o = {}) {
    withSt({ m: M.PIERCE, seed: o.pat || 0, t: o.m === M.COPPER ? 1 : Math.min(0.9, st.t) }, () => {
      const q = [[u0, h], [u1, h], [u1, h + H], [u0, h + H]], uv = q.map((x) => [(x[0] - u0) / H, (x[1] - h) / H]), z = o.out ?? 0;
      face(q.map((x) => F.at(x[0], x[1], z)), { uv }); face(q.slice().reverse().map((x) => F.at(x[0], x[1], z - 0.02)), { uv: uv.slice().reverse() });
    });
    if (FAR) return;
    const z = o.out ?? 0;
    withSt({ m: o.m ?? M.CARVE }, () => {
      box6(F, u0, u1, h + H - 0.16, h + H, z - 0.14, z + 0.14); box6(F, u0, u1, h - (z > 0.05 ? 0.34 : 0.02), h + 0.12, z - 0.12, z + 0.12);
      const n = Math.max(1, Math.round((u1 - u0) / (o.post || 2.4))); for (let i = 0; i <= n; i++) { const u = u0 + ((u1 - u0) * i) / n; box2(F, u - 0.11, u + 0.11, h, h + H + 0.1, z - 0.15, z + 0.15); }
    });
  }
  // 照侧面轮廓挤出来（扶壁）：pr＝[[往外多远, 高], …] 从前面底下 → 往上 → 收到墙；w＝宽
  function extr(F, u, w, pr) {
    const a = u - w / 2, b = u + w / 2, h0 = pr[0][1];
    for (let i = 0; i + 1 < pr.length; i++) {
      const [d0, y0] = pr[i], [d1, y1] = pr[i + 1]; if (Math.hypot(d1 - d0, y1 - y0) < 0.01) continue;
      quad(F.at(a, y0, d0), F.at(b, y0, d0), F.at(b, y1, d1), F.at(a, y1, d1));
    }
    const side = [[0, h0], ...pr];
    if (pr[pr.length - 1][0] > 0.01) side.push([0, pr[pr.length - 1][1]]);
    flat(side, [], (o, y) => F.at(a, y, o), { n: [-F.d[0], 0, -F.d[1]] });
    flat(side.map(([o, y]) => [-o, y]), [], (o, y) => F.at(b, y, -o), { n: [F.d[0], 0, F.d[1]] });   // 右边那面方向相反：轮廓左右翻
  }
  // 扶壁：stages＝[[从多高起, 往外多远], …]，每收一级有一道斜石面；top＝顶收到墙的高
  function butt(F, u, w, stages, top, o = {}) {
    const pr = [], k = o.k ?? 1.5;
    stages.forEach(([h, d], i) => {
      if (i > 0) { const dp = stages[i - 1][1]; pr.push([dp, h - (dp - d) * k * 0]); pr.push([d, h + (dp - d) * k]); } else pr.push([d, h]);
    });
    const dl = stages[stages.length - 1][1];
    pr.push([dl, top - dl * k]); pr.push([0, top]);
    withSt({ foot: o.foot ?? st.foot, top: o.top ?? top + 6, seed: 0 }, () => {
      extr(F, u, w, pr);
      if (!FAR && o.drip !== false) withSt({ m: M.CARVE }, () => {   // 每道斜面下缘一条滴水石
        for (let i = 1; i < stages.length; i++) fbox(F, u - w / 2 - 0.06, u + w / 2 + 0.06, stages[i][0] - 0.16, stages[i][0] + 0.02, stages[i - 1][1] - 0.3, stages[i - 1][1] + 0.1);
        fbox(F, u - w / 2 - 0.06, u + w / 2 + 0.06, top - dl * k - 0.16, top - dl * k + 0.02, dl - 0.3, dl + 0.1);
      });
    });
  }
  // ---------- 独立的石墩 / 方块（可以转角度）----------
  //   c＝中心 [东, 南]、a＝朝外方向（弧度，0＝东、π/2＝南）、la＝前后半长、lb＝左右半宽
  function local(c, a) { const ca = Math.cos(a), sa = Math.sin(a); return (x, y) => [c[0] + ca * x - sa * y, c[1] + sa * x + ca * y]; }
  function obox(c, a, la, lb, h0, h1, o = {}) {
    const L = local(c, a), t = o.taper ?? 1, q = (x, y, h, s = 1) => { const p = L(x * s, y * s); return [p[0], h, p[1]]; };
    const s = [[la, lb], [la, -lb], [-la, -lb], [-la, lb]];   // 从外面看左 → 右
    for (let i = 0; i < 4; i++) { const A1 = s[i], B1 = s[(i + 1) % 4]; if (o.skip && o.skip.includes(i)) continue; quad(q(...A1, h0), q(...B1, h0), q(...B1, h1, t), q(...A1, h1, t)); }
    if (o.cap !== false && t > 0.02) face(s.map((p) => q(...p, h1, t)));
    if (o.bot) face(s.slice().reverse().map((p) => q(...p, h0)), { ao: 0.45 });
  }
  // 平面多边形往上挤（pts：西南 → 东南 → 东北 → 西北 那个方向绕）
  function prism(pts, h0, h1, o = {}) {
    const Fs = pts.map((p, i) => (o.skip && o.skip.includes(i) ? null : wall(p, pts[(i + 1) % pts.length], h0, h1, { ...(o.w && o.w[i]), foot: o.foot ?? st.foot, top: h1 })));
    if (o.cap !== false) capPoly(pts, h1, o.capM);
    return Fs;
  }
  function capPoly(pts, h, m, holes = []) {   // 平顶（朝上）
    withSt({ m: m ?? st.m, seed: 0 }, () => flat(pts.map((p) => [p[0], -p[1]]), holes.map((q) => q.map((p) => [p[0], -p[1]])), (x, y) => [x, h, -y], { n: [0, 1, 0] }));
  }
  // ---------- 圆的：圆塔墙、圆锥顶、一圈线脚 ----------
  function ring(c, r0, r1, h0, h1, o = {}) {
    const seg = o.seg ? (FAR ? Math.max(6, Math.round(o.seg * 0.5)) : o.seg) : FAR ? 9 : 20, a0 = o.a0 ?? 0, a1 = o.a1 ?? Math.PI * 2, dh = h1 - h0, dr = r0 - r1, sl = Math.hypot(dh, dr) || 1, ny = dr / sl, nr = dh / sl;
    const flatS = o.flat, rm = Math.max(r0, r1, 0.1), sv = o.slope || Math.abs(dh) < Math.abs(dr) * 0.6, v0 = sv ? 0 : h0, v1 = sv ? sl : h1;   // sv：平的或很斜的，纹路照斜面长度铺（不然拉成一条条）
    for (let i = 0; i < seg; i++) {
      // 从外面看左 → 右＝角度往小走（x 东、z 南：角度从东往南增加，从上看是顺时针）
      const ta = a1 - ((a1 - a0) * i) / seg, tb = a1 - ((a1 - a0) * (i + 1)) / seg, tm = (ta + tb) / 2;
      const p = (t, r, h) => [c[0] + Math.cos(t) * r, h, c[1] + Math.sin(t) * r], nn = (t) => (flatS ? [Math.cos(tm) * nr, ny, Math.sin(tm) * nr] : [Math.cos(t) * nr, ny, Math.sin(t) * nr]);
      const q = [p(ta, r0, h0), p(tb, r0, h0), p(tb, r1, h1), p(ta, r1, h1)], uv = [[-ta * rm, v0], [-tb * rm, v0], [-tb * rm, v1], [-ta * rm, v1]], ns = [nn(ta), nn(tb), nn(tb), nn(ta)];
      if (o.inn) { face(q.slice().reverse(), { ns: ns.slice().reverse().map((v) => v.map((w) => -w)), n: ns[0].map((w) => -w), uv: uv.slice().reverse(), ao: o.ao }); continue; }   // inn＝面朝圆心（塔顶矮墙的里侧）
      if (r1 < 0.02) face([q[0], q[1], p(tb, 0, h1)], { ns: ns.slice(0, 3), n: ns[0], uv: uv.slice(0, 3), ao: o.ao }); else if (r0 < 0.02) face([p(ta, 0, h0), q[2], q[3]], { ns: [ns[0], ns[2], ns[3]], n: ns[0], uv: [uv[0], uv[2], uv[3]], ao: o.ao }); else face(q, { ns, n: ns[0], uv, ao: o.ao });
    }
  }
  // 尖锥顶：连同底下那圈（挑檐底面）、下缘一道铅皮
  function coneRoof(c, r, h, H, o = {}) {
    const ri = o.ri ?? r - 0.75; withSt({ m: o.m ?? M.SLATE, seed: 0 }, () => ring(c, r, 0.01, h, h + H, { slope: true, ...o })); if (FAR) return;
    withSt({ m: M.LEAD, seed: 0 }, () => { ring(c, ri, r, h - 0.22, h - 0.16, { ...o, ao: 0.4 }); ring(c, r, r, h - 0.16, h, o); }); withSt({ ao: 0.4 }, () => ring(c, ri, ri, h - 0.5, h, o));
  }
  const disc = (c, r, h, o = {}) => { const m = o.seg || (FAR ? 9 : 20), pts = Array.from({ length: m }, (_, i) => { const t = -((i / m) * Math.PI * 2); return [c[0] + Math.cos(t) * r, c[1] + Math.sin(t) * r]; }); capPoly(pts, h, o.m); };
  function lathe(c, pr, o = {}) { for (let i = 0; i + 1 < pr.length; i++) ring(c, pr[i][0], pr[i + 1][0], pr[i][1], pr[i + 1][1], o); }
  // 圆塔上的一圈托石
  function ringCorb(c, r, h, o = {}) {
    const { d = 0.4, n = Math.round(r * 5.5), hh = 0.6 } = o;
    withSt({ m: M.CARVE }, () => {
      if (!FAR) for (let i = 0; i < n; i++) { const t = (i / n) * Math.PI * 2; const L = local([c[0] + Math.cos(t) * r, c[1] + Math.sin(t) * r], t), q = (x, y, y2) => { const p = L(x, y); return [p[0], y2, p[1]]; };
        const w = 0.15; quad(q(0, w, h - hh), q(0, -w, h - hh), q(d, -w, h - 0.15), q(d, w, h - 0.15), { ao: 0.6 }); quad(q(d, w, h - 0.15), q(d, -w, h - 0.15), q(d, -w, h), q(d, w, h)); face([q(0, w, h - hh), q(d, w, h - 0.15), q(d, w, h), q(0, w, h)], { ao: 0.7 }); face([q(d, -w, h - 0.15), q(0, -w, h - hh), q(0, -w, h), q(d, -w, h)], { ao: 0.7 }); }
      ring(c, r + d + 0.08, r + d + 0.08, h, h + 0.25); ring(c, r, r + d + 0.08, h - 0.02, h, { ao: 0.5 }); ring(c, r + d + 0.08, r - 0.1, h + 0.25, h + 0.3);
    });
  }
  // ---------- 屋顶 ----------
  const roof = (p, o = {}) => withSt({ m: o.m ?? M.SLATE, seed: 0, ao: 1 }, () => face(newell(p)[1] < 0 ? p.slice().reverse() : p, o));
  function rod(a, b, r = 0.12, m = M.LEAD, n = 5) {   // 屋脊的铅条、铁杆
    if (FAR) return;
    const d = norm(sub(b, a)), up = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], s = norm(cross(d, up)), t = cross(s, d);
    withSt({ m, seed: 0 }, () => { for (let i = 0; i < n; i++) { const q = (k) => { const w = (k / n) * Math.PI * 2; return s.map((x, j) => x * Math.cos(w) + t[j] * Math.sin(w)); }, u = q(i), v = q(i + 1), ad = (p, w) => p.map((x, j) => x + w[j] * r); face([ad(a, u), ad(a, v), ad(b, v), ad(b, u)].reverse(), { ns: [u, v, v, u].reverse() }); } });
  }
  // 两坡顶：屋脊从 a 到 b（[东, 南]），两边各 hw 宽，檐口高 he、屋脊高 hr；ov＝挑檐
  function gableRoof(a, b, hw, he, hr, o = {}) {
    const F = frame(a, b), ov = o.ov ?? 0.35, k = (hr - he) / hw, e = o.end ?? 0.25, y0 = he - ov * k, q = (u, h, z) => F.at(u, h, z), th = 0.16;
    for (const s of [1, -1]) {
      const A1 = q(-e, y0, s * (hw + ov)), B1 = q(F.L + e, y0, s * (hw + ov)), C1 = q(F.L + e, hr, 0), D1 = q(-e, hr, 0);
      roof(s > 0 ? [A1, B1, C1, D1] : [B1, A1, D1, C1], o);
      if (!FAR) withSt({ m: M.LEAD, seed: 0 }, () => { const a2 = [A1[0], A1[1] - th, A1[2]], b2 = [B1[0], B1[1] - th, B1[2]]; if (s > 0) quad(a2, b2, B1, A1); else quad(b2, a2, A1, B1); });
    }
    if (!FAR) for (const s of [1, -1]) {   // 底面和两头：以前没有，从檐下往上看屋顶是穿的
      const z = s * (hw + ov), dn = (p) => [p[0], p[1] - th, p[2]], A1 = q(-e, y0, z), B1 = q(F.L + e, y0, z), C1 = q(F.L + e, hr, 0), D1 = q(-e, hr, 0);
      withSt({ m: M.WOOD, seed: 0, ao: 0.5 }, () => faceO([dn(A1), dn(B1), dn(C1), dn(D1)], [C1[0], hr + 60, C1[2]]));
      { const zi = s * (hw - 0.05), yi = he + 0.05 * k, yb = y0 - th; withSt({ m: M.WOOD, seed: 0, ao: 0.5 }, () => faceO([q(-e, yb, zi), q(F.L + e, yb, zi), q(F.L + e, yb, z), q(-e, yb, z)], q(F.L / 2, hr + 60, 0))); withSt({ ao: 0.8 }, () => { for (const [u, r] of [[-e, 1], [F.L + e, -1]]) faceO([q(u, yb, zi), q(u, yb, z), q(u, y0, z), q(u, yi, zi)], q(u + r, he, zi)); }); }
      withSt({ m: M.LEAD, seed: 0 }, () => { faceO([dn(A1), A1, D1, dn(D1)], q(F.L / 2, he, 0)); faceO([dn(B1), B1, C1, dn(C1)], q(F.L / 2, he, 0)); });
    }
    rod(q(-e, hr + 0.05, 0), q(F.L + e, hr + 0.05, 0), 0.14);
    return F;
  }
  // 四坡顶：四个角（西南 → 东南 → 东北 → 西北），屋脊两端 r0、r1（靠第 0-3 边那头、靠第 1-2 边那头）
  function hipRoof(c, he, r0, r1, hr, o = {}) {
    const ov = o.ov ?? 0.35, cen = [(c[0][0] + c[1][0] + c[2][0] + c[3][0]) / 4, (c[0][1] + c[1][1] + c[2][1] + c[3][1]) / 4], q = c.map((p) => { const l = Math.hypot(p[0] - cen[0], p[1] - cen[1]), k = (l + ov * 1.3) / l; return [cen[0] + (p[0] - cen[0]) * k, he - 0.12, cen[1] + (p[1] - cen[1]) * k]; });
    const R0 = [r0[0], hr, r0[1]], R1 = [r1[0], hr, r1[1]], same = Math.hypot(r0[0] - r1[0], r0[1] - r1[1]) < 0.05;
    roof(same ? [q[0], q[1], R0] : [q[0], q[1], R1, R0], o); roof([q[1], q[2], R1], o); roof(same ? [q[2], q[3], R0] : [q[2], q[3], R0, R1], o); roof([q[3], q[0], R0], o);
    if (!FAR) {
      if (ov > 0) withSt({ m: M.WOOD, seed: 0, ao: 0.5 }, () => faceO(q.map((p) => [p[0], p[1] - 0.16, p[2]]), [cen[0], hr + 60, cen[1]]));   // 檐底
      withSt({ m: M.LEAD, seed: 0 }, () => { for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4]; quad([a[0], a[1] - 0.16, a[2]], [b[0], b[1] - 0.16, b[2]], b, a); } });
      if (!same) rod(R0, R1, 0.13); rod(q[0], R0, 0.09); rod(q[1], R1, 0.09); rod(q[2], R1, 0.09); rod(q[3], R0, 0.09);
    }
  }
  // 屋檐收边：一圈封檐板（往下 th）＋朝下的檐底；pts＝屋檐外缘 [东, 高, 南] 绕一圈、skip＝哪几条边不用封檐板
  function eave(pts, th = 0.16, o = {}) {
    if (FAR) return; const n = pts.length, y = Math.min(...pts.map((p) => p[1])) - th, c = [0, 1, 2].map((j) => pts.reduce((s, p) => s + p[j], 0) / n);
    withSt({ m: M.LEAD, seed: 0 }, () => pts.forEach((a, i) => { if (o.skip && o.skip.includes(i)) return; const b = pts[(i + 1) % n]; faceO([[a[0], y, a[2]], [b[0], y, b[2]], b, a], [c[0], a[1], c[2]]); }));
    withSt({ m: M.WOOD, seed: 0, ao: 0.5 }, () => flat(pts.map((p) => [p[0], p[2]]), [], (u, v) => [u, y, v], { n: [0, -1, 0] }));
  }
  // 山墙顶的压顶石（两条斜边 + 脊上小石墩）
  function coping(F, uL, uR, he, hr, o = {}) {
    if (FAR && !o.keep) return;
    const uc = o.uc ?? (uL + uR) / 2, w = o.w ?? 0.55, t = o.t ?? 0.3, z0 = o.z0 ?? -0.45, z1 = o.z1 ?? 0.14;
    withSt({ m: M.CARVE }, () => {
      for (const [a, b] of [[[uL, he], [uc, hr]], [[uc, hr], [uR, he]]]) {
        const p = (u, h, z) => F.at(u, h, z);
        quad(p(a[0], a[1] + t, z1), p(b[0], b[1] + t, z1), p(b[0], b[1] + t, z0), p(a[0], a[1] + t, z0));
        const bt = o.drop ?? 0.22; quad(p(a[0], a[1] - bt, z1), p(b[0], b[1] - bt, z1), p(b[0], b[1] + t, z1), p(a[0], a[1] + t, z1)); quad(p(a[0], a[1] - bt, z0), p(b[0], b[1] - bt, z0), p(b[0], b[1] - bt, z1), p(a[0], a[1] - bt, z1), { ao: 0.5 }); quad(p(b[0], b[1] - bt, z0), p(a[0], a[1] - bt, z0), p(a[0], a[1] + t, z0), p(b[0], b[1] + t, z0));
      }
      if (!o.plain) { box2(F, uc - w / 2, uc + w / 2, hr, hr + 0.75, z0 - 0.02, z1 + 0.04); for (const u of [uL, uR]) (FAR ? box2 : box6)(F, u - 0.4, u + 0.4, he - 0.4, he + 0.55, z0 - 0.02, z1 + 0.06); }
      else if (!FAR) for (const [u, s] of [[uL, 1], [uR, -1]]) { const y0 = he - (o.drop ?? 0.22), y1 = he + t, q = [F.at(u, y0, z0), F.at(u, y0, z1), F.at(u, y1, z1), F.at(u, y1, z0)]; face(s > 0 ? q : q.reverse()); }   // 斜边的尾端（以前是空心的）
    });
  }
  // ---------- 哥特式小尖塔：方柱 + 四面小山墙 + 带卷叶的尖锥 + 顶花 ----------
  function pinn(c, h, w, H, a = 0, o = {}) {
    const sh = o.shaft ?? 0.36, hs = h + H * sh, top = h + H, hw = w / 2;
    withSt({ m: o.m ?? M.CARVE, top: 1e3, foot: o.foot ?? st.foot, seed: 0 }, () => {
      obox(c, a, hw, hw, h, hs, { cap: FAR ? false : true });
      obox(c, a, hw * 0.82, hw * 0.82, hs, top - w * 0.3, { taper: 0.05 });
      if (FAR) return;
      const L = local(c, a), q = (x, y, z) => { const p = L(x, y); return [p[0], z, p[1]]; };
      for (let i = 0; i < 4; i++) {   // 四面小山墙
        const F = frame(L(...[[hw, hw], [hw, -hw], [-hw, -hw], [-hw, hw]][i]), L(...[[hw, -hw], [-hw, -hw], [-hw, hw], [hw, hw]][i])), gy = hs - w * 0.35, gt = hs + w * 0.95, z = 0.09;
        face([F.at(-0.05, gy, z), F.at(w + 0.05, gy, z), F.at(w / 2, gt, z)]); quad(F.at(-0.05, gy, 0), F.at(w + 0.05, gy, 0), F.at(w + 0.05, gy, z), F.at(-0.05, gy, z), { ao: 0.5 });
        face([F.at(w + 0.05, gy, z), F.at(w + 0.05, gy, -0.1), F.at(w / 2, gt, -0.25), F.at(w / 2, gt, z)]); face([F.at(-0.05, gy, -0.1), F.at(-0.05, gy, z), F.at(w / 2, gt, z), F.at(w / 2, gt, -0.25)]);
        if (o.panel !== false) withSt({ ao: 0.55 }, () => { const pw = w * 0.52, y0 = h + (hs - h) * 0.12, y1 = gy - 0.05; if (y1 - y0 > pw) face(contour('lan', w / 2, y0, pw, y1 - y0, 1, 3).map((p) => F.at(p[0], p[1], 0.03))); });
      }
      const nC = o.n ?? Math.max(4, Math.round((top - hs) / (w * 0.62)));
      for (let k = 0; k < nC; k++) {   // 四条棱上的卷叶
        const t = (k + 0.8) / (nC + 0.8), rr = hw * 0.82 * (1 - 0.95 * t), y = hs + (top - w * 0.3 - hs) * t, s = w * 0.17 * (1 - 0.45 * t);
        for (let i = 0; i < 4; i++) {
          const sx = i < 2 ? 1 : -1, sy = i % 3 === 0 ? 1 : -1, b0 = q(sx * rr * 0.9, sy * rr * 0.9, y - s * 0.7), tip = q(sx * (rr + s * 1.25), sy * (rr + s * 1.25), y + s * 1.1), l1 = q(sx * (rr + 0.01), sy * (rr - s * 1.15), y + s * 0.2), l2 = q(sx * (rr - s * 1.15), sy * (rr + 0.01), y + s * 0.2), up = q(sx * rr * 0.8, sy * rr * 0.8, y + s * 1.1);
          const mid = q(sx * rr * 0.85, sy * rr * 0.85, y + s * 0.3), T3 = (A1, B1, C1) => faceO([A1, B1, C1], mid);
          T3(b0, tip, l2); T3(b0, l1, tip); T3(up, l2, tip); T3(up, tip, l1);
        }
      }
      finial(c, top - w * 0.42, w * 0.3);
    });
  }
  function finial(c, h, s) {   // 顶花：十字花 + 小球
    if (FAR) return;
    for (const [y, r] of [[h + s * 0.7, s * 0.95], [h + s * 1.55, s * 0.6]]) { ring(c, 0.02, r, y - r * 0.45, y, { seg: 4 }); ring(c, r, 0.02, y, y + r * 0.45, { seg: 4 }); }
    ring(c, s * 0.18, s * 0.1, h, h + s * 2.4, { seg: 4 });
  }
  function epi(c, h, s) {   // 尖塔顶上的铅花饰：座、圆球、小球、长针
    if (FAR) return; withSt({ m: M.LEAD, seed: 0, foot: -1e4, top: 1e4 }, () => lathe(c, [[0.34, -0.5], [0.24, 0.15], [0.3, 0.3], [0.5, 0.62], [0.52, 0.86], [0.34, 1.14], [0.13, 1.28], [0.11, 1.6], [0.24, 1.8], [0.1, 2.0], [0.055, 2.3], [0.01, 4.2]].map(([r, y]) => [r * s, h + y * s]), { seg: 8 }));
  }
  // ---------- 飞扶壁：从外墩（[东,南]）到墙，下面是拱、上面是斜的压顶石 ----------
  function flyer(p, q, h0, h1, o = {}) {
    const { w = 0.7, th = 0.75, seg = FAR ? 3 : 8 } = o, F = frame(p, q), L = F.L, rise = h1 - h0, hw = w / 2;
    const lo = (t) => h0 + rise * Math.sqrt(Math.max(0, 1 - (1 - t) * (1 - t))) * (o.arch ?? 0.92), hi = (t) => h0 + th + (o.lift ?? 0.6) + (rise + 0.15 - (o.lift ?? 0.6) * 0.3) * t;
    for (let i = 0; i < seg; i++) {
      const a = i / seg, b = (i + 1) / seg, u0 = L * a, u1 = L * b;
      quad(F.at(u0, lo(a), hw), F.at(u1, lo(b), hw), F.at(u1, hi(b), hw), F.at(u0, hi(a), hw)); quad(F.at(u1, lo(b), -hw), F.at(u0, lo(a), -hw), F.at(u0, hi(a), -hw), F.at(u1, hi(b), -hw));
      quad(F.at(u0, lo(a), -hw), F.at(u1, lo(b), -hw), F.at(u1, lo(b), hw), F.at(u0, lo(a), hw), { ao: 0.6 });
    }
    withSt({ m: M.CARVE }, () => {
      const e = hw + 0.1, y = (t) => hi(t), k = 0.16;
      quad(F.at(0, y(0) + k, e), F.at(L, y(1) + k, e), F.at(L, y(1) + k, -e), F.at(0, y(0) + k, -e));
      if (!FAR) { quad(F.at(0, y(0) - 0.04, e), F.at(L, y(1) - 0.04, e), F.at(L, y(1) + k, e), F.at(0, y(0) + k, e)); quad(F.at(L, y(1) - 0.04, -e), F.at(0, y(0) - 0.04, -e), F.at(0, y(0) + k, -e), F.at(L, y(1) + k, -e)); quad(F.at(0, y(0) - 0.04, -e), F.at(L, y(1) - 0.04, -e), F.at(L, y(1) - 0.04, e), F.at(0, y(0) - 0.04, e), { ao: 0.5 }); for (const [u, t, s] of [[0, 0, 1], [L, 1, -1]]) { faceO([F.at(u, lo(t), -hw), F.at(u, lo(t), hw), F.at(u, hi(t), hw), F.at(u, hi(t), -hw)], F.at(u + s, hi(t), 0)); faceO([F.at(u, y(t) - 0.04, -e), F.at(u, y(t) - 0.04, e), F.at(u, y(t) + k, e), F.at(u, y(t) + k, -e)], F.at(u + s, y(t), 0)); } }
    });
    return { F, hi };
  }
  // 滴水兽：从墙往外伸的石兽
  function garg(c, a, h, L = 1.3) {
    if (FAR) return;
    const q = local(c, a), p = (x, y, z) => { const r = q(x, y); return [r[0], z, r[1]]; };
    withSt({ m: st.m === M.COPPER ? M.COPPER : M.CARVE, seed: 0 }, () => {
      const S = [[0, 0.17, 0, 0.32], [L * 0.45, 0.13, 0.06, 0.26], [L * 0.75, 0.1, 0.12, 0.22], [L * 0.85, 0.15, 0.12, 0.3], [L, 0.1, 0.16, 0.22]];
      for (let i = 0; i + 1 < S.length; i++) {
        const [x0, w0, y0, t0] = S[i], [x1, w1, y1, t1] = S[i + 1];
        quad(p(x0, w0, h + y0 + t0), p(x1, w1, h + y1 + t1), p(x1, -w1, h + y1 + t1), p(x0, -w0, h + y0 + t0)); quad(p(x0, -w0, h + y0), p(x1, -w1, h + y1), p(x1, w1, h + y1), p(x0, w0, h + y0), { ao: 0.6 });
        quad(p(x0, w0, h + y0), p(x1, w1, h + y1), p(x1, w1, h + y1 + t1), p(x0, w0, h + y0 + t0)); quad(p(x1, -w1, h + y1), p(x0, -w0, h + y0), p(x0, -w0, h + y0 + t0), p(x1, -w1, h + y1 + t1));
      }
      faceO([p(0, -0.17, h), p(0, 0.17, h), p(0, 0.17, h + 0.32), p(0, -0.17, h + 0.32)], p(1, 0, h + 0.16), { ao: 0.6 });   // 根部
      const e = S[S.length - 1]; quad(p(e[0], e[1], h + e[2]), p(e[0], -e[1], h + e[2]), p(e[0], -e[1], h + e[2] + e[3]), p(e[0], e[1], h + e[2] + e[3]));
      for (const s of [1, -1]) face([p(L * 0.78, s * 0.1, h + 0.4), p(L * 0.86, s * 0.14, h + 0.38), p(L * 0.76, s * 0.2, h + 0.62)], {});
      for (const s of [1, -1]) face([p(L * 0.86, s * 0.14, h + 0.38), p(L * 0.78, s * 0.1, h + 0.4), p(L * 0.76, s * 0.2, h + 0.62)], {});
    });
  }
  // 烟囱
  function chim(c, a, h0, h1, la = 0.5, lb = 0.8) {
    withSt({ foot: -1e4, top: h1 }, () => { obox(c, a, la, lb, h0, h1, { cap: true }); if (FAR) return; withSt({ m: M.CARVE }, () => { obox(c, a, la + 0.14, lb + 0.14, h1 - 0.65, h1 - 0.45, { bot: true }); obox(c, a, la + 0.12, lb + 0.12, h1, h1 + 0.2, { bot: true }); }); withSt({ m: M.DARK }, () => obox(c, a, la * 0.55, lb * 0.6, h1 + 0.2, h1 + 0.24)); });
  }
  // 屋面上的小天窗（三角顶）
  function lucarne(c, a, h, w = 0.9, H = 1.1, back = 1.4) {
    if (FAR) return;
    const q = local(c, a), p = (x, y, z) => { const r = q(x, y); return [r[0], z, r[1]]; }, hw = w / 2;
    withSt({ m: M.DARK, seed: 0 }, () => face([p(0, hw * 0.8, h), p(0, -hw * 0.8, h), p(0, -hw * 0.8, h + H * 0.35), p(0, 0, h + H * 0.85), p(0, hw * 0.8, h + H * 0.35)]));
    roof([p(0.2, hw + 0.12, h + H * 0.3), p(0.2, 0, h + H + 0.1), p(-back, 0, h + H + 0.1), p(-back * 0.35, hw + 0.12, h + H * 0.3)]); roof([p(0.2, 0, h + H + 0.1), p(0.2, -hw - 0.12, h + H * 0.3), p(-back * 0.35, -hw - 0.12, h + H * 0.3), p(-back, 0, h + H + 0.1)]);
    withSt({ m: M.WOOD, seed: 0, ao: 0.45 }, () => { for (const s of [1, -1]) faceO([p(0.2, s * (hw + 0.12), h + H * 0.3 - 0.04), p(0.2, 0, h + H + 0.06), p(-back, 0, h + H + 0.06), p(-back * 0.35, s * (hw + 0.12), h + H * 0.3 - 0.04)], p(0, 0, h + H + 60)); });
    withSt({ m: M.LEAD }, () => { const rf = p(-back * 0.2, 0, h); faceO([p(0, hw, h), p(0.02, hw, h + H * 0.4), p(-back * 0.4, hw, h + H * 0.4)], rf); faceO([p(0, -hw, h), p(-back * 0.4, -hw, h + H * 0.4), p(0.02, -hw, h + H * 0.4)], rf); });
  }
  const steps = (a, b, w, h0, h1, n) => {   // 楼梯：从 a（低）到 b（高），宽 w
    const F = frame(a, b), m = FAR ? 1 : n, dh = (h1 - h0) / m, du = F.L / m;
    if (FAR) { quad(F.at(0, h0, w / 2), F.at(F.L, h1, w / 2), F.at(F.L, h1, -w / 2), F.at(0, h0, -w / 2)); return F; }
    for (let i = 0; i < m; i++) { const u = i * du, y = h0 + i * dh; quad(F.at(u, y, -w / 2), F.at(u, y, w / 2), F.at(u, y + dh, w / 2), F.at(u, y + dh, -w / 2), { ao: 0.72 }); quad(F.at(u, y + dh, w / 2), F.at(u + du, y + dh, w / 2), F.at(u + du, y + dh, -w / 2), F.at(u, y + dh, -w / 2)); }
    return F;
  };
  let triN = 0; function geometry(scale, T) {   // 换成游戏里的大小；T＝[往东挪, 往上挪, 往南挪]
    const g = new THREE.BufferGeometry(), p = new Float32Array(P.length), n = new Int8Array((N.length / 3) * 4), w = new Float32Array(W.length), uv = new Float32Array(U.length);
    for (let i = 0; i < P.length; i++) p[i] = P[i] * scale + T[i % 3];
    for (let i = 0; i < N.length / 3; i++) for (let k = 0; k < 3; k++) n[i * 4 + k] = Math.round(N[i * 3 + k] * 127);
    for (let i = 0; i < W.length; i++) w[i] = W[i] * scale;
    for (let i = 0; i < U.length; i++) uv[i] = U[i] * scale;
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 4, true));
    g.setAttribute('aAU', new THREE.BufferAttribute(uv, 2)); g.setAttribute('aAM', new THREE.BufferAttribute(new Uint8Array(A), 4)); g.setAttribute('aAV', new THREE.BufferAttribute(w, 2));
    if (!FAR) { const r = new Int8Array(cnt * 4); for (let i = 0; i < cnt; i++) for (let k = 0; k < 3; k++) r[i * 4 + k] = Math.max(-127, Math.min(127, Math.round((R[i * 3 + k] * scale / 8) * 127))); g.setAttribute('aRO', new THREE.BufferAttribute(r, 4, true)); }   // 1＝8 米
    if (marks.length) { const a = new Uint8Array(cnt); marks.forEach(([c, i], j) => a.fill(i, c, j + 1 < marks.length ? marks[j + 1][0] : cnt)); g.setAttribute('aAS', new THREE.BufferAttribute(a, 1)); }
    g.setIndex(cnt > 65535 ? new THREE.BufferAttribute(new Uint32Array(I), 1) : new THREE.BufferAttribute(new Uint16Array(I), 1));
    g.computeBoundingSphere(); g.computeBoundingBox(); triN = I.length / 3; for (const q of [P, N, U, A, W, R, I]) q.length = 0;
    return g;
  }
  const K = { mark, FAR, M, st, set, withSt, rnd, face, faceO, quad, flat, contour, bar, opening, frame, wall, fbox, box2, box6, eave, band, corb, arcade, crenel, balu, extr, butt, local, obox, prism, capPoly, ring, coneRoof, disc, lathe, ringCorb, roof, rod, gableRoof, hipRoof, coping, pinn, finial, epi, flyer, garg, chim, lucarne, steps, geometry, wins, stat, tris: () => triN || I.length / 3, lerp, norm, cross, sub };
  return K;
}
