// topple.js — 整根柱子倒下来（2026-12-26）
//   一根桥墩＋它撑着的半边拱：先发抖、漏沙（约一秒）→ 断口以上整根往湖心倒，越倒越快，倒到一半从上往下一节一节断开 → 半边拱没人撑，一块一块往下掉 → 砸进湖里炸成碎石、掀起大浪和灰
//   怎么做：
//   ① 原本那块大石头里，「断口以上、左右到拱顶为止」的地方不画了（跟打碎同一张小数字图 tBC：23.8 米以上每一层记「剩到哪里为止」）
//   ② 同一刻换上二三十块大石头（形状、砖纹跟原本一样），刚换上去的时候看起来没变，只是多了裂缝
//   ③ 倒：绕着断口靠湖心那条边转，照倒立的杆子算（越歪越快）；每一节歪到自己的角度就脱开，带着当时的速度飞
//   ④ 大石头第一次碰到东西就碎成几块，交给 rubble.js 的物理
//   ⑤ 隔壁那根还撑着的半边拱留着，断口补上一块块参差的石砖
//   用法：const TP = buildTopple(I)（I＝rubble.js 里面的工具）；TP.start(桥墩, { dir })；每格 TP.update(dt)；TP.clear()
const { sin, cos, abs, hypot, min, max, sqrt, floor, random } = Math, mix = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => min(b, max(a, v)), rr = (a, b) => a + (b - a) * random();
const HX = 3.2, HZ = 3.75, ROW = 1.4, MID = 23.5, TOP = 74.6, UP = 23.8, TREM = 1.15, K = 2.3;   // MID＝桥墩中间到拱顶几米；TOP＝桥面；UP＝这个高度以下用一块块石砖记、以上用一层层记；TREM＝先抖几秒；K＝倒得多急
const under = (s) => 40 + sqrt(max(0, 21.041 ** 2 - (abs(s) + 1.291) ** 2));   // 拱底多高（s＝离拱顶几米）：跟 lair.js 的 curve(39.5, 40, 61) 同一条线

export function buildTopple(I) {
  const { lo, piers, clip, brick, chip, unit, corners, middle, spawnBig, drop, put, smoke, pebble, fx } = I, falls = []; let count = 0;
  const cutY = (F, y, n, up) => { const u = unit([n[0], n[1], n[2]]), d = u[0] * n[3] + u[1] * y + u[2] * n[4]; return up ? clip(F, u.map((q) => -q), -d, 7) : clip(F, u, d, 7); };   // 斜斜的一刀；up＝留上面那半
  // 灯座：一根石条托着一个石碗
  const lampStone = (P) => { const c = P.x - P.sx * 4.7, i = P.x - P.sx * HX; let F = brick([c - 1.6, 9.95, P.z - 1.6], [c + 1.6, 11.1, P.z + 1.6], [2, 2, 2, 2, 2, 2]); for (let a = 0; a < 8; a++) { const q = a / 8 * Math.PI * 2, n = unit([cos(q), -0.95, sin(q)]); F = clip(F, n, n[0] * (c + cos(q) * 1.55) + n[1] * 11.1 + n[2] * (P.z + sin(q) * 1.55), 2); } return [F, brick([min(c + P.sx * 0.3, i), 8.9, P.z - 0.75], [max(c + P.sx * 0.3, i), 9.95, P.z + 0.75], [2, 2, 2, 2, 2, 2])]; };
  // 断口以上的石头切成一块块。回 [{ F: [凸的一块, …], hull, arch }]
  function carve(P, rb) {
    let lit = false; const L = [], X0 = P.x - HX, X1 = P.x + HX, z = P.z, inn = P.sx > 0 ? X0 : X1, out = P.sx > 0 ? X1 : X0, bx = (x0, x1, y0, y1, z0, z1, k) => brick([min(x0, x1), y0, min(z0, z1)], [max(x0, x1), y1, max(z0, z1)], k), side = [6, 6, 7, 7, 6, 6];
    const ribs = (y0, y1) => (lo ? [] : [bx(inn, inn - P.sx * 0.8, y0, y1, z - 2.3, z + 2.3, side), bx(inn - P.sx * 0.8, inn - P.sx * 1.5, y0, y1, z - 1.3, z + 1.3, side)]);   // 朝湖心的扶壁
    // 下面：还在的石砖，两层一组
    for (let r = rb + 1; r <= 16; r += lo ? 4 : 2) { const r1 = min(16, r + (lo ? 3 : 1)), F = [], y0 = r * ROW, y1 = (r1 + 1) * ROW; let whole = true; for (let q = r; q <= r1; q++) { const row = I.cells(P, q); if (row.every((c) => !P.S[c.id])) F.push(bx(X0, X1, q * ROW, (q + 1) * ROW, z - HZ, z + HZ, side)); else { whole = false; for (const c of row) if (P.S[c.id] !== 1) { const [a, b] = I.world(P, c); F.push(P.S[c.id] === 2 ? clip(brick(a, b, side), [P.D[c.id * 4], P.D[c.id * 4 + 1], P.D[c.id * 4 + 2]], P.D[c.id * 4 + 3], 7) : brick(a, b, side)); } } } if (whole) F.push(...ribs(y0, y1)); if (y0 < 10.5 && y1 > 9 && !lit) { lit = true; F.push(...lampStone(P)); } if (F.length) L.push({ F, hull: bx(X0, X1, y0, y1, z - HZ, z + HZ, side) }); }
    // 中间到桥面：几刀歪歪的横切
    const ys = lo ? [UP, 40, 57, TOP] : [UP, 29.6, 35.4, 41.6, 48.4, 55, 61.6, 68, TOP], cuts = ys.map((y, i) => (i && i < ys.length - 1 ? [rr(-0.16, 0.16), 1, rr(-0.16, 0.16), P.x, z] : [0, 1, 0, 0, 0])), crown = (z0, z1) => (lo ? [] : [-1, 1].flatMap((s) => { const e = s > 0 ? X1 : X0; return [bx(e, e + s * 1.8, 72.3, 74.7, z0, z1, [2, 2, 2, 2, 7, 7]), bx(e - s * 1.1, e + s * 0.5, TOP, 76.8, z0, z1, [2, 2, 2, 2, 7, 7])]; }));   // crown＝桥面两边的矮墙
    const gap = lo ? [] : [1, -1].filter((w) => !(w > 0 ? P.up : P.dn));   // 哪几边的拱本来就断了：那一面歪歪的、还有几块石砖凸在外面
    for (let i = 0; i + 1 < ys.length; i++) { const ym = (ys[i] + ys[i + 1]) / 2, G = ys[i + 1] > 37 ? gap : [], e = (w) => z + w * (HZ + (G.includes(w) ? 1.9 : 0)); let F = bx(X0, X1, ys[i] - 1.6, ys[i + 1] + 1.6, e(-1), e(1), [6, 6, 7, 7, ys[i] < 40 ? 6 : 7, ys[i] < 40 ? 6 : 7]); for (const w of G) { const n = unit([rr(-0.22, 0.22), rr(-0.30, 0.30), w]); F = clip(F, n, n[0] * P.x + n[1] * ym + n[2] * (z + w * (HZ + rr(0.2, 1.0))), 6); } F = cutY(F, ys[i], cuts[i], true); F = cutY(F, ys[i + 1], cuts[i + 1], false);
      const stub = G.flatMap((w) => [0, 1].map(() => { const h = rr(0.9, 1.7), y = rr(ys[i] + 0.5, ys[i + 1] - h - 0.3), q = rr(1.5, 3.2), x = rr(X0 + 0.1, X1 - q - 0.1), d = rr(1.4, 3.0), a = [x, y, min(z + w * (HZ - 0.4), z + w * (HZ + d))], b = [x + q, y + h, max(z + w * (HZ - 0.4), z + w * (HZ + d))]; return chip(brick(a, b, [2, 2, 2, 2, 2, 2]), [0, 1, 2].map((j) => (a[j] + b[j]) / 2), [0, 1, 2].map((j) => (b[j] - a[j]) / 2), 2, () => random(), 0.7); }));
      L.push({ F: [F, ...ribs(ys[i] + 0.2, ys[i + 1] - 0.2), ...stub, ...(i + 2 === ys.length ? crown(z - HZ, z + HZ) : [])], hull: F }); }
    // 半边拱：直的切几排，每排再横切
    for (const w of [1, -1]) if (w > 0 ? P.up : P.dn) { const nc = lo ? 2 : P.up && P.dn ? 4 : 5; for (let c = 0; c < nc; c++) {
      const s0 = 19.75 * (1 - c / nc), s1 = 19.75 * (1 - (c + 1) / nc), z0 = z + w * (MID - s0), z1 = z + w * (MID - s1), a = under(s0), b = under(s1), n = unit([0, -(abs(z1 - z0)), w * (b - a)]), low = min(a, b), hgt = TOP - (a + b) / 2, m = max(1, Math.round(hgt / (lo ? 15 : 8.2))), base = bx(X0, X1, low - 0.2, TOP, z0, z1, [6, 6, 6, 7, 7, 7]), body = clip(base, n, n[1] * a + n[2] * z0, 6), line = lo ? null : clip(clip(bx(inn - P.sx * 0.45, inn, low - 0.2, max(a, b) + 1.2, z0, z1, [2, 2, 2, 2, 2, 2]), n, n[1] * a + n[2] * z0, 2), n.map((q) => -q), -(n[1] * (a + 0.8) + n[2] * z0), 2), yk = Array.from({ length: m + 1 }, (_, i) => (i === 0 ? low - 1 : i === m ? TOP + 1 : mix((a + b) / 2, TOP, i / m) + rr(-0.8, 0.8))), nk = yk.map(() => [rr(-0.2, 0.2), 1, rr(-0.2, 0.2), P.x, (z0 + z1) / 2]);
      for (let i = 0; i < m; i++) { let F = body; if (i) F = cutY(F, yk[i], nk[i], true); if (i < m - 1) F = cutY(F, yk[i + 1], nk[i + 1], false); if (F.length > 3) L.push({ F: [F, ...(!i && line && line.length > 3 ? [line] : []), ...(i === m - 1 ? crown(z0, z1) : [])], hull: F, arch: (nc - 1 - c) * 0.16 + (m - 1 - i) * 0.05 + rr(0, 0.12) }); } } }   // arch＝晚几秒掉：离拱顶近的先掉
    return L;
  }
  // 这根倒得下来吗
  const can = (P) => !P.fell && !falls.length;
  // 倒下去会压到哪一条（v＝往哪边）：离 (x, z) 最近几米
  const strip = (P, v, x, z) => { let d = 99; for (const s of [6, 17, 28, 39, 50, 60]) d = min(d, hypot(P.x + v[0] * s - x, P.z + v[1] * s - z)); return d; }, AN = [0, 0.3, -0.3, 0.6, -0.6, 0.95, -0.95];
  // 挑一根、挑一个方向：不压到人（17 米）、砸下去的地方离镜头 46 米以上（太近整个画面都是水）、镜头看得到、离 (x, z) 不太远。only＝只看这一根；都不行就回 null
  function choose({ x = 0, z = 13, only = null, seen = true } = {}) {
    const { eye, look, man } = I.view(); let best = null, top = -99; for (const P of only ? [only] : piers) if (can(P)) for (const a of AN) {
      const v = [-P.sx * cos(a), sin(a)], mx = P.x + v[0] * 30, mz = P.z + v[1] * 30, el = eye ? hypot(mx - eye.x, mz - eye.z) : 99, pl = eye ? hypot(P.x - eye.x, P.z - eye.z) : 99; if ((man && strip(P, v, man[0], man[1]) < 17) || el < 46 || (eye && strip(P, v, eye.x, eye.z) < 26)) continue;
      const hit = look && eye ? ((mx - eye.x) * look[0] + (mz - eye.z) * look[1]) / el : 1, see = look && eye ? ((P.x - eye.x) * look[0] + (P.z - eye.z) * look[1]) / pl : 1; if (seen && !only && (hit < 0.72 || see < 0.62)) continue;
      const s = 1.1 * hit + 0.9 * see - abs(hypot(P.x - x, P.z - z) - 48) / 80 - 0.22 * abs(a) - max(0, el - 80) / 100 + rr(0, 0.10); if (s > top) { top = s; best = { P, dir: v }; } }
    return best; }
  // dir＝往哪边倒 [x, z]（不给＝往湖心、偏一点点）
  function start(P, { dir = null, fast = false } = {}) {
    if (!can(P)) return false; let rows = 0, n = 0; for (const c of I.cells(P)) if (P.S[c.id]) { rows += c.r; n++; } const rb = clamp(Math.round(n ? rows / n : rr(4.4, 6.4)), 4, 6), y0 = (rb + 1) * ROW, d = dir || [-P.sx, rr(-0.30, 0.30)], l = hypot(...d), D = [d[0] / l, 0, d[1] / l], L = carve(P, rb), F = { P, t: 0, th: 0.012, om: 0, tr: fast ? 0.55 : TREM, om0: fast ? 0.14 : 0.02, D, ax: [D[2], 0, -D[0]], h: [P.x + D[0] * HX, y0, P.z + D[2] * HX], parts: [], hits: 0, wet: 0 };
    P.fell = true; for (const c of I.cells(P)) { if (c.r > rb) P.S[c.id] = 1; else if (c.r >= rb - 1 && !P.S[c.id] && random() < (c.r === rb ? 0.75 : 0.22)) { const [a, b] = I.world(P, c), u = unit([rr(-0.7, 0.7), rr(0.5, 1), rr(-0.7, 0.7)]), m = [0, 1, 2].map((j) => (a[j] + b[j]) / 2); P.S[c.id] = 2; P.D.set([...u, m[0] * u[0] + m[1] * u[1] + m[2] * u[2] + rr(-0.35, 0.45)], c.id * 4); } }
    I.alloc(); for (const q of L) { const o = spawnBig(q.F, q.hull, P); if (o) F.parts.push({ o, m: [...o.p], arch: q.arch, at: mix(0.37, 0.15, clamp((o.p[1] - y0) / 62)) + rr(-0.02, 0.02), n: rr(0, 9) }); }
    { let b = 99, k = null; for (const q of F.parts) { const e = abs(q.m[1] - y0 - 30); if (q.arch === undefined && e < b) { b = e; k = q.o; } } if (k) k.main = true; }
    P.n++; for (const q of piers) if (q.fell) I.rebuild(q); I.off(P.i, true); falls.push(F); count++; fx.fall?.([P.x, P.z]); fx.shake?.(0.5); dusty(F, lo ? 8 : 26, 0.8); return true;
  }
  // 从裂缝里往外冒的灰
  const dusty = (F, n, k) => { const { P } = F; for (let i = 0; i < n; i++) { const y = F.h[1] + 62 * random() ** 1.7, w = random() < 0.5 ? -1 : 1, u = random() < 0.6; smoke(P.x + (u ? -P.sx * (HX + 0.4) : rr(-3, 3)), y, P.z + (u ? rr(-3.6, 3.6) : w * (HZ + 0.4)), u ? -P.sx * rr(1, 4) * k : 0, -rr(0.5, 3), u ? 0 : w * rr(1, 4) * k, rr(0.6, 1.2), rr(1.6, 3.0), rr(1.4, 2.8), rr(0.35, 0.8) * k, rr(0, 0.3)); } };
  const turn = (v, a, th) => { const c = cos(th), s = sin(th), d = (a[0] * v[0] + a[1] * v[1] + a[2] * v[2]) * (1 - c); return [v[0] * c + (a[1] * v[2] - a[2] * v[1]) * s + a[0] * d, v[1] * c + (a[2] * v[0] - a[0] * v[2]) * s + a[1] * d, v[2] * c + (a[0] * v[1] - a[1] * v[0]) * s + a[2] * d]; };
  function free(o, v, w) { o.st = 1; o.v = v; o.w = w; }
  function update(dt) {
    for (let i = falls.length - 1; i >= 0; i--) { const F = falls[i], { P } = F; F.t += dt; if (dt <= 0) continue;
      const TR = F.tr, sh = F.t < TR ? 0.015 + 0.085 * (F.t / TR) ** 2 : 0.05 * max(0, 1 - (F.t - TR) * 1.4); if (F.t >= TR) { if (!F.go) { F.go = true; F.om = F.om0; fx.snap?.([P.x, P.z]); fx.shake?.(0.9); dusty(F, lo ? 8 : 30, 1.3); } F.om += K * sin(F.th + 0.02) * dt; F.th = min(1.2, F.th + F.om * dt); } else if (random() < dt * 34) { dusty(F, 1, 0.7); for (let j = 0; j < (lo ? 1 : 2); j++) { const w = random() < 0.5; pebble(P.x + (w ? -P.sx * (HX + 0.3) : rr(-3, 3)), F.h[1] + rr(1, 40), P.z + (w ? rr(-3.6, 3.6) : (random() < 0.5 ? -1 : 1) * (HZ + 0.3)), rr(-1, 1), rr(-2, 0), rr(-1, 1), rr(0.08, 0.3)); } }
      if (F.lamp !== 0) { F.lamp = F.t < TR ? 0.55 + 0.45 * sin(F.t * 47) * sin(F.t * 31 + 1) : max(0, 0.7 - (F.t - TR) * 5); I.dim(P.i, F.lamp); }   // 灯先忽明忽暗，断开那一下才灭
      let held = 0; const s2 = sin(F.th / 2), c2 = cos(F.th / 2); for (const q of F.parts) { const { o, m } = q; if (o.st !== 6) continue; const j = [0, 1, 2].map((k) => sh * sin(F.t * (47 + 9 * k) + q.n * 5 + k * 2.1));
        if (q.arch !== undefined) { if (F.t > TR + 0.12 + q.arch) { free(o, [F.D[0] * rr(0.4, 2.4), -rr(0, 1.5), F.D[2] * 1.0 + rr(-0.7, 0.7)], [rr(-0.25, 0.25), rr(-0.15, 0.15), rr(-0.3, 0.3)]); continue; } held++; for (let k = 0; k < 3; k++) o.p[k] = m[k] + j[k]; put(o); continue; }
        const r = turn([m[0] - F.h[0], m[1] - F.h[1], m[2] - F.h[2]], F.ax, F.th); for (let k = 0; k < 3; k++) o.p[k] = F.h[k] + r[k] + j[k]; o.q = [F.ax[0] * s2, F.ax[1] * s2, F.ax[2] * s2, c2]; put(o);
        if (F.th > q.at) { const w = F.ax.map((a) => a * F.om), v = [w[1] * r[2] - w[2] * r[1], w[2] * r[0] - w[0] * r[2], w[0] * r[1] - w[1] * r[0]]; free(o, v, w.map((a) => a * rr(0.8, 1.25) + rr(-0.12, 0.12))); if (!lo) for (let k = 0; k < 3; k++) smoke(o.p[0] + rr(-3, 3), o.p[1] - 3, o.p[2] + rr(-3, 3), v[0] * 0.3, v[1] * 0.3, v[2] * 0.3, rr(1.4, 2.4), rr(2, 4), rr(1.6, 2.8), rr(0.4, 0.7)); } else held++; }
      if (F.t > 14) for (const q of F.parts) if (q.o.st) drop(q.o); if (!held && F.parts.every((q) => !q.o.st)) falls.splice(i, 1); }
  }
  return { can, start, update, get busy() { return falls.length > 0; }, get count() { return count; }, clear() { for (const F of falls) for (const q of F.parts) if (q.o.st) drop(q.o); falls.length = 0; count = 0; }, choose };
}
