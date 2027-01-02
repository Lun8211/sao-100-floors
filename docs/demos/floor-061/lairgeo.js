// lairgeo.js — 新大殿「森林大教堂」的形状表（2026-12-27）
//   墙柱窗拱顶、森林、主角几支模组（hallset.js 说现在用哪几支）拼起来，交出 lair.js 要的那一包：画面用的一整块、倒影用的一整块、碎了才出现的、挡人的圆、地面的表、灯在哪、空气里一格一格的光
//   只算数字，不碰显卡（在另外一条线算）；同一份程式在 node 里也能跑（light/ 倒出去烤光）
import * as THREE from 'three';
import { lay, hallKit, hallLamps, order, starts } from './hallmake.js';
import { mods, OBS, beat, LIGHTS, inRoom } from './hallset.js';
import { BOX, SUNS, rUV, unit } from './roomcfg.js'; import { LODCAP } from './lod.js';

const { min, max, floor, hypot, round, exp } = Math, clamp = (x, a = 0, b = 1) => min(b, max(a, x)), ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const geom = (q) => { const g = new THREE.BufferGeometry(), a = (n, d, s, k = false) => g.setAttribute(n, new THREE.BufferAttribute(d, s, k)); a('position', q.P, 3); a('normal', q.N, 4, true); a('uv', q.U, 2); a('aL', q.T, 2, true); a('aK', q.A, 4, true); g.setIndex(new THREE.BufferAttribute(q.I, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4); return g; };

// 几千盏灯并成一百多团（烤光、照亮四周用）：[x, y, z, 多亮, 第几拍]。LPOW＝一盏多亮（大小 1 的时候）
export const LPOW = { candle: 0.15, fire: 4.4, star: 1.1, taper: 0.035, halo: 0 };   // taper＝吊灯上的蜡烛：样子跟 candle 一样，一盏灯几十根，每根照出去的光少一点
export function lampGroups(L, cell = 20) { const M = new Map(); for (const [x, y, z, s, k, b] of L) { const e = LPOW[k] * s * s; if (e <= 0) continue; const key = [floor(x / cell), floor(y / 14), floor(z / cell), round(b * 1.5)].join(); let o = M.get(key); if (!o) M.set(key, o = [0, 0, 0, 0, 0]); o[0] += x * e; o[1] += y * e; o[2] += z * e; o[3] += e; o[4] += b * e; } return [...M.values()].map((o) => [o[0] / o[3], o[1] / o[3], o[2] / o[3], o[3], o[4] / o[3]]); }

// 空气里的光（还没有真的烤光以前先用的）：每一格收到几团灯火、多少天光、窗光弹回来多少。存法跟烤好的一样：开方存，暗的地方也分得细；第四个数＝灯是第几拍亮
//   spots＝窗光落在哪里 [x, y, z, 多大, 多亮]：那里的水和石头会把光弹到四周
const KVX = [2.15, 1.92, 1.95];   // 跟 lair.js 的 EXPO 一样
export function quickAir(lamps, spots, lo = false) {
  const NX = lo ? 36 : 70, NY = lo ? 20 : 36, NZ = lo ? 36 : 70, G = lampGroups(lamps), n = NX * NY * NZ, D = new Float32Array(n * 4), top = [1e-9, 1e-9, 1e-9];
  for (let k = 0, o = 0; k < NZ; k++) for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++, o += 4) {
    const x = ((i + 0.5) / NX - 0.5) * BOX.S + BOX.x, z = ((k + 0.5) / NZ - 0.5) * BOX.S + BOX.z, y = BOX.H * ((j + 0.5) / NY) ** (1 / BOX.P); let e = 0, b = 0, s = 0;
    for (const [a, c, d, w, t] of G) { const q = (a - x) ** 2 + (c + 4 - y) ** 2 + (d - z) ** 2; if (q > 32400) continue; const f = w / (q + 90) * (1 - q / 32400) ** 2; e += f; b += f * t; }
    for (const [a, c, d, r, w] of spots) { const q = (a - x) ** 2 + (c - y) ** 2 + (d - z) ** 2; s += w * r * r / (q + r * r * 1.4 + 120); }
    D[o] = s; D[o + 1] = 0.0190 + 0.0270 * ss(8, 150, y); D[o + 2] = e; D[o + 3] = e > 0 ? b / e : 12; for (let q = 0; q < 3; q++) top[q] = max(top[q], D[o + q]); }
  const vol = new Uint8Array(n * 4), hi = [top[0], top[1], top[2] * 0.6]; for (let o = 0; o < n * 4; o += 4) { for (let q = 0; q < 3; q++) vol[o + q] = round(255 * clamp(D[o + q] / hi[q]) ** (1 / KVX[q])); vol[o + 3] = round(255 * clamp(min(D[o + 3], 8.4) / 11)); }
  return { NX, NY, NZ, vol, kv: hi.map((h, q) => h ** (3 / KVX[q])), quick: true };
}
// 每扇窗的光照到哪：从玻璃中心沿着光走，碰到水面、墙为止 → 那里会把光弹回来 [x, y, z, 多大, 多亮]
const PWR = [1, 0.5, 0.6];
export function spots() { const o = []; for (const w of LIGHTS) { const d = unit(SUNS[w.sun].dir), p = [...w.at]; if (w.kind === 'lant') { if (d[1] > -0.7) continue; } let n = 0; for (let i = 0; i < 3; i++) p[i] += d[i] * 8; while (n++ < 400 && inRoom(...p)) for (let i = 0; i < 3; i++) p[i] += d[i] * 2.5; if (n < 6) continue; const area = w.r ? Math.PI * w.r * w.r : 2 * w.hw * (w.y[1] - w.y[0]) * 0.9, wet = p[1] < 2, r = Math.sqrt(area / Math.PI); for (let i = 0; i < 3; i++) p[i] -= d[i] * 3; o.push([p[0], max(1, p[1]), p[2], r, (wet ? 0.024 : 0.062) * PWR[w.sun]]); } return o; }

export function roomGeo(lo, { floorAt, noiseData }) {
  const kit = hallKit(mods, lo), { jobs, turns } = order(mods.flatMap((m) => m.jobs(lo)).filter((j) => !(lo && j.only === 'pc'))); for (const j of jobs) if (j.beat === undefined) j.beat = beat(j.at[3][0], j.at[3][2]);
  const main = lay(kit, jobs, (j) => j.p), mir = lay(kit, jobs, (j) => (j.mir === true ? j.p : j.mir)), stub = lay(kit, jobs, (j) => j.stub), lamps = hallLamps(kit, jobs), who = OBS.map((o) => o[3] || ''); for (const q of lamps) q[5] = beat(q[0], q[2]);
  let sig = main.P.length * 31 + main.I.length; for (let i = 0; i < main.P.length; i += 97) sig = (sig * 33 + round(main.P[i] * 50)) | 0;   // 指纹：形状改了，存好的光就不能用
  const things = {}; jobs.forEach((j, id) => { if (j.thing) (things[j.thing] ||= { n: j.n || 24, hp: j.hp || 1, mat: j.mat || 'stone', on: j.on || '', how: j.how, jobs: [] }).jobs.push(id); });
  // ───── 地面的表：红＝角落多暗、绿＝看不看得到天、蓝＝积水、透明＝地面多高 ─────
  const MS = lo ? 350 : 1024, MD = new Uint8Array(MS * MS * 4), px = BOX.S / MS; for (let j = 0; j < MS; j++) for (let i = 0; i < MS; i++) { const x = ((i + 0.5) / MS - 0.5) * BOX.S + BOX.x, z = ((j + 0.5) / MS - 0.5) * BOX.S + BOX.z, k = (j * MS + i) * 4; MD[k] = MD[k + 1] = 255; MD[k + 2] = 0; MD[k + 3] = clamp((floorAt(x, z) + 0.5) / 1.2) * 255; }
  for (const [ox, oz, or] of OBS) { const R2 = or + 4, [u, v] = rUV(ox, oz), a = R2 / px, i0 = max(0, floor(u * MS - a)), i1 = min(MS - 1, floor(u * MS + a)), j0 = max(0, floor(v * MS - a)), j1 = min(MS - 1, floor(v * MS + a)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = hypot(((i + 0.5) / MS - 0.5) * BOX.S + BOX.x - ox, ((j + 0.5) / MS - 0.5) * BOX.S + BOX.z - oz) - or; MD[(j * MS + i) * 4] *= 0.35 + 0.65 * ss(-0.5, 4, d); } }
  void exp; const n0 = main.I.length; if (!lo && main.I.BYTES_PER_ELEMENT === 4) { const I2 = new Uint32Array(n0 + LODCAP); I2.set(main.I); main.I = I2; }   // 后面的空位：远的石头省的那两份（lod.js）
  return { g: geom(main), n0, cell: main.cell, gm: geom(mir), cellM: mir.cell, gs: stub.I.length ? geom(stub) : null, cellS: stub.cell, listS: stub.list, list: main.list, listM: mir.list, turns: starts(turns, main, mir), things, lamps: lamps.map((q) => q.slice(0, 7)), falls: new Float32Array(0), flo: new Float32Array(0), bla: new Float32Array(0), MD, MS, OBS: new Float32Array(OBS.flatMap((o) => o.slice(0, 3))), who,
    air: quickAir(lamps, spots(), lo), light: { sig, lamps: new Float32Array(lampGroups(lamps).flat()) }, noise: noiseData(lo ? 256 : 512), grain: noiseData(256, true) };
}
