// hallmake.js — 把三位工匠做的零件照「摆放表」拼成整间大殿（在另外一条线算，不会卡住画面）
//   每位工匠一支模组：build(M, lo)＝用石匠工具砌零件（一种只砌一次）；jobs(lo)＝摆在哪：
//     { p: 零件名, at: seat(…)，k: 放大几倍或 [x, y, z], beat: 第几拍亮灯, thing: '这一件叫什么'（写了就能被打碎）, n: 碎成几块, hp: 挨几下才碎, mat: 'stone'|'metal'|'glass'|'cloth'|'wax', stub: 碎了以后留在原地的零件名, mir: 倒影用的零件名（没写＝倒影里不画；true＝用同一件）, only: 'pc'（手机不摆） }
//   回来的东西：main＝画面用的一整块、mir＝倒影用的一整块、stub＝碎了才出现的；每一个摆放是一格（看不到的格子不画、碎了的格子拿掉）
import { mason, pack, dice } from './hallkit.js';

const { min, max, hypot, round } = Math;
export const LM = 2048;   // 凹处明暗的大图（零件共用）几点见方

export function hallKit(mods, lo = false) {
  const M = mason(); for (const m of mods) m.build(M, lo); const at = pack(M.C, LM, LM), n = M.P.length / 3, L = new Float32Array(n * 2); if (!at) throw new Error('明暗大图塞不下'); for (let i = 0; i < n; i++) { const [x, y, d] = at[M.L[i * 3]]; L[i * 2] = (x + M.L[i * 3 + 1] * d) / LM; L[i * 2 + 1] = (y + M.L[i * 3 + 2] * d) / LM; }
  return { P: Float32Array.from(M.P), N: Float32Array.from(M.N), U: Float32Array.from(M.U), K: Uint8Array.from(M.K.map((q) => round(q))), I: Uint32Array.from(M.I), L, parts: M.parts, lamps: M.lamps, dens: at.length ? at[0][2] / (M.C[0][2] || 1) : 1 };
}

// 会转的（job.turn）排到最后面，同一种转法的放在一起：显卡只要知道「第几个点以后是哪一组」（clockwork.js）
const tkey = (t) => JSON.stringify([t.c, t.ax || [0, 0, 1], t.w || 0, t.tick || 0, t.swing || 0, t.ph || 0]);
export function order(jobs) { const M = new Map(), S = []; for (const j of jobs) { if (!j.turn) { S.push(j); continue; } const k = tkey(j.turn); if (!M.has(k)) M.set(k, []); M.get(k).push(j); } const T = [...M.values()]; T.forEach((a, g) => { for (const j of a) j.g = g; }); return { jobs: [...S, ...T.flat()], turns: T.map((a) => ({ ax: [0, 0, 1], ...a[0].turn })) }; }
// 每一组在画面、倒影那一块里从第几个点开始（没有的写很大的数）
export function starts(turns, main, mir) { return turns.map((t, g) => { const f = (q) => q.list.reduce((a, c) => (c.g === g ? min(a, c.v0) : a), 1e9); return { ...t, v: f(main), m: f(mir) }; }); }

// 照摆放表复制；name(j)＝这一次要拿哪一件零件（画面／倒影／碎了以后剩的）
export function lay(kit, jobs, name) {
  const R = dice(20261227), L = []; let nv = 0, ni = 0;
  jobs.forEach((j, id) => { const rnd = R(), p = name(j); if (!p) return; const q = kit.parts[p]; if (!q) throw new Error('没有这件零件：' + p); if (q[1] <= q[0]) return; L.push({ j, id, p, q, rnd, i0: ni, v0: nv }); nv += q[3] - q[2]; ni += q[1] - q[0]; });
  const P = new Float32Array(nv * 3), N = new Int8Array(nv * 4), U = new Float32Array(nv * 2), T = new Uint16Array(nv * 2), A = new Uint8Array(nv * 4), I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni), st = new Int32Array(L.length * 3), bx = new Float32Array(L.length * 6);
  L.forEach((o, c) => {
    const { j, q, rnd } = o, [X, Y, Z, O] = j.at, k = Array.isArray(j.k) ? j.k : [j.k || 1, j.k || 1, j.k || 1], b = o.v0, flip = k[0] * k[1] * k[2] < 0, B = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
    for (let v = q[2], w = b; v < q[3]; v++, w++) {
      const x = kit.P[v * 3] * k[0], y = kit.P[v * 3 + 1] * k[1], z = kit.P[v * 3 + 2] * k[2]; let a = kit.N[v * 3] / k[0], e = kit.N[v * 3 + 1] / k[1], f = kit.N[v * 3 + 2] / k[2]; const l = hypot(a, e, f) || 1; a /= l; e /= l; f /= l;
      for (let i = 0; i < 3; i++) { const s = O[i] + X[i] * x + Y[i] * y + Z[i] * z; P[w * 3 + i] = s; B[i] = min(B[i], s); B[i + 3] = max(B[i + 3], s); N[w * 4 + i] = max(-127, min(127, round((X[i] * a + Y[i] * e + Z[i] * f) * 127))); }
      U[w * 2] = kit.U[v * 2]; U[w * 2 + 1] = kit.U[v * 2 + 1]; T[w * 2] = round(min(1, max(0, kit.L[v * 2])) * 65535); T[w * 2 + 1] = round(min(1, max(0, kit.L[v * 2 + 1])) * 65535); A[w * 4] = kit.K[v * 2]; A[w * 4 + 1] = kit.K[v * 2 + 1]; A[w * 4 + 2] = rnd * 255; A[w * 4 + 3] = max(0, min(255, round(((j.beat === undefined ? -2 : j.beat) + 2) * 16)));   // 第几拍亮：(拍＋2)×16；没写＝一直亮
    }
    const d = b - q[2]; for (let i = q[0], w = o.i0; i < q[1]; i += 3, w += 3) { I[w] = kit.I[i] + d; I[w + 1] = kit.I[i + (flip ? 2 : 1)] + d; I[w + 2] = kit.I[i + (flip ? 1 : 2)] + d; }
    st[c * 3] = o.i0; st[c * 3 + 1] = st[c * 3 + 2] = q[1] - q[0]; bx.set(B, c * 6);
  });
  return { P, N, U, T, A, I, cell: { st, bx }, list: L.map((o) => ({ id: o.id, p: o.p, thing: o.j.thing || null, g: o.j.g === undefined ? -1 : o.j.g, i0: o.i0, n: o.q[1] - o.q[0], v0: o.v0, nv: o.q[3] - o.q[2] })) };
}

// 每一盏灯在世界的哪里：[x, y, z, 多大, 哪一种, 第几拍亮, 属于哪一件]
export function hallLamps(kit, jobs) { const o = []; for (const j of jobs) for (const [x, y, z, s, kind] of kit.lamps[j.p] || []) { const [X, Y, Z, O] = j.at, k = Array.isArray(j.k) ? j.k : [j.k || 1, j.k || 1, j.k || 1]; o.push([0, 1, 2].map((i) => O[i] + X[i] * x * k[0] + Y[i] * y * k[1] + Z[i] * z * k[2]).concat([s * k[1], kind, j.beat === undefined ? 0 : j.beat, j.thing || null])); } return o; }

export function hallData(mods, lo = false) {
  const kit = hallKit(mods, lo), { jobs, turns } = order(mods.flatMap((m) => m.jobs(lo)).filter((j) => !(lo && j.only === 'pc'))), things = {}; jobs.forEach((j) => { if (j.thing) (things[j.thing] ||= { n: j.n || 24, hp: j.hp || 1, mat: j.mat || 'stone' }); });
  return { kit, jobs, turns, things, main: lay(kit, jobs, (j) => j.p), mir: lay(kit, jobs, (j) => (j.mir === true ? j.p : j.mir)), stub: lay(kit, jobs, (j) => j.stub), lamps: hallLamps(kit, jobs) };
}
