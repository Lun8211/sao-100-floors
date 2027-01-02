// 迷宮核心：用「房間＋彎曲的通道」描述一座迷宮，一次算出可走範圍、牆的輪廓、碰撞、視線、最短路與探索過的地圖。
// 這裡沒有畫面也沒有樓層內容：牆長什麼樣子由各層自己蓋。第 16、33 層共用同一份。
// ai_assisted: true，human_reviewed: false。
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), CELL = .5, STEP = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

/**
 * @param {object} o
 * @param {number} o.x 迷宮中心的世界座標
 * @param {number} o.z
 * @param {number} o.half 半邊長（公尺）
 * @param {Record<string,[number,number,number]>} o.rooms id → [x, z, 半徑]，相對於迷宮中心
 * @param {Array<[string,string,number?,number?]>} o.paths [房間, 房間, 彎曲（公尺，可負）, 半寬]
 * @param {number} [o.width] 通道半寬
 * @param {number} [o.rough] 牆面起伏（公尺）
 */
export function createMaze({ x: OX, z: OZ, half, rooms, paths, width = 3.1, rough = .5 }) {
  const N = Math.round(half * 2 / CELL) + 1, D = new Float32Array(N * N).fill(14), lines = [];
  const wob = (x, z) => (Math.sin(x * .61 + Math.sin(z * .37) * 1.6) + Math.sin(z * .73 + Math.sin(x * .29) * 1.9)) * .5 * rough;
  const paint = (x0, x1, z0, z1, f) => { const m = 13; for (let j = Math.max(0, Math.floor((z0 - m + half) / CELL)); j <= Math.min(N - 1, Math.ceil((z1 + m + half) / CELL)); j++) for (let i = Math.max(0, Math.floor((x0 - m + half) / CELL)); i <= Math.min(N - 1, Math.ceil((x1 + m + half) / CELL)); i++) { const d = f(i * CELL - half, j * CELL - half), k = j * N + i; if (d < D[k]) D[k] = d; } };
  for (const [x, z, r] of Object.values(rooms)) paint(x - r, x + r, z - r, z + r, (a, b) => Math.hypot(a - x, b - z) - r);
  for (const [a, b, bend = 0, w = width] of paths) {
    const [ax, az] = rooms[a], [bx, bz] = rooms[b], l = Math.hypot(bx - ax, bz - az), mx = (ax + bx) / 2 - (bz - az) / l * bend * 2, mz = (az + bz) / 2 + (bx - ax) / l * bend * 2, n = Math.max(4, Math.round(l / 4)), pts = [];
    for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t; pts.push([u * u * ax + 2 * u * t * mx + t * t * bx, u * u * az + 2 * u * t * mz + t * t * bz]); }
    lines.push({ a, b, pts, w });
    for (let i = 0; i < n; i++) { const [x0, z0] = pts[i], [x1, z1] = pts[i + 1], dx = x1 - x0, dz = z1 - z0, L = dx * dx + dz * dz; paint(Math.min(x0, x1) - w, Math.max(x0, x1) + w, Math.min(z0, z1) - w, Math.max(z0, z1) + w, (x, z) => { const t = clamp(((x - x0) * dx + (z - z0) * dz) / L, 0, 1); return Math.hypot(x - x0 - dx * t, z - z0 - dz * t) - w; }); }
  }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i; if (D[k] < 9) D[k] += wob(i * CELL, j * CELL); }
  /** 到牆的距離（區域座標）：負的在路上，正的在牆裡 */
  const at = (x, z) => { const u = clamp((x + half) / CELL, 0, N - 1.001), v = clamp((z + half) / CELL, 0, N - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * N + i; return (D[k] * (1 - a) + D[k + 1] * a) * (1 - b) + (D[k + N] * (1 - a) + D[k + N + 1] * a) * b; };
  const blocks = []; // 路上的障礙，世界座標：圓的 { x, z, r }，或橫在通道上的一片 { x, z, yaw, w, t }（藤幕、門）；off 為真就不擋
  /** 點 (x, z) 往外留 m 公尺時，是不是碰到這個障礙；碰到就回傳推開的位移 */
  const touch = (b, x, z, m) => {
    if (b.off) return null; const dx = x - b.x, dz = z - b.z; if (b.yaw === undefined) { const l = Math.hypot(dx, dz), k = b.r + m - l; return k > 0 ? [dx / (l || 1) * k, dz / (l || 1) * k] : null; }
    const s = Math.sin(b.yaw), c = Math.cos(b.yaw), u = dx * s + dz * c, v = dx * c - dz * s, k = (b.t ?? .45) + m - Math.abs(u); return k > 0 && Math.abs(v) < (b.w ?? 4) ? [s * k * Math.sign(u || 1), c * k * Math.sign(u || 1)] : null;
  };
  let dirty = null; const mark = (i0, j0, i1, j1) => { dirty = dirty ? [Math.min(dirty[0], i0), Math.min(dirty[1], j0), Math.max(dirty[2], i1), Math.max(dirty[3], j1)] : [i0, j0, i1, j1]; }; // 地圖上還沒重畫的那一塊
  const api = {
    x: OX, z: OZ, half, rooms, lines, blocks, at,
    /** 世界座標版 */
    dist: (x, z) => at(x - OX, z - OZ), has: (x, z) => Math.abs(x - OX) < half + 30 && Math.abs(z - OZ) < half + 30, room(id) { const [x, z, r] = rooms[id]; return { x: x + OX, z: z + OZ, r }; },
    /** 人或怪物碰到牆就推回路上 */
    push(p, r) {
      let hit = false; for (let n = 0; n < 4; n++) { const x = p.x - OX, z = p.z - OZ, d = at(x, z) + r; if (d <= 0) break; const e = .45, gx = at(x + e, z) - at(x - e, z), gz = at(x, z + e) - at(x, z - e), l = Math.hypot(gx, gz); if (l < 1e-4) break; const k = Math.min(d, 1.2); p.x -= gx / l * k; p.z -= gz / l * k; hit = true; }
      for (const b of blocks) { const q = touch(b, p.x, p.z, r); if (q) { p.x += q[0]; p.z += q[1]; hit = true; } } return hit;
    },
    /** 兩點之間有沒有牆擋住 */
    clear(ax, az, bx, bz) { const l = Math.hypot(bx - ax, bz - az), n = Math.ceil(l / .8); for (let i = 1; i < n; i++) { const t = i / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t; if (at(x - OX, z - OZ) > .1) return false; for (const b of blocks) if ((b.yaw !== undefined || b.r > 1.2) && touch(b, x, z, .1)) return false; } return true; },
    /** 牆的輪廓：一圈圈的點，間距約 step；每點帶朝牆裡的方向 [x, z, nx, nz]（世界座標） */
    contour(level = 0, step = 1.5) {
      const seg = new Map(), key = (x, z) => Math.round(x * 1000) + ',' + Math.round(z * 1000), put = (a, b) => { const k = key(...a); if (!seg.has(k)) seg.set(k, []); seg.get(k).push([a, b]); };
      for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) {
        const k = j * N + i, a = D[k] - level, b = D[k + 1] - level, c = D[k + N + 1] - level, d = D[k + N] - level, code = (a > 0 ? 1 : 0) | (b > 0 ? 2 : 0) | (c > 0 ? 4 : 0) | (d > 0 ? 8 : 0); if (!code || code === 15) continue;
        const x = i * CELL - half, z = j * CELL - half, T = [x + CELL * a / (a - b), z], R = [x + CELL, z + CELL * b / (b - c)], B = [x + CELL * d / (d - c), z + CELL], L = [x, z + CELL * a / (a - d)];
        for (const [p, q] of ({ 1: [[L, T]], 2: [[T, R]], 3: [[L, R]], 4: [[R, B]], 5: [[L, T], [R, B]], 6: [[T, B]], 7: [[L, B]], 8: [[B, L]], 9: [[B, T]], 10: [[T, R], [B, L]], 11: [[B, R]], 12: [[R, L]], 13: [[R, T]], 14: [[T, L]] })[code]) put(p, q);
      }
      const loops = []; while (seg.size) { const [k0, l0] = seg.entries().next().value, s = l0.pop(); if (!l0.length) seg.delete(k0); const loop = [s[0], s[1]]; for (let n = 0; n < 40000; n++) { const k = key(...loop[loop.length - 1]), l = seg.get(k); if (!l) break; const e = l.pop(); if (!l.length) seg.delete(k); loop.push(e[1]); } if (loop.length > 12) loops.push(loop); }
      return loops.map(loop => { let len = 0; const acc = [0]; for (let i = 1; i < loop.length; i++) acc.push(len += Math.hypot(loop[i][0] - loop[i - 1][0], loop[i][1] - loop[i - 1][1])); const n = Math.max(3, Math.round(len / step)), out = []; let i = 1; for (let k = 0; k < n; k++) { const s = k / n * len; while (i < acc.length - 1 && acc[i] < s) i++; const t = (s - acc[i - 1]) / (acc[i] - acc[i - 1] || 1), x = loop[i - 1][0] + (loop[i][0] - loop[i - 1][0]) * t, z = loop[i - 1][1] + (loop[i][1] - loop[i - 1][1]) * t, e = 1, gx = at(x + e, z) - at(x - e, z), gz = at(x, z + e) - at(x, z - e), l = Math.hypot(gx, gz) || 1; out.push([x + OX, z + OZ, gx / l, gz / l]); } return out; });
    },
    /** 以 (bx, bz) 為終點鋪好流場，回傳「從某點走過去」的函式；路障有變動就要重鋪 */
    flow(bx, bz) {
      const S = 2, M = Math.floor((N - 1) / S) + 1, id = (x, z) => clamp(Math.round((z - OZ + half) / (CELL * S)), 0, M - 1) * M + clamp(Math.round((x - OX + half) / (CELL * S)), 0, M - 1), pt = k => [(k % M) * S * CELL - half + OX, Math.floor(k / M) * S * CELL - half + OZ];
      const free = new Uint8Array(M * M); for (let k = 0; k < M * M; k++) { const i = k % M, j = (k - i) / M; free[k] = D[j * S * N + i * S] > -.6 ? 0 : 1; }
      for (const b of blocks) { if (b.off) continue; const R = b.yaw === undefined ? b.r + 1 : (b.w || 4) + 1, [c, d] = [id(b.x - R, b.z - R), id(b.x + R, b.z + R)]; for (let j = Math.floor(c / M); j <= Math.floor(d / M); j++) for (let i = c % M; i <= d % M; i++) { const k = j * M + i, [x, z] = pt(k); if (free[k] && touch(b, x, z, .4)) free[k] = 0; } }
      const near = k => { if (free[k]) return k; for (let r = 1; r < 9; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const q = k + j * M + i; if (q >= 0 && q < M * M && free[q]) return q; } return -1; }, g = near(id(bx, bz)); if (g < 0) return () => null;
      const from = new Int32Array(M * M).fill(-1), q = new Int32Array(M * M); let n = 1; q[0] = g; from[g] = g; for (let h = 0; h < n; h++) { const k = q[h], i = k % M, j = (k - i) / M; for (const [u, v] of STEP) { const a = i + u, b = j + v, t = b * M + a; if (a < 0 || b < 0 || a >= M || b >= M || from[t] >= 0 || !free[t] || (u && v && (!free[j * M + a] || !free[b * M + i]))) continue; from[t] = k; q[n++] = t; } }
      return (ax, az) => { let k = near(id(ax, az)); if (k < 0 || from[k] < 0) return null; const out = []; for (; ; k = from[k]) { out.push(pt(k)); if (k === g) return out; } };
    },
    /** 最短路：回傳世界座標的一串點；走不到就回傳 null */
    route: (ax, az, bx, bz) => api.flow(bx, bz)(ax, az),
    // ── 走過的地方：4 公尺一格 ──
    seen: new Uint8Array(Math.ceil(half * 2 / 4) ** 2), W: Math.ceil(half * 2 / 4),
    reveal(x, z, r = 13) { const W = api.W, u = (x - OX + half) / 4, v = (z - OZ + half) / 4, k = r / 4; let n = 0; for (let j = Math.max(0, Math.floor(v - k)); j <= Math.min(W - 1, Math.ceil(v + k)); j++) for (let i = Math.max(0, Math.floor(u - k)); i <= Math.min(W - 1, Math.ceil(u + k)); i++) if (Math.hypot(i + .5 - u, j + .5 - v) < k && !api.seen[j * W + i]) { api.seen[j * W + i] = 1; n++; } if (n) mark(Math.floor(u - k), Math.floor(v - k), Math.ceil(u + k), Math.ceil(v + k)); return n; },
    known(x, z) { const W = api.W, i = Math.floor((x - OX + half) / 4), j = Math.floor((z - OZ + half) / 4); return i >= 0 && j >= 0 && i < W && j < W && !!api.seen[j * W + i]; },
    dump() { let s = ''; for (let i = 0; i < api.seen.length; i += 4) s += (api.seen[i] | api.seen[i + 1] << 1 | api.seen[i + 2] << 2 | api.seen[i + 3] << 3).toString(16); return s; },
    load(s = '') { api.seen.fill(0); for (let i = 0; i < s.length; i++) { const v = parseInt(s[i], 16) || 0; for (let k = 0; k < 4; k++) if (i * 4 + k < api.seen.length) api.seen[i * 4 + k] = v >> k & 1; } mark(0, 0, api.W, api.W); },
    /** 地圖底圖：路是亮的、牆是暗的，沒走過的地方留白。每公尺 k 像素；draw() 只重畫剛走過的那一塊 */
    chart(k = 3, { path = [176, 168, 128], wet = null, wall = [58, 66, 42], edge = [228, 214, 164] } = {}) {
      const S = Math.round(half * 2 * k), cv = document.createElement('canvas'), g = cv.getContext('2d'); cv.width = cv.height = S; const im = g.createImageData(S, S), top = new Uint8Array(S * S);
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const X = x / k - half, Z = y / k - half, d = at(X, Z), i = y * S + x, c = Math.abs(d) < .55 ? edge : d < 0 ? (wet?.(X + OX, Z + OZ) || path) : wall; im.data[i * 4] = c[0]; im.data[i * 4 + 1] = c[1]; im.data[i * 4 + 2] = c[2]; top[i] = d > 5 ? 0 : 255; }
      dirty = [0, 0, api.W, api.W];
      return { canvas: cv, size: S, k, draw() {
        if (!dirty) return cv; const W = api.W, c = 4 * k, [i0, j0, i1, j1] = dirty, x0 = clamp(Math.floor((i0 - 1) * c), 0, S), y0 = clamp(Math.floor((j0 - 1) * c), 0, S), x1 = clamp(Math.ceil((i1 + 2) * c), 0, S), y1 = clamp(Math.ceil((j1 + 2) * c), 0, S), s = (p, q) => (p < 0 || q < 0 || p >= W || q >= W ? 0 : api.seen[q * W + p]); dirty = null; if (x1 <= x0 || y1 <= y0) return cv;
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const u = x / c - .5, v = y / c - .5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, m = (s(i, j) * (1 - a) + s(i + 1, j) * a) * (1 - b) + (s(i, j + 1) * (1 - a) + s(i + 1, j + 1) * a) * b; im.data[(y * S + x) * 4 + 3] = top[y * S + x] * clamp((m - .3) * 2.6, 0, 1); }
        g.putImageData(im, 0, 0, x0, y0, x1 - x0, y1 - y0); return cv; } };
    },
  }; return api;
}
