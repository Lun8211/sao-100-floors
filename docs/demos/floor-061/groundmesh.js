// 第 61 层：地面和道路「一整张网」（2026-12-22）
// 以前：地面是一张方格网，路面是另外盖在上面的带子，挡土墙又是第三层——三层各算各的高度，
//   接不上的地方就露出草片、板子的厚边、缝、半透明的碎三角。修了七轮，每轮都修好一处又冒出一处。
// 现在：先把平面分成一块块（每一点只属于一块：某条路 / 某条路旁边的铺地 / 自然坡地），每块有自己的高度；
//   方格网碰到两块的交界就沿着交界切开，两边共用同一批点。所以：
//   · 路面底下根本没有草地（草不可能冒出来）
//   · 两块高度不一样的地方，交界线上直接立一道石墙（不可能有缝、不可能悬空）
// 这个文件不碰 three.js，node 也能跑。

const H2 = Math.hypot;

// 把地面切成三角面。
//   o.x0, z0, dx, dz, nx, nz：粗格子；K：一个粗格切成 K × K 个细格
//   o.fine(x, z)：这个粗格要不要细分；o.hide(x, z)：这一角看不看得到（四角都看不到就不画）
//   o.h0(x, z)：天然高度；o.label(x, z, h0) → 哪一块（整数）；o.height(lab, x, z, h0) → 那一块在这里多高
//   o.isRoad(lab)：是路面（不画，路面由 terrace.js 自己铺）；o.skip(x, z)：这一点藏在第几栋房子里（0＝没有）；几个角都在同一栋里才不画——两栋房子中间的窄缝底下也要有地面，不然看得到海
// 回传 { pos, idx, lab（每个点属于哪一块）, segs（交界线：[点1, 点2, 块A, 块B, A在点1的高, A在点2, B在点1, B在点2]） }
export function buildPartition(o) {
  const { x0, z0, dx, dz, nx, nz, K } = o, fx = dx / K, fz = dz / K, W = nx * K + 1, HH = nz * K + 1;
  const f0 = new Uint8Array(nx * nz), f1 = new Uint8Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (o.fine(x0 + (i + 0.5) * dx, z0 + (j + 0.5) * dz)) f0[j * nx + i] = 1;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {   // 往外多一圈
    let v = 0;
    for (let b = -1; b <= 1 && !v; b++) for (let a = -1; a <= 1; a++) { const ii = i + a, jj = j + b; if (ii >= 0 && jj >= 0 && ii < nx && jj < nz && f0[jj * nx + ii]) { v = 1; break; } }
    f1[j * nx + i] = v;
  }
  // 石板和草的分界经过的粗格也细分，不用再往外多一圈（2026-12-22 检查：离路远的地方一格 5 m，分界线跟着格子走成一排 2 m 的大锯齿）
  let nEdge = 0;
  if (o.edge) for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    if (f1[j * nx + i]) continue; const x = x0 + i * dx, z = z0 + j * dz, xm = x + dx / 2, zm = z + dz / 2; if (o.edge(o.label(xm, zm, o.h0(xm, zm)), x, z, dx, dz)) { f1[j * nx + i] = 1; nEdge++; }
  }
  const NOLAB = -32768;
  const id = new Int32Array(W * HH).fill(-1), labs = new Int16Array(W * HH).fill(NOLAB), nat = new Float32Array(W * HH);
  const pos = [], lab = [], idx = [], segs = [];
  const px = (k) => x0 + (k % W) * fx, pz = (k) => z0 + Math.floor(k / W) * fz;
  const L = (k) => { if (labs[k] === NOLAB) { const x = px(k), z = pz(k); nat[k] = o.h0(x, z); labs[k] = o.label(x, z, nat[k]); } return labs[k]; };
  const add = (x, y, z, l) => { pos.push(x, y, z); lab.push(l); return lab.length - 1; };
  const V = (k) => { if (id[k] < 0) { const l = L(k); id[k] = add(px(k), o.height(l, px(k), pz(k), nat[k]) - (o.isRoad(l) ? (o.sinkV ? o.sinkV(l, px(k), pz(k)) : 0.2) : 0), pz(k), l); } return id[k]; };
  const tri = (a, b, c) => idx.push(a, b, c);
  // 一条边上的交界点（两个三角面共用，所以一定对得上）
  const cuts = new Map();
  const soft = (d) => { const t = Math.min(1, Math.max(0, (d - 0.45) / 0.4)); return t * t * (3 - 2 * t); };
  const flush = (d) => { const t = Math.min(1, Math.max(0, (d - 0.18) / 0.14)); return t * t * (3 - 2 * t); };
  const cut = (a, b) => {
    if (a > b) { const t = a; a = b; b = t; }
    const key = a * 4 + (b - a === 1 ? 0 : b - a === W ? 1 : b - a === W - 1 ? 2 : 3);
    let c = cuts.get(key); if (c) return c;
    const la = L(a), lb = L(b), ax = px(a), az = pz(a), ex = px(b) - ax, ez = pz(b) - az, ha = nat[a], hb = nat[b];
    // 一头是路：一定切在真正的路边上（2026-12-22：草坡和路中间夹着一小条铺地时，以前切在草坡 / 铺地那条线上，路底下低 10 cm 的垫层露出来，旁边漏一条缝）
    let lo = 0, hi = 1; const ra = o.isRoad(la), rb = o.isRoad(lb);   // 中间夹着另一条路也算路（以前只认两头那条，铺地会盖到路上来，路口中间躺着一片白色的尖三角）
    for (let q = 0; q < 9; q++) { const m = (lo + hi) / 2, l = o.label(ax + ex * m, az + ez * m, ha + (hb - ha) * m); if (ra === rb ? l === la : ra ? o.isRoad(l) : !o.isRoad(l)) lo = m; else hi = m; }
    const t = Math.min(0.985, Math.max(0.015, (lo + hi) / 2)), x = ax + ex * t, z = az + ez * t, h = ha + (hb - ha) * t;
    c = { key, x, z, h, v: new Map(), y: new Map() }; cuts.set(key, c);
    // 两块差得不多（45 cm 以内）又都不是路：取中间，接成一小段缓坡；45~85 cm 慢慢变回真的一堵矮墙（2026-12-22 检查：差二三十厘米的地方露出一条长青苔的小竖面，像一片片小绿片）
    if (!o.isRoad(la) && !o.isRoad(lb)) { const ya = o.height(la, x, z, h), yb = o.height(lb, x, z, h), m = (ya + yb) / 2, k = soft(Math.abs(ya - yb)); c.y.set(la, m + (ya - m) * k); c.y.set(lb, m + (yb - m) * k); }
    else if (!(o.isRoad(la) && o.isRoad(lb))) { const ya = o.height(la, x, z, h), yb = o.height(lb, x, z, h); const y = o.isRoad(la) ? ya : yb, f = flush(Math.abs(ya - yb)), e = 0.008 * (1 - f); c.y.set(la, o.isRoad(la) ? y : y + (ya - y) * f - e); c.y.set(lb, o.isRoad(lb) ? y : y + (yb - y) * f - e); }   // 铺地的边跟路面完全贴平（2026-12-22 路边不再放凸起的石条，几厘米的小台阶会露成一道黑缝）
    return c;
  };
  const yAt = (c, l) => { let y = c.y.get(l); if (y === undefined) { y = o.height(l, c.x, c.z, c.h); c.y.set(l, y); } return y; };
  const vAt = (c, l) => { let v = c.v.get(l); if (v === undefined) { v = add(c.x, yAt(c, l) - (o.isRoad(l) ? o.sink(l, c.x, c.z) : 0), c.z, l); c.v.set(l, v); } return v; };
  const seg = (p, q, la, lb) => segs.push([p, q, la, lb, yAt(p, la), yAt(q, la), yAt(p, lb), yAt(q, lb)]);
  // 整个粗格都是同一种地、又平（离四角连出来的面不到 5 cm）、石板 / 草也没有分界：不用细分（省三角面；挨着细格子的边照样多放点，不会裂）
  let nPlain = 0;
  // 太小的一块（不到 5 个格点、约 6 平方米以内，又跟旁边差 12 cm 以上）并进旁边那块（2026-12-22 检查：房子墙边的石板地上陷下去一个 1 平方米的小坑、或鼓起一小块，全城十几处）
  const relab = [];
  if (o.tiny) {
    const seen = new Uint8Array(W * HH), inF = (k) => { const a = k % W, b = (k - a) / W; return f1[Math.min(nz - 1, Math.floor(b / K)) * nx + Math.min(nx - 1, Math.floor(a / K))] === 1; };
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      if (!f1[j * nx + i]) continue;
      for (let q = 0; q < K; q++) for (let p = 0; p < K; p++) {
        const k0 = (j * K + q) * W + i * K + p; if (seen[k0]) continue; seen[k0] = 1; const l = L(k0); if (o.isRoad(l)) continue;
        const st = [k0], mem = []; let out = false;
        while (st.length) { const c = st.pop(), a = c % W; if (mem.length < 6) mem.push(c); for (const n of [a > 0 ? c - 1 : -1, a < W - 1 ? c + 1 : -1, c - W, c + W]) { if (n < 0 || n >= W * HH) continue; if (!inF(n)) { out = true; continue; } if (!seen[n] && L(n) === l) { seen[n] = 1; st.push(n); } } }
        if (out || mem.length > 4) continue;
        const cnt = new Map(); for (const c of mem) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const m = L(c + b * W + a); if (m !== l && !o.isRoad(m)) cnt.set(m, (cnt.get(m) || 0) + 1); }
        let best = null; for (const [m, v] of cnt) if (best === null || v > cnt.get(best)) best = m; if (best === null) continue;
        let d = 0; for (const c of mem) d = Math.max(d, Math.abs(o.height(l, px(c), pz(c), nat[c]) - o.height(best, px(c), pz(c), nat[c]))); if (d < 0.12) continue;
        for (const c of mem) { labs[c] = best; relab.push(c); }
      }
    }
  }
  if (o.plain) for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    if (!f1[j * nx + i]) continue;
    const a = i * K, b = j * K, l = L(b * W + a); if (o.isRoad(l)) continue;
    let ok = true; for (let q = 0; q <= K && ok; q++) for (let p = 0; p <= K; p++) if (L((b + q) * W + a + p) !== l) { ok = false; break; }
    if (!ok) continue;
    const H = (p, q) => { const k = (b + q) * W + a + p; return o.height(l, px(k), pz(k), nat[k]); }, h0 = H(0, 0), h1 = H(K, 0), h2 = H(0, K), h3 = H(K, K); let m0 = 9, m1 = -9;
    for (let q = 0; q <= K && ok; q += 2) for (let p = 0; p <= K; p += 2) {
      const u = p / K, v = q / K, k = (b + q) * W + a + p; if (Math.abs(H(p, q) - ((h0 * (1 - u) + h1 * u) * (1 - v) + (h2 * (1 - u) + h3 * u) * v)) > 0.05) { ok = false; break; }
      const m = o.plain(px(k), pz(k)); m0 = Math.min(m0, m); m1 = Math.max(m1, m);
    }
    if (ok && m1 - m0 < 0.1) { f1[j * nx + i] = 0; nPlain++; }
  }
  let nCut = 0, nBack = 0;
  const cell0 = (a, b, c) => {   // 三个格点（顺序跟原来的地面一样）
    const la = L(a), lb = L(b), lc = L(c);
    if (o.skip) { const h = o.skip(px(a), pz(a)); if (h && h === o.skip(px(b), pz(b)) && h === o.skip(px(c), pz(c))) return; }
    if (la === lb && lb === lc) { if (!o.isRoad(la) || (o.under3 && o.under3((px(a) + px(b) + px(c)) / 3, (pz(a) + pz(b) + pz(c)) / 3))) tri(V(a), V(b), V(c)); return; }
    nCut++;
    if (la !== lb && lb !== lc && la !== lc) {   // 三块碰在一起：中间加一个点
      const ab = cut(a, b), bc = cut(b, c), ca = cut(c, a);
      const m = { key: -1 - nCut, x: (ab.x + bc.x + ca.x) / 3, z: (ab.z + bc.z + ca.z) / 3, h: (ab.h + bc.h + ca.h) / 3, v: new Map(), y: new Map() };
      // 只有一块是路：角点要落在路边线上（以前放在三个切点的中间，离路边差二三十厘米，铺地缺一个小三角；凸起的路边石拿掉以后就露出来了）
      { const ra = o.isRoad(la), rb = o.isRoad(lb), rc = o.isRoad(lc); if (+ra + +rb + +rc === 1) { const [X, Y, Z] = ra ? [ab, ca, bc] : rb ? [ab, bc, ca] : [bc, ca, ab], ux = Y.x - X.x, uz = Y.z - X.z, t = Math.min(0.92, Math.max(0.08, ((Z.x - X.x) * ux + (Z.z - X.z) * uz) / (ux * ux + uz * uz || 1))); m.x = X.x + ux * t; m.z = X.z + uz * t; m.h = X.h + (Y.h - X.h) * t; } }
      // 两块是路、一块不是：把三角形一层层缩小，每次留下「三块都碰得到」的那一小块，追到真正碰头的点（2026-12-22 检查：以前放在三个切点的中间，
      //   铺地的尖角会戳进路里半米多，两条路高低不一样时，路口角上就翘着两片带青苔的石片）
      if (+o.isRoad(la) + +o.isRoad(lb) + +o.isRoad(lc) === 2) {
        const kind = (l) => (o.isRoad(l) ? l : -1), K3 = [kind(la), kind(lb), kind(lc)], has = (t) => K3.every((k) => t.some((p) => p[3] === k));
        const mid = (A, B) => { const x = (A[0] + B[0]) / 2, z = (A[1] + B[1]) / 2, h = (A[2] + B[2]) / 2; return [x, z, h, kind(o.label(x, z, h))]; };
        let T = [a, b, c].map((k, i) => [px(k), pz(k), nat[k], K3[i]]), deep = 0;
        for (; deep < 6; deep++) { const [A, B, C] = T, D = mid(A, B), E = mid(B, C), F = mid(C, A), t = [[D, E, F], [A, D, F], [D, B, E], [F, E, C]].find(has); if (!t) break; T = t; }
        if (deep) { m.x = (T[0][0] + T[1][0] + T[2][0]) / 3; m.z = (T[0][1] + T[1][1] + T[2][1]) / 3; m.h = (T[0][2] + T[1][2] + T[2][2]) / 3; }
        else {   // 碰头点不在这一格里（其中一条路只蹭到一个角）：角点落在「铺地和路」两个切点的连线上
          const [X, Y, Z] = !o.isRoad(la) ? [ab, ca, bc] : !o.isRoad(lb) ? [ab, bc, ca] : [bc, ca, ab], ux = Y.x - X.x, uz = Y.z - X.z, t = Math.min(0.92, Math.max(0.08, ((Z.x - X.x) * ux + (Z.z - X.z) * uz) / (ux * ux + uz * uz || 1)));
          m.x = X.x + ux * t; m.z = X.z + uz * t; m.h = X.h + (Y.h - X.h) * t;
        }
      }
      { const ls = [la, lb, lc].filter((l) => !o.isRoad(l)); if (ls.length > 1) { const ys = ls.map((l) => o.height(l, m.x, m.z, m.h)), mn = ys.reduce((s, v) => s + v, 0) / ys.length, k2 = soft(Math.max(...ys) - Math.min(...ys)); ls.forEach((l, i) => m.y.set(l, mn + (ys[i] - mn) * k2)); } }
      { const rs = [la, lb, lc].filter((l) => o.isRoad(l)); if (rs.length) { const yr = Math.max(...rs.map((l) => o.height(l, m.x, m.z, m.h))); for (const l of [la, lb, lc]) if (!o.isRoad(l)) { const y0 = m.y.get(l) ?? o.height(l, m.x, m.z, m.h); const f = flush(Math.abs(y0 - yr)); m.y.set(l, yr + (y0 - yr) * f - 0.008 * (1 - f)); } } }
      for (const [k, l, p, q] of [[a, la, ab, ca], [b, lb, bc, ab], [c, lc, ca, bc]]) { const v = V(k), vp = vAt(p, l), vm = vAt(m, l), vq = vAt(q, l); tri(v, vp, vm); tri(v, vm, vq); }
      seg(ab, m, la, lb); seg(bc, m, lb, lc); seg(ca, m, lc, la);
      return;
    }
    // 两个一样、一个不一样：转到「第一个点是不一样的那个」
    let p = a, q = b, r = c; if (la === lc) { p = b; q = c; r = a; } else if (la === lb) { p = c; q = a; r = b; }
    const lp = L(p), lq = L(q), pq = cut(p, q), rp = cut(r, p);
    // 路的那一半也垫一层，比路面低一点点（2026-12-22）：两条路和铺地三块碰头的角上，方格切出来的边跟路面的边会差一点，底下垫着就不会露洞
    //   只有一条路经过的地方用不上（路面、路缘石自己盖得住），省一大半
    if (!(o.isRoad(lp) || o.isRoad(lq)) || !o.under || o.under(pq.x, pq.z)) tri(V(p), vAt(pq, lp), vAt(rp, lp)); else if (!o.isRoad(lp)) tri(V(p), vAt(pq, lp), vAt(rp, lp));
    if (!o.isRoad(lq) || !o.under || o.under(pq.x, pq.z)) { const v1 = vAt(pq, lq), v2 = vAt(rp, lq); tri(v1, V(q), V(r)); tri(v1, V(r), v2); }
    seg(pq, rp, lp, lq);
  };
  // 两条路夹出来的尖角比一格（1.25 m）还窄：格点采不到，那里只剩路底垫的那层，低十几厘米，看起来是个小黑坑（2026-12-22 第二轮检查：全城 155 处）
  //   → 这一格一层层对半切（最小 16 cm），是铺地 / 草坡、又没铺到的，照路边线切好补上。补上的点记在 patch（后面抹平坡地时不动它）
  const patch = [];
  const fill = (a, b, c, from) => {
    const la = L(a); if (la === L(b) && la === L(c) && !o.isRoad(la)) return;
    const P = [a, b, c].map((k) => [px(k), pz(k), nat[k]]); if (!o.tip((P[0][0] + P[1][0] + P[2][0]) / 3, (P[0][1] + P[1][1] + P[2][1]) / 3)) return;
    if (o.skip) { const h = o.skip(P[0][0], P[0][1]); if (h && h === o.skip(P[1][0], P[1][1]) && h === o.skip(P[2][0], P[2][1])) return; }
    const st = []; for (let k = from; k < idx.length; k += 3) if (!o.isRoad(lab[idx[k]])) st.push(idx[k] * 3, idx[k + 1] * 3, idx[k + 2] * 3);   // 这一格已经铺好的
    const cov = (p) => { for (let k = 0; k < st.length; k += 3) { const i = st[k], j = st[k + 1], m = st[k + 2], ex = pos[j] - pos[i], ez = pos[j + 2] - pos[i + 2], gx = pos[m] - pos[i], gz = pos[m + 2] - pos[i + 2], d = ex * gz - gx * ez; if (Math.abs(d) < 1e-9) continue; const qx = p[0] - pos[i], qz = p[1] - pos[i + 2], u = (qx * gz - gx * qz) / d, v = (ex * qz - qx * ez) / d; if (u > -0.01 && v > -0.01 && u + v < 1.01) return 1; } return 0; };
    const ids = new Map(), put = (p, l, y) => { const key = Math.round(p[0] * 500) + ',' + Math.round(p[1] * 500) + ',' + l; let v = ids.get(key); if (v === undefined) { v = add(p[0], y === undefined ? o.height(l, p[0], p[1], p[2]) : y, p[1], l); ids.set(key, v); patch.push(v); } return v; };
    const mix = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
    const go = (A, B, C, lv) => {
      const c = [(A[0] + B[0] + C[0]) / 3, (A[1] + B[1] + C[1]) / 3, (A[2] + B[2] + C[2]) / 3], fc = o.edgeAt(c[0], c[1]), r = (fx * 0.76) / (1 << lv); if (fc < -r) return;   // 整片都在路里
      const n = cov(A) + cov(B) + cov(C) + cov(c); if (n === 4) return;
      if (fc > r && (n === 0 || lv === 3)) { const l = o.tipLab(c[0], c[1], c[2]); if (l !== null) tri(put(A, l), put(B, l), put(C, l)); return; }
      const split = () => { const D = mix(A, B, 0.5), E = mix(B, C, 0.5), F = mix(C, A, 0.5); go(A, D, F, lv + 1); go(D, B, E, lv + 1); go(F, E, C, lv + 1); go(D, E, F, lv + 1); }; if (lv < 2) return split();
      const T = [A, B, C], f = T.map((p) => o.edgeAt(p[0], p[1])), Q = []; let l0 = null;
      for (let i = 0; i < 3; i++) {
        const p = T[i], q = T[(i + 1) % 3], u = f[i] > 0, v = f[(i + 1) % 3] > 0; if (u) { Q.push([p]); if (l0 === null) l0 = o.tipLab(p[0], p[1], p[2]); }
        if (u !== v) { let s = 0, e = 1; for (let k = 0; k < 7; k++) { const m = (s + e) / 2, w = mix(p, q, m); if (o.edgeAt(w[0], w[1]) > 0 === u) s = m; else e = m; } const w = mix(p, q, u ? e : s); Q.push([mix(p, q, (s + e) / 2), o.label(w[0], w[1], w[2])]); }
      }
      if (lv < 3) { const w = Q.filter((x) => x.length > 1); if ((fc > 0 && f.every((d) => d <= 0)) || w.length > 2 || (w.length === 2 && Math.abs(o.edgeAt((w[0][0][0] + w[1][0][0]) / 2, (w[0][0][1] + w[1][0][1]) / 2)) > 0.03)) return split(); }   // 31 cm 一片切不准（尖角更窄、边太弯）才再细一层
      if (Q.length < 3 || l0 === null) return;
      { const m = [0, 1].map((k) => Q.reduce((s, w) => s + w[0][k], 0) / Q.length); if (cov(m) && Q.every(([w]) => { const d = Math.hypot(m[0] - w[0], m[1] - w[1]), t = Math.min(1, 0.05 / (d || 1)); return cov([w[0] + (m[0] - w[0]) * t, w[1] + (m[1] - w[1]) * t]); })) return; }   // 已经铺到了（路边是弯的，方格切的直边差几厘米不算，路缘石盖着）
      const v = Q.map(([p, rl]) => { if (rl === undefined || !o.isRoad(rl)) return put(p, l0); const y0 = o.height(l0, p[0], p[1], p[2]), yr = o.height(rl, p[0], p[1], p[2]), k = flush(Math.abs(y0 - yr)); return put(p, l0, yr + (y0 - yr) * k - 0.008 * (1 - k)); });   // 挨着路的边跟路面贴平（跟 cut 里一样）
      for (let k = 1; k + 1 < v.length; k++) if (v[0] !== v[k] && v[k] !== v[k + 1] && v[0] !== v[k + 1]) tri(v[0], v[k], v[k + 1]);
    };
    go(P[0], P[1], P[2], 0);
  };
  const cell = (a, b, c) => { const from = idx.length; cell0(a, b, c); if (o.tip) fill(a, b, c, from); };
  const quad = (a, b, s) => { const p00 = b * W + a, p10 = p00 + s, p01 = p00 + s * W, p11 = p01 + s; cell(p00, p01, p10); cell(p10, p01, p11); };
  const isF = (i, j) => i >= 0 && j >= 0 && i < nx && j < nz && f1[j * nx + i] === 1;
  let nFine = 0, nHide = 0;
  const sm = new Map();   // 2 × 2 小块里 9 个点是不是同一种地
  const simple = (A, Bb) => { const key = Bb * W + A; let v = sm.get(key); if (v === undefined) { const l = L(key); v = true; for (let q = 0; q < 3 && v; q++) for (let p = 0; p < 3; p++) if (L(key + q * W + p) !== l) { v = false; break; } sm.set(key, v); } return v; };
  const busy = (A, Bb) => { if (A < 0 || Bb < 0 || A >= nx * K || Bb >= nz * K) return false; return isF(Math.floor(A / K), Math.floor(Bb / K)) && !simple(A, Bb); };   // 隔壁那块是最细的（共用的边上多一个点）
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const a = i * K, b = j * K;
    if (f1[j * nx + i]) {   // 细分的格子：再看每个 2 × 2 小块——整块都是同一种地的画粗一点，只有交界经过的才画最细
      nFine++;
      for (let q = 0; q < K; q += 2) for (let p = 0; p < K; p += 2) {
        const A = a + p, Bb = b + q;
        if (!simple(A, Bb)) { for (let v = 0; v < 2; v++) for (let u = 0; u < 2; u++) quad(A + u, Bb + v, 1); continue; }
        const l = L(Bb * W + A); if (o.isRoad(l) && !(o.under3 && o.under3(px(Bb * W + A + 1), pz((Bb + 1) * W + A)))) continue;
        const k0 = Bb * W + A; if (o.skip) { const h = o.skip(px(k0), pz(k0)); if (h && h === o.skip(px(k0 + 2), pz(k0)) && h === o.skip(px(k0 + 2 * W + 2), pz(k0 + 2 * W + 2)) && h === o.skip(px(k0), pz(k0 + 2 * W))) continue; }
        const N1 = busy(A, Bb - 2), E1 = busy(A + 2, Bb), S1 = busy(A, Bb + 2), W1 = busy(A - 2, Bb), g = (u, v) => V((Bb + v) * W + A + u);
        if (!N1 && !E1 && !S1 && !W1) { const p00 = g(0, 0), p10 = g(2, 0), p01 = g(0, 2), p11 = g(2, 2); tri(p00, p01, p10); tri(p10, p01, p11); continue; }
        const per = [g(0, 0)]; if (N1) per.push(g(1, 0)); per.push(g(2, 0)); if (E1) per.push(g(2, 1)); per.push(g(2, 2)); if (S1) per.push(g(1, 2)); per.push(g(0, 2)); if (W1) per.push(g(0, 1));
        const c = g(1, 1); for (let k = 0; k < per.length; k++) tri(c, per[(k + 1) % per.length], per[k]);
      }
      continue;
    }
    if (o.hide && o.hide(x0 + i * dx, z0 + j * dz) && o.hide(x0 + (i + 1) * dx, z0 + j * dz) && o.hide(x0 + i * dx, z0 + (j + 1) * dz) && o.hide(x0 + (i + 1) * dx, z0 + (j + 1) * dz)) { nHide++; continue; }
    const U = isF(i, j - 1), Rr = isF(i + 1, j), Dn = isF(i, j + 1), Lf = isF(i - 1, j), g = (p, q) => V((b + q) * W + a + p);
    if (!U && !Rr && !Dn && !Lf) { const p00 = g(0, 0), p10 = g(K, 0), p01 = g(0, K), p11 = g(K, K); tri(p00, p01, p10); tri(p10, p01, p11); continue; }
    const per = [];   // 挨着细格子的边多几个点，从中心放射着切，接缝不会裂
    const on = (nb, k, A, Bb) => k % K === 0 || (nb && (k % 2 === 0 || busy(A, Bb)));   // 隔壁细格子真的用到的点才放
    for (let k = 0; k < K; k++) if (on(U, k, a + (k & ~1), b - 2)) per.push(g(k, 0));
    for (let k = 0; k < K; k++) if (on(Rr, k, a + K, b + (k & ~1))) per.push(g(K, k));
    for (let k = K; k > 0; k--) if (on(Dn, k, a + (k & ~1), b + K)) per.push(g(k, K));
    for (let k = K; k > 0; k--) if (on(Lf, k, a - 2, b + (k & ~1))) per.push(g(0, k));
    const c = g(K >> 1, K >> 1);
    for (let k = 0; k < per.length; k++) tri(c, per[(k + 1) % per.length], per[k]);
  }
  // 边线修顺：交界点是方格切出来的，连起来有小锯齿。沿着边线来回平均几次（最多挪 0.4 m），地面、石墙用的是同一批点，所以一起动、还是对得上
  //   （2026-12-22 检查：以前只把石墙修顺、地面没动，墙外面露出一片片草尖）。挨着路面的点不动（要跟路面的边对齐）
  {
    const nb = new Map(), fix = new Set();
    for (const s of segs) { const r = o.isRoad(s[2]) || o.isRoad(s[3]); for (const [a, b] of [[s[0], s[1]], [s[1], s[0]]]) { if (r) fix.add(a); let l = nb.get(a); if (!l) nb.set(a, (l = [])); l.push(b); } }
    const mv = []; for (const [p, l] of nb) if (!fix.has(p) && l.length === 2) { p.ox = p.x; p.oz = p.z; mv.push([p, l[0], l[1]]); }
    for (let q = 0; q < 6; q++) {
      const nx2 = mv.map(([p, a, b]) => [0.4 * p.x + 0.3 * (a.x + b.x), 0.4 * p.z + 0.3 * (a.z + b.z)]);
      mv.forEach(([p], i) => { let [x, z] = nx2[i]; const d = H2(x - p.ox, z - p.oz); if (d > 0.4) { x = p.ox + ((x - p.ox) * 0.4) / d; z = p.oz + ((z - p.oz) * 0.4) / d; } p.x = x; p.z = z; });
    }
    const own = new Map(), put = (p) => { for (const v of p.v.values()) { pos[v * 3] = p.x; pos[v * 3 + 2] = p.z; } };
    for (const [p] of mv) { put(p); for (const v of p.v.values()) own.set(v, p); }
    // 挪过头的三角面会翻面（翻了面就不画＝一条看穿到湖的缝）：哪个三角面翻了，就把它身上挪过的点退回原位，再查，直到没有
    let back = 0;
    for (let it = 0; it < 12; it++) {
      let bad = 0;
      for (let k = 0; k < idx.length; k += 3) {
        const a = idx[k], b = idx[k + 1], c = idx[k + 2], A = own.get(a), Bp = own.get(b), C = own.get(c); if (!A && !Bp && !C) continue;
        const s = (pos[b * 3 + 2] - pos[a * 3 + 2]) * (pos[c * 3] - pos[a * 3]) - (pos[b * 3] - pos[a * 3]) * (pos[c * 3 + 2] - pos[a * 3 + 2]);   // 正的＝朝上
        if (s > 1e-4) continue;
        for (const p of [A, Bp, C]) if (p && (p.x !== p.ox || p.z !== p.oz)) { p.x = p.ox; p.z = p.oz; put(p); bad++; back++; }
      }
      if (!bad) break;
    }
    nBack = back;
  }
  return { pos, idx, lab, segs, patch, relab: relab.map((k) => id[k]).filter((v) => v >= 0), stats: { edge: nEdge, tiny: relab.length, fine: nFine, hide: nHide, plain: nPlain, cut: nCut, back: nBack, tris: idx.length / 3 } };
}

// 把交界线一小截一小截接成长线。keep(seg) → 0 不要 / 1 A 高 / 2 B 高；同一对块、同一边高的才接在一起
// 回传 [{ pts: [{x, z, lo, hi}], closed }]；沿线往前走时，高的那一块在左手边（-tz, tx 的反向，见 extrude 的 side）
//   strict：只接同一对块的（垫底石面用：换了一对块，同一个点的高低也不一样，接在一起会少封一个三角）
export function chainSegs(segs, keep, strict = false) {
  const at = new Map(), S = [];
  for (const s of segs) {
    const k = keep(s); if (!k) continue;
    const up = k === 1 ? [s[4], s[5]] : [s[6], s[7]], dn = k === 1 ? [s[6], s[7]] : [s[4], s[5]];
    const o = { p: s[0], q: s[1], hu: up, hd: dn, tag: k === 1 ? s[2] + '|' + s[3] : s[3] + '|' + s[2], used: false }; S.push(o);
    for (const e of [s[0], s[1]]) { let l = at.get(e); if (!l) at.set(e, (l = [])); l.push(o); }
  }
  const out = [];
  const next = (e, tag) => { const c = at.get(e).filter((s) => !s.used); return c.find((s) => s.tag === tag) || (strict ? undefined : c[0]); };
  // 先从端点（只接一截的点）开始，剩下的是圈
  const order = S.filter((s) => at.get(s.p).length === 1 || at.get(s.q).length === 1).concat(S);
  for (const s0 of order) {
    if (s0.used) continue; s0.used = true;
    const flip = at.get(s0.p).length !== 1 && at.get(s0.q).length === 1;
    const st = (s, e) => ({ x: e.x, z: e.z, lo: e === s.p ? s.hd[0] : s.hd[1], hi: e === s.p ? s.hu[0] : s.hu[1], tag: s.tag });
    let head = flip ? s0.q : s0.p, cur = flip ? s0.p : s0.q; const pts = [st(s0, head), st(s0, cur)];
    for (;;) {
      const n = next(cur, s0.tag); if (!n) break;
      n.used = true; cur = n.p === cur ? n.q : n.p; pts.push(st(n, cur));
      if (cur === head) break;
    }
    if (cur !== head) for (;;) { const n = next(head, s0.tag); if (!n) break; n.used = true; head = n.p === head ? n.q : n.p; pts.unshift(st(n, head)); }
    out.push({ pts, closed: cur === head && pts.length > 3, seg0: s0 });
  }
  return out;
}

// 把线修顺、每 step 米重新取一个点（格子切出来的点间距忽长忽短）
export function smoothLine(pts, closed, step = 0.6, passes = 2) {
  let P = pts.map((p) => ({ ...p }));
  if (closed) P.pop();
  for (let q = 0; q < passes; q++) {
    const n = P.length, Q = P.map((p) => ({ ...p }));
    for (let i = 0; i < n; i++) {
      if (!closed && (i === 0 || i === n - 1)) continue;
      const a = P[(i + n - 1) % n], b = P[(i + 1) % n], c = P[i];
      Q[i].x = 0.25 * a.x + 0.5 * c.x + 0.25 * b.x; Q[i].z = 0.25 * a.z + 0.5 * c.z + 0.25 * b.z;
    }
    P = Q;
  }
  if (closed) P.push({ ...P[0] });
  const cum = [0]; for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + H2(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z));
  const L = cum[cum.length - 1]; if (L < 0.05) return [];
  const m = Math.max(1, Math.round(L / step)), out = []; let k = 1;
  for (let j = 0; j <= m; j++) {
    const s = (L * j) / m; while (k < P.length - 1 && cum[k] < s) k++;
    const t = (s - cum[k - 1]) / ((cum[k] - cum[k - 1]) || 1), a = P[k - 1], b = P[k], f = (u) => a[u] + (b[u] - a[u]) * t;
    out.push({ x: f('x'), z: f('z'), lo: f('lo'), hi: f('hi'), s });
  }
  // 高度：高的那边取附近最高再平均（墙顶不会一格一格跳），低的那边取附近最低（墙脚一定埋进土里）
  const n = out.length, hi = out.map((p) => p.hi), lo = out.map((p) => p.lo), at = (i) => (closed ? ((i % n) + n) % n : Math.min(n - 1, Math.max(0, i)));
  const mx = hi.map((_, i) => Math.max(hi[at(i - 1)], hi[i], hi[at(i + 1)])), mn = lo.map((_, i) => Math.min(lo[at(i - 1)], lo[i], lo[at(i + 1)]));
  for (let i = 0; i < n; i++) { let s = 0, w = 0; for (let d = -3; d <= 3; d++) { const v = 4 - Math.abs(d); s += mx[at(i + d)] * v; w += v; } out[i].hi = s / w; out[i].lo = mn[i]; }
  return out;
}

// 省三角面：几乎在一条直线上的点拿掉（位置差 tol 米以内、高度差 ty 米以内），最长 maxL 米留一个
export function thin(pts, tol = 0.02, ty = 0.02, maxL = 6) {
  const n = pts.length; if (n < 3) return pts; const keep = new Uint8Array(n); keep[0] = keep[n - 1] = 1;
  const cum = [0]; for (let i = 1; i < n; i++) cum.push(cum[i - 1] + H2(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
  const st = [[0, n - 1]];
  while (st.length) {
    const [a, b] = st.pop(); if (b - a < 2) continue; const A = pts[a], B = pts[b], L = cum[b] - cum[a]; let w = -1, wi = -1;
    for (let i = a + 1; i < b; i++) {
      const t = (cum[i] - cum[a]) / (L || 1), p = pts[i]; let e = H2(p.x - A.x - (B.x - A.x) * t, p.z - A.z - (B.z - A.z) * t) / tol;
      for (const k of ['y', 'hi', 'lo', 'kh']) if (p[k] !== undefined) e = Math.max(e, Math.abs(p[k] - A[k] - (B[k] - A[k]) * t) / (k === 'lo' ? ty * 6 : k === 'kh' ? 0.12 : ty));
      if (e > w) { w = e; wi = i; }
    }
    if (w > 1 || L > maxL) { if (w <= 1) wi = (a + b) >> 1; keep[wi] = 1; st.push([a, wi], [wi, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

// 沿一条线挤出一道实心的石墙 / 路缘石。
//   pts：[{x, z, …}]；side：+1 / -1（断面的正方向在线的哪一边）；prof(p) → [[往旁边几米, 高, 哪种石头], …]（从墙脚一路绕到另一边墙脚）
//   out：{ pos, nor, uv, idx }；uv＝[沿线几米, 沿断面几米, 哪种石头, 离墙脚几米]（四个一组）
// 一圈点（可以有凹角）切成三角形，回传编号；切不动（自己交叉）就照旧从第一点扇形分
function earCut(Q) {
  const n = Q.length, L = Q.map((_, i) => i), out = [], cr = (a, b, c) => (Q[b][0] - Q[a][0]) * (Q[c][1] - Q[a][1]) - (Q[b][1] - Q[a][1]) * (Q[c][0] - Q[a][0]);
  let A = 0; for (let i = 0; i < n; i++) { const p = Q[i], q = Q[(i + 1) % n]; A += p[0] * q[1] - q[0] * p[1]; } const sg = A > 0 ? 1 : -1;
  while (L.length > 3) {
    let hit = -1; for (let i = 0; i < L.length && hit < 0; i++) {
      const a = L[(i + L.length - 1) % L.length], b = L[i], c = L[(i + 1) % L.length], v = cr(a, b, c) * sg; if (v < -1e-9) continue;
      if (v > 1e-9 && L.some((k) => k !== a && k !== b && k !== c && cr(a, b, k) * sg >= -1e-9 && cr(b, c, k) * sg >= -1e-9 && cr(c, a, k) * sg >= -1e-9)) continue;
      if (v > 1e-9) out.push([a, b, c]); hit = i;
    }
    if (hit < 0) return Array.from({ length: n - 2 }, (_, j) => [0, j + 1, j + 2]);
    L.splice(hit, 1);
  }
  out.push(L); return out;
}
export function extrude(out, pts, side, prof, closed = false, foot = (p) => p.lo) {
  const n = pts.length; if (n < 2) return 0;
  const N = pts.map((p, i) => {   // 转弯处的方向：前后两截的平均，拉长一点让墙一样厚
    const a = i > 0 ? pts[i - 1] : closed ? pts[n - 2] : null, b = i < n - 1 ? pts[i + 1] : closed ? pts[1] : null;
    const u = a ? [p.x - a.x, p.z - a.z] : null, v = b ? [b.x - p.x, b.z - p.z] : null, nm = (q) => { const l = H2(q[0], q[1]) || 1; return [-q[1] / l * side, q[0] / l * side]; };
    const A = u ? nm(u) : nm(v), B = v ? nm(v) : A; let mx = A[0] + B[0], mz = A[1] + B[1]; const l = H2(mx, mz);
    if (l < 0.3) return A; mx /= l; mz /= l;
    const k = Math.min(1.6, 1 / Math.max(0.3, mx * A[0] + mz * A[1])); return [mx * k, mz * k];
  });
  const PR = pts.map((p) => prof(p)), M = PR[0].length, cum = [0];
  for (let i = 1; i < n; i++) cum.push(cum[i - 1] + H2(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
  const P = (i, j) => [pts[i].x + N[i][0] * PR[i][j][0], PR[i][j][1], pts[i].z + N[i][1] * PR[i][j][0]];
  const push = (p, nr, u, v, kind, h) => { out.pos.push(p[0], p[1], p[2]); out.nor.push(nr[0], nr[1], nr[2]); out.uv.push(u, v, kind, h); return out.pos.length / 3 - 1; };
  const s0 = pts[0].s0 || 0;
  for (let j = 0; j + 1 < M; j++) {
    let prev = null;
    for (let i = 0; i < n; i++) {   // 断面的每一个面：沿线法线连续（转弯是顺的），面和面之间是硬边
      const a = PR[i][j], b = PR[i][j + 1], dO = b[0] - a[0], dY = b[1] - a[1], l = H2(dO, dY) || 1, no = -dY / l, ny = dO / l, nl = H2(N[i][0], N[i][1]) || 1;
      const nr = [N[i][0] / nl * no, ny, N[i][1] / nl * no], ft = foot(pts[i]);
      const steep = Math.abs(dY) > Math.abs(dO), va = steep ? a[1] : a[0], vb = steep ? b[1] : b[0];   // 立着的面照高度排砖（一排排是平的），平的面照宽度
      const p0 = push(P(i, j), nr, s0 + cum[i], va, a[2], a[1] - ft), p1 = push(P(i, j + 1), nr, s0 + cum[i], vb, a[2], b[1] - ft);
      if (prev) { if (side > 0) out.idx.push(prev[0], prev[1], p0, p0, prev[1], p1); else out.idx.push(prev[0], p0, prev[1], p0, p1, prev[1]); }
      prev = [p0, p1];
    }
  }
  if (!closed) for (const [i, d] of [[0, -1], [n - 1, 1]]) {   // 两头封口
    const q = i ? pts[n - 2] : pts[1], tx = (pts[i].x - q.x), tz = (pts[i].z - q.z), l = H2(tx, tz) || 1, nr = [tx / l, 0, tz / l], ft = foot(pts[i]);
    // capEnd：压顶那一截（断面里连着的「磨平的石条」）跟墙身分开封，用同一种石头——以前整片都是粗石头，平滑的压顶到转角就断了，石条的断头还长青苔
    const Q = PR[i], all = Q.map((_, j) => j), a0 = Q.findIndex((a) => a[2] > 0.5); let a1 = a0; while (a0 >= 0 && a1 < M - 1 && Q[a1][2] > 0.5) a1++;
    for (const [L, kind] of a1 - a0 > 1 ? [[all.slice(a0, a1 + 1), 1], [all.filter((j) => j <= a0 || j >= a1), 0]] : [[all, 0]]) {
      if (L.length < 3) continue; const vs = L.map((j) => push(P(i, j), nr, Q[j][0] + (kind ? 0.3 : 0), Q[j][1], kind, kind ? 1.2 : Q[j][1] - ft));
      for (const [a, b, c] of earCut(L.map((j) => Q[j]))) { if ((d > 0) === (side > 0)) out.idx.push(vs[a], vs[b], vs[c]); else out.idx.push(vs[a], vs[c], vs[b]); }
    }
  }
  return n - 1;
}
