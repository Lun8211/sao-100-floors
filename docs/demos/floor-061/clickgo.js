// clickgo.js — 左键点地面，自己走过去（2026-12-25）
//   · 点到哪里：从镜头往那一点打一条线，一小步一小步看——先碰到房子、墙＝走到那面墙前面；先碰到地面＝就是那里；湖面＝走到最近的岸边；天空＝不理
//   · 怎么走：在人和目标中间铺一张看不见的方格（近的半米一格、远的一米一格），找一条不撞墙、不下水、不爬陡坡的路（A*），再把路拉直、只留转弯的点
//     一次最多算 7 毫秒，算不完下一帧接着算（画面不会顿）；走不到就走到最近的地方
//   · 每一步照旧交给 map.js 的步行（碰撞、上坡、脚步声都一样）；一阵子没前进就从现在的地方重找一次，还不行就停
//   · 地上的标记＝要去的地方（mark.js：一枚镶在地上的罗盘徽章）；走到了化成光点收掉。按 W A S D、推摇杆马上换回自己走
import * as THREE from 'three';
import { buildMark } from './mark.js';   // 地上的标记

const N = 384, NN = N * N, CAP = 32000;   // 方格边长（格）、一次最多看几格
const FAR = 420, BODY = 0.4, ROOMY = 0.8;   // 最远点到几米；身体多宽（半径）；离墙多远算宽敞（尽量走宽敞的地方）
const RISE = 0.6, DROP = 1.2, DROP_MAX = 9;   // 一格能爬多高、往下多少以内算好走、最多敢往下跳几米

export function buildClickGo({ scene, camera, canvas, w }) {
  // ───────── 方格找路 ─────────
  let H = null, C, P, F, DONE, RD, QX, QZ;   // QX、QZ＝在岛上真的会站到的那一点；每格：地面高、走到这里花多少、从哪一格来、0 没看过 / 1 不能站 / 2 窄 / 3 宽敞、算完了没有、是不是路
  let cliff = false;   // 在针叶岛、无名小岛上：地太碎，方格猜不准，改成真的试走一小段（map.js 的 trial，跟走路同一段程式），走得到才算
  let c = 0.5, x0 = 0, z0 = 0, room = null, gx = 0, gz = 0, goal = 0, hv = [], hk = [], best = 0, bestD = 0, seen = 0, busy = false, ms = 0;
  const alloc = () => { H = new Float32Array(NN); C = new Float32Array(NN); P = new Int32Array(NN); F = new Uint8Array(NN); DONE = new Uint8Array(NN); RD = new Uint8Array(NN); QX = new Float32Array(NN); QZ = new Float32Array(NN); };
  const px = (k) => x0 + (k % N) * c, pz = (k) => z0 + ((k / N) | 0) * c, cell = (x, z) => Math.round((z - z0) / c) * N + Math.round((x - x0) / c);
  function look(k) {
    if (F[k]) return F[k]; const x = px(k), z = pz(k);
    if (room) { H[k] = room.y; return (F[k] = room.free(x, z) ? 3 : 1); }
    if (!w.dry(x, z) || !w.free(x, z, BODY)) return (F[k] = 1); H[k] = w.ground(x, z); RD[k] = w.road(x, z) ? 1 : 0; return (F[k] = w.free(x, z, ROOMY) ? 3 : 2);
  }
  // 两格一高一低、或一格是路一格不是：中间可能有路边的坎、十几厘米宽的小土墙（方格太疏看不到），每 12 厘米量一次。跟 map.js 的「太陡」同一条规矩，留一点余地
  const odd = (a, b) => Math.abs(H[a] - H[b]) > 0.15 || RD[a] !== RD[b];
  function climb(ax, az, bx, bz) {
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.12)), h = []; for (let i = 0; i <= n; i++) { h.push(w.ground(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n)); if (i && h[i] - h[i - 1] > 0.62) return false; if (i > 3 && h[i] - h[i - 4] > 1) return false; } return true;
  }
  // 从 a 格走到 b 格要花多少（米）；走不过去回 -1
  function edge(a, b, len) {
    const f = look(b); if (f === 1) return -1; if (room) return len; let dh = H[b] - H[a], up = dh;
    if (c > 0.7) {   // 一米一格：中间那一点也要看
      const mx = (px(a) + px(b)) / 2, mz = (pz(a) + pz(b)) / 2; if (!w.dry(mx, mz) || !w.free(mx, mz, BODY)) return -1; const h = w.ground(mx, mz); up = Math.max(h - H[a], H[b] - h);
    }
    if (up > RISE || dh < -DROP_MAX) return -1; return len * (f === 2 ? 1.6 : 1) + Math.max(0, dh) * 0.6 + (dh < -DROP * (c > 0.7 ? 1.7 : 1) ? 14 - 2 * dh : 0);   // 从矮墙、坡上跳下去可以，但是宁可绕远一点走楼梯
  }
  // 岛上：从 a 格真的会站到的那一点往 b 格走，走得到（差不到半格）才算。两格都宽敞又一样平的不用试
  function hike(a, b, len) {
    const f = look(b); if (C[a] + len * (f === 3 ? 1 : 1.5) >= C[b] - 1e-4) return;
    if (f === 3 && F[a] === 3 && Math.abs(w.ground(QX[a], QZ[a]) - H[b]) <= 0.12) set(a, b, px(b), pz(b)); else land(a, px(b), pz(b));
  }
  const set = (a, b, x, z) => { const g = C[a] + Math.hypot(x - QX[a], z - QZ[a]) * (look(b) === 3 ? 1 : 1.5); if (DONE[b] || g >= C[b] - 1e-4 || ban.some((v) => Math.hypot(x - v[0], z - v[1]) < 0.35 && Math.hypot(QX[a] - v[2], QZ[a] - v[3]) < 0.8)) return; C[b] = g; P[b] = a; QX[b] = x; QZ[b] = z; push(g + guess(b), b); };
  const land = (a, x, z) => { const r = w.trial(QX[a], QZ[a], x, z), b = cell(r[0], r[1]), i = b % N, j = (b / N) | 0; if (b !== a && i > 0 && j > 0 && i < N - 1 && j < N - 1) set(a, b, r[0], r[1]); };   // 沿着墙脚滑到别格也算：滑到哪一格就记哪一格
  const push = (v, k) => { let i = hv.length; hv.push(v); hk.push(k); while (i) { const p = (i - 1) >> 1; if (hv[p] <= v) break; hv[i] = hv[p]; hk[i] = hk[p]; i = p; } hv[i] = v; hk[i] = k; };
  const pop = () => { const r = hk[0], v = hv.pop(), k = hk.pop(), n = hv.length; if (n) { let i = 0; for (;;) { let j = 2 * i + 1; if (j >= n) break; if (j + 1 < n && hv[j + 1] < hv[j]) j++; if (hv[j] >= v) break; hv[i] = hv[j]; hk[i] = hk[j]; i = j; } hv[i] = v; hk[i] = k; } return r; };
  const guess = (k) => { const a = Math.abs(px(k) - gx), b = Math.abs(pz(k) - gz); return (Math.max(a, b) + 0.414 * Math.min(a, b)) * 1.12; };
  function begin(sx, sz, tx, tz) {
    if (!H) alloc(); F.fill(0); DONE.fill(0); C.fill(1e9); room = w.room(); cliff = !room && !!w.cliff && (w.cliff(sx, sz) || w.cliff(tx, tz)); hv.length = hk.length = 0; seen = 0; ms = 0; busy = true;
    const span = Math.max(Math.abs(tx - sx), Math.abs(tz - sz)); c = room || (cliff && fine && span <= N * 0.25 - 24) ? 0.25 : span + (cliff ? 40 : 76) <= N * 0.5 ? 0.5 : 1; const lim = N * c - 24; let ex = tx, ez = tz; if (span > lim) { ex = sx + ((tx - sx) * lim) / span; ez = sz + ((tz - sz) * lim) / span; }   // 太远：先走一段，到了再接着找
    x0 = (sx + ex) / 2 - (N / 2) * c; z0 = (sz + ez) / 2 - (N / 2) * c; const s = cell(sx, sz); x0 += sx - px(s); z0 += sz - pz(s);   // 让人站的地方刚好是一格的中心
    gx = ex; gz = ez; goal = cell(ex, ez); F[s] = 3; H[s] = room ? room.y : w.ground(sx, sz); C[s] = 0; P[s] = -1; QX[s] = sx; QZ[s] = sz; best = s; bestD = Math.hypot(sx - gx, sz - gz); push(guess(s), s);
  }
  const DX = [1, -1, 0, 0, 1, 1, -1, -1], DZ = [0, 0, 1, -1, 1, -1, 1, -1];
  function run(limit) {   // 回 true＝找完了
    const t0 = performance.now(); let n = 0;
    while (hv.length) {
      if ((++n & 15) === 0 && performance.now() - t0 > limit) { ms += performance.now() - t0; return false; }
      const k = pop(); if (DONE[k]) continue; DONE[k] = 1; const d = Math.hypot(px(k) - gx, pz(k) - gz); if (d < bestD - 1e-3) { bestD = d; best = k; } if (k === goal || d < c * 0.5) { best = k; break; } if (++seen > CAP) break;
      const i = k % N, j = (k / N) | 0; if (i < 1 || j < 1 || i > N - 2 || j > N - 2) continue;
      if (cliff && P[k] < 0) for (let q = 0; q < 16; q++) for (const d of [0.7, 1.5]) land(k, QX[k] + Math.cos(q * Math.PI / 8) * d, QZ[k] + Math.sin(q * Math.PI / 8) * d);   // 起点可能在石缝里：往四周多试远一点
      for (let q = 0; q < 8; q++) {
        const b = k + DX[q] + DZ[q] * N; if (DONE[b]) continue; if (cliff) { hike(k, b, q > 3 ? c * 1.414 : c); continue; } if (q > 3 && (look(k + DX[q]) === 1 || look(k + DZ[q] * N) === 1)) continue;   // 斜着走不能擦过墙角
        const e = edge(k, b, q > 3 ? c * 1.414 : c); if (e < 0) continue; const g = C[k] + e; if (g < C[b] - 1e-4 && (room || !odd(k, b) || climb(px(k), pz(k), px(b), pz(b)))) { C[b] = g; P[b] = k; push(g + guess(b), b); }
      }
    }
    ms += performance.now() - t0; busy = false; return true;
  }
  // 两点中间能不能直直走过去（用方格里记好的资料，很快）
  function straight(ax, az, bx, bz) {
    const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / (c * 0.5))); if (cliff) { if (L > 9) return false; const r = w.trial(ax, az, bx, bz); return Math.hypot(r[0] - bx, r[1] - bz) < 0.12; } let h0 = null, k0 = 0, x1 = ax, z1 = az;
    for (let i = 0; i <= n; i++) { const x = ax + ((bx - ax) * i) / n, z = az + ((bz - az) * i) / n, k = cell(x, z), f = look(k); if (f === 1 || (f === 2 && !room && !w.free(x, z, BODY + 0.03))) return false; if (h0 !== null && (H[k] - h0 > RISE || H[k] - h0 < -DROP)) return false; if (h0 !== null && !room && k !== k0 && odd(k0, k) && !climb(x1, z1, x, z)) return false; h0 = H[k]; k0 = k; x1 = x; z1 = z; }
    return true;
  }
  function path(end) {   // 从终点倒着走回来，再把路拉直
    const L = []; for (let k = best; k >= 0; k = P[k]) L.push(cliff ? [QX[k], QZ[k]] : [px(k), pz(k)]); L.reverse(); if (end) L.push(end); if (cliff && tries) return L.slice(1);   /* 走捷径卡住过：照着一格一格走 */ const out = [L[0]]; let i = 0;
    while (i < L.length - 1) { let ok = i + 1, st = 2; while (i + st < L.length && straight(...L[i], ...L[i + st])) { ok = i + st; st *= 2; } let hi = Math.min(L.length - 1, i + st), lo = ok; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (straight(...L[i], ...L[m])) lo = m; else hi = m; } if (hi > lo && hi === L.length - 1 && straight(...L[i], ...L[hi])) lo = hi; out.push(L[lo]); i = lo; }
    return out.slice(1);
  }

  // ───────── 点到哪里 ─────────
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function pick(cx, cy) {
    const r = canvas.getBoundingClientRect(); ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1); camera.updateMatrixWorld(); ray.setFromCamera(ndc, camera);
    const o = ray.ray.origin, d = ray.ray.direction, rm = w.room(), fl = Math.hypot(d.x, d.z) || 1e-6;
    if (rm) { if (d.y > -0.02) return null; let t = ((rm.top ? 0.42 : rm.y) - o.y) / d.y; if (rm.top) t = (rm.top(o.x + d.x * t, o.z + d.z * t) - o.y) / d.y; /* 王的房间里地有高低：先猜在石头上，再照那一点的高低算一次 */ return t < 0 ? null : { x: o.x + d.x * t, z: o.z + d.z * t, kind: 'floor', ux: d.x / fl, uz: d.z / fl }; }
    let t0 = 0.1, x = o.x, y = o.y, z = o.z;
    for (let t = 0.3; t < FAR; t += t < 60 ? 0.4 : 0.4 + (t - 60) * 0.008) {
      x = o.x + d.x * t; y = o.y + d.y * t; z = o.z + d.z * t; if (y > 430 && d.y > 0) return null; const g = w.ground(x, z);
      if (y <= g) { let a = t0, b = t; for (let k = 0; k < 14; k++) { const m = (a + b) / 2; if (o.y + d.y * m <= w.ground(o.x + d.x * m, o.z + d.z * m)) b = m; else a = m; } x = o.x + d.x * b; z = o.z + d.z * b; return { x, z, kind: w.dry(x, z) ? 'ground' : 'water', ux: d.x / fl, uz: d.z / fl }; }
      if (w.solid(x, z, y)) return { x, z, kind: 'wall', ux: d.x / fl, uz: d.z / fl }; t0 = t;
    }
    return d.y < -0.004 ? { x, z, kind: 'far', ux: d.x / fl, uz: d.z / fl } : null;
  }
  const okAt = (x, z) => { const rm = w.room(); return rm ? rm.free(x, z) : w.dry(x, z) && w.free(x, z, BODY + 0.02); };
  // 点到墙、湖、家具：先沿着看过去的方向往回退（＝墙前面、这一边的岸），退不到再往四周找
  function settle(p, sx, sz) {
    if (okAt(p.x, p.z)) return [p.x, p.z]; const back = p.kind === 'water' || p.kind === 'far' ? FAR : 9, D = Math.hypot(p.x - sx, p.z - sz);
    for (let r = 0.4; r <= Math.min(back, D); r += 0.4) { const x = p.x - p.ux * r, z = p.z - p.uz * r; if (okAt(x, z)) return [x, z]; }
    for (let r = 0.5; r <= 14; r += 0.5) { let b = null, bd = 1e9; for (let k = 0; k < 24; k++) { const a = (k / 24) * Math.PI * 2, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r; if (!okAt(x, z)) continue; const d = Math.hypot(x - sx, z - sz); if (d < bd) { bd = d; b = [x, z]; } } if (b) return b; }
    return null;
  }

  // 地上的标记（要去的地方）在 mark.js
  const MARK = buildMark({ scene, camera, w }), place = MARK.place, paint = MARK.paint;

  // ───────── 走 ─────────
  let on = false, W = [], q = 0, want = null, end = null, last = [0, 0], t = 0, mark0 = null, tries = 0, legs = 0, freed = false, fine = false, ban = [], why = '';   // ban＝刚刚卡住过的那几步 [往哪, 从哪]
  const stop = (y = '') => { if (!on) return; on = busy = false; W = []; why = y; MARK.done(); };
  function plan(x, z) { begin(x, z, end[0], end[1]); W = []; q = 0; if (run(12)) ready(x, z); }
  function ready(x, z) {
    const near = Math.hypot(px(best) - end[0], pz(best) - end[1]) < c * 0.8 && okAt(...end); if (cliff && !near && !fine && seen < 1500) { fine = true; plan(x, z); return; }   /* 半米一格绕不进窄缝：换 25 公分一格再找 */ if (cliff && !near && seen * c * c < 64 && !freed) { freed = true; last = w.loosen(); plan(...last); return; }   /* 走得到的地方很小＝困住了 */ W = path(near ? end.slice() : null); q = 0; t = 0; mark0 = null; const e = W[W.length - 1] || [x, z];
    if (!W.length || (Math.hypot(e[0] - x, e[1] - z) < 0.45 && Math.hypot(end[0] - x, end[1] - z) > 1.2)) { place(e[0], e[1], true); MARK.done(); stop('走不过去'); return; }
    if (!near && legs === 0) place(e[0], e[1]);   // 走不到那么远、那么里面：标记改画在真的会走到的地方
  }
  // 点一下：回传有没有要走
  function click(cx, cy) { const p = pick(cx, cy); if (!p) return false; const [x, z] = w.pos(), s = settle(p, x, z); if (!s) return false; return to(s[0], s[1], p.kind); }
  function to(x, z, kind = 'ground') { const [sx, sz] = w.pos(); if (Math.hypot(x - sx, z - sz) < 0.3) { stop('就在这里'); return false; } on = true; want = kind; end = [x, z]; last = [sx, sz]; tries = legs = 0; freed = fine = false; ban = []; why = ''; place(x, z); plan(sx, sz); return on; }
  // 步行每走一步问一次：往哪走（x, z 单位向量）、离下一个转弯多远（left）、还剩多远（rest）、前面大概朝哪（ax, az，镜头慢慢转过去用）
  function steer(x, z, dt) {
    if (!on) return null; if (Math.hypot(x - last[0], z - last[1]) > 3) { stop('被传送走了'); return null; } last = [x, z];
    if (busy) { if (!run(7)) return null; ready(x, z); if (!on || busy) return null; }
    while (q < W.length && Math.hypot(W[q][0] - x, W[q][1] - z) < (q === W.length - 1 || (cliff && tries) ? 0.1 : 0.3)) q++;
    if (q >= W.length) { if (Math.hypot(end[0] - x, end[1] - z) > 2 && legs < 6 && Math.max(Math.abs(end[0] - x), Math.abs(end[1] - z)) > N * c * 0.1 && c > 0.7) { legs++; plan(x, z); return null; } stop('到了'); return null; }
    let rest = Math.hypot(W[q][0] - x, W[q][1] - z); const left = rest, dx = (W[q][0] - x) / left, dz = (W[q][1] - z) / left; let ax = W[q][0], az = W[q][1]; for (let i = q; i + 1 < W.length; i++) { const L = Math.hypot(W[i + 1][0] - W[i][0], W[i + 1][1] - W[i][1]); if (rest < 7) { const k = Math.min(1, (7 - rest) / (L || 1)); ax = W[i][0] + (W[i + 1][0] - W[i][0]) * k; az = W[i][1] + (W[i + 1][1] - W[i][1]) * k; } rest += L; }
    t += dt; if (t > 0.6) { if (mark0 !== null && mark0 - rest < 0.5) { if (cliff && tries) ban.push([W[q][0], W[q][1], x, z]); if (++tries > (cliff ? 8 : 3)) { stop('卡住了'); return null; } plan(x, z); return null; } t = 0; mark0 = rest; }   // 0.6 秒前进不到半米：从这里重找
    const l = Math.hypot(ax - x, az - z) || 1; return { x: dx, z: dz, left, rest, ax: (ax - x) / l, az: (az - z) / l };
  }
  return { click, to, pick, settle, steer, stop, paint, get on() { return on; }, probe: () => ({ on, busy, why, kind: want, end, left: W.slice(q), n: W.length, seen, ms: +ms.toFixed(1), cell: c, tries, legs, mark: MARK.at }), MARK };
}
