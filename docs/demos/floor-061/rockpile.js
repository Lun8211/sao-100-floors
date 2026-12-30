// rockpile.js — 第 61 层 雕好的岩石怎么送给显卡（2026-12-29）
//   ① 一座岛几十块岩石并成一张网格：看得到的那几块一次叫画就送完（以前一块叫一次，画面、影子、倒影各一次 → 一格多叫两百多次）
//   ② 每一块多切四份省面的编号表（rockthin.js，在另外一条线算）：平均差 1.2 公分的 14 米外用、2.5 公分的 30 米外用、6 公分的 65 米外和影子用（影子图一格 16 公分）、18 公分的 220 米外和湖面倒影用（那张图只有三分之一大，又被水波揉糊）→ 平均都不到一个像素（少数点会差到三倍）
//   显卡没有 multi_draw 的：照旧一块一张、画细的，画面一样
import * as THREE from 'three';
import { thinAway } from './rockthin.js';
import * as LF from './lodfade.js';

const ERR = [0.012, 0.025, 0.06, 0.18], DIST = [14, 30, 65, 220], { hypot, max, min } = Math, SH = 2, MI = 3;   // 影子、倒影用第几份
const Q = []; let busy = false; const pump = async () => { if (busy) return; busy = true; while (Q.length) { try { await Q.shift()(); } catch (e) { console.warn('岩石切省面版出错，照旧画细的', e); } } busy = false; };   // 一次切一块
// 走近才雕的细石头：一块四五万个面，站在上面时只有一小角在画面里 → 分成 6 米小格
export const NEAR = { cell: 6, dist: [9, 17, 32, 220] };
export const lowTodo = () => Q.length + (busy ? 1 : 0);
const flo = (a) => { if (!a) return null; const s = a.array, k = a.normalized ? 1 / (s instanceof Int16Array ? 32767 : s instanceof Int8Array ? 127 : 255) : 1, o = new Float32Array(s.length); for (let i = 0; i < o.length; i++) o[i] = s[i] * k; return o; };
const levelOf = (k, d, z) => { let n = 0; for (let i = 0; i < DIST.length; i++) if (d > DIST[i] * z * (k > i ? 0.95 : 1)) n = i + 1; return n; }, zoomOf = (c) => max(1, c.projectionMatrix.elements[5] / 1.732);   // 拉近拍照的时候跟着放远
const join = (F, n, L) => { let m = n; for (const a of L) m += a.length; const J = new Uint32Array(m), at = []; J.set(F.subarray(0, n)); let o = n; for (const a of L) { J.set(a, o); at.push([o, a.length]); o += a.length; } return [J, at]; };

// 自己一张的网格（走近才雕的那几块、断崖、木屋…）：编号表后面接上省面的几份；画面、影子、倒影各挑各的（leaf.js 的 tier）
//   lists＝省面的几份（从粗细排到最省）；cells 有给＝第一份是重排过的原版，每一份都分好小格（rockthin.js 的 cellsOf）
export function tiers(CUT, mesh, camera, lists, dist = DIST, cells = null) {
  const g = mesh.geometry, n = g.index.count, [J, at] = join(cells ? lists[0] : g.index.array, n, cells ? lists.slice(1) : lists), s = new THREE.Sphere(), top = at.length, all = [[0, n], ...at]; if (!g.boundingSphere) g.computeBoundingSphere(); g.setIndex(new THREE.BufferAttribute(J, 1)); g.setDrawRange(0, n); let k = 0;
  CUT.tier(mesh, all, cells, (w) => { if (w !== 'v') return min(top, (w === 's' ? SH : MI) + 1); s.copy(g.boundingSphere).applyMatrix4(mesh.matrixWorld); const d = camera.position.distanceTo(s.center) - s.radius, z = zoomOf(camera); let m = 0; for (let i = 0; i < top; i++) if (d > dist[i] * z * (k > i ? 0.95 : 1)) m = i + 1; return (k = m); }); mesh.userData.tiers = all; return mesh;
}
// errs、dist＝自己定误差和几米外用；tag＝哪个属性的第一格是材料编号（不同材料的点不能互换）；cell＝再分成几米的小格，画面外的小格不送（点要是世界座标）
export function lowOf(CUT, mesh, camera, { errs = ERR, dist = DIST, tag = null, cell = 0 } = {}) {
  if (!CUT || !CUT.on) return; Q.push(async () => { const g = mesh.geometry, a = g.attributes, n = a.position.count; if (mesh.userData.gone || !g.index || g.index.count < 900) return; const three = (b) => { const f = flo(b); if (!f || b.itemSize === 3) return f; const o = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) o[i * 3 + k] = f[i * b.itemSize + k]; return o; }, T = tag && a[tag]; const r = await thinAway({ pos: three(a.position), nor: three(a.normal), col: three(a.color), kc: 0.05, chart: T ? Int32Array.from({ length: n }, (_, i) => T.array[i * T.itemSize]) : null, idx: Uint32Array.from(g.index.array), errs, cell }); if (r && !mesh.userData.gone) tiers(CUT, mesh, camera, r.L, dist, r.C); }); pump();
}

// 一座岛的岩石堆：parts＝[{ g 形状, on 一开始要不要画 }]；home＝放在哪一组底下。回 { mesh, show(第几块, 要不要), all(整堆要不要), tick() }
export function buildPile({ CUT, mat, name, parts, home, camera }) {
  if (!CUT || !CUT.on) {   // 没有 multi_draw：一块一张
    const M = parts.map(({ g, on }, i) => { const m = new THREE.Mesh(g, mat); m.name = name + '-' + i; m.castShadow = m.receiveShadow = true; m.userData.noCut = 1; m.visible = false; home.add(m); return { m, on: !!on }; }); let up = false;
    return { mesh: null, parts: M, show(i, on) { M[i].on = on; if (up) LF.show(M[i].m, on); }, all(on, whole = false) { up = on; if (whole) for (const q of M) q.on = true; for (const q of M) LF.show(q.m, on && q.on); }, tick() {}, warm: (f) => Promise.all(M.map((q) => f(q.m))) };
  }
  const G = new THREE.BufferGeometry(), nv = parts.reduce((s, p) => s + p.g.attributes.position.count, 0), ni = parts.reduce((s, p) => s + p.g.index.count, 0), I = new Uint32Array(ni), L = [];
  for (const k in parts[0].g.attributes) { const a = parts[0].g.attributes[k], o = new a.array.constructor(nv * a.itemSize); let at = 0; for (const p of parts) { const b = p.g.attributes[k].array; o.set(b, at); at += b.length; } G.setAttribute(k, new THREE.BufferAttribute(o, a.itemSize, a.normalized)); }
  { let v = 0, o = 0; for (const p of parts) { const J = p.g.index.array, n = p.g.attributes.position.count; if (!p.g.boundingSphere) p.g.computeBoundingSphere(); const { center: c, radius } = p.g.boundingSphere; for (let i = 0; i < J.length; i++) I[o + i] = J[i] + v; L.push({ i0: o, ni: J.length, a0: o, n0: J.length, v0: v, nv: n, ball: [c.x, c.y, c.z, radius], dead: !p.on, lv: null, k: 0, px: null, back: false }); v += n; o += J.length; } }
  G.setIndex(new THREE.BufferAttribute(I, 1)); G.setDrawRange(0, ni); G.computeBoundingSphere(); const mesh = new THREE.Mesh(G, mat); mesh.name = name; mesh.castShadow = mesh.receiveShadow = true; mesh.userData.noCut = 1; mesh.visible = false; home.add(mesh);
  CUT.bag(mesh, () => L, () => ni, (q) => (q.lv ? q.lv[SH] : [q.a0, q.n0]), (q) => (q.lv ? q.lv[MI] : [q.a0, q.n0]));
  const all = L.map(() => null); L.forEach((q, i) => Q.push(async () => {   // 一块一块切，全部切好才一起换上
    const s = (n, k) => G.attributes[n] && flo({ array: G.attributes[n].array.subarray(q.v0 * k, (q.v0 + q.nv) * k), normalized: G.attributes[n].normalized }), J = I.slice(q.a0, q.a0 + q.n0); for (let j = 0; j < J.length; j++) J[j] -= q.v0; const R = J.length ? await thinAway({ pos: s('position', 3), nor: s('normal', 3), col: s('color', 3), kc: 0.05, idx: J, errs: ERR }) : { L: ERR.map(() => new Uint32Array(0)) }; all[i] = R && R.L; if (i < L.length - 1) return; if (all.some((r) => !r)) return;
    const flat = all.flatMap((r, n) => r.map((a) => { for (let j = 0; j < a.length; j++) a[j] += L[n].v0; return a; })), [K, at] = join(I, ni, flat); G.setIndex(new THREE.BufferAttribute(K, 1)); L.forEach((p, n) => { p.lv = at.slice(n * ERR.length, (n + 1) * ERR.length); if (p.px) p.px.geometry.setIndex(G.index); });
  })); pump();
  // 替身：某一块要慢慢换成更细的时候，单独拿出来渐变；换完就收回堆里（点跟堆共用，不多占显卡）
  const proxy = (q) => { if (q.px) return q.px; const g = new THREE.BufferGeometry(); for (const k in G.attributes) g.setAttribute(k, G.attributes[k]); g.setIndex(G.index); g.setDrawRange(q.a0, q.n0); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(...q.ball), q.ball[3]); const m = (q.px = new THREE.Mesh(g, mat)); m.name = name + '-px'; m.castShadow = m.receiveShadow = true; m.userData.noCut = 1; m.userData.lfClone = true; m.visible = false; home.add(m); return m; };
  const rest = (q) => { q.back = false; q.dead = false; if (q.px) { LF.show(q.px, false); q.px.visible = false; } };   // 先跟 lodfade 说不要了：只关 visible 的话，渐变时间一到它又会打开
  return {
    mesh, parts: L, warm: (f) => f(mesh),
    show(i, on) { const q = L[i]; if (on === (!q.dead || q.back)) return; if (!mesh.visible) { q.dead = !on; q.back = false; return; } const m = proxy(q); if (on) { LF.show(m, true); q.back = true; } else { if (!q.dead) m.visible = true; q.dead = true; q.back = false; LF.show(m, false); } },
    all(on, whole = false) { for (const q of L) if (q.back || (whole && q.dead)) rest(q); LF.show(mesh, on); },   // whole＝拿出去换细的那几块也全部收回来
    tick() { if (!mesh.visible) return; const P = camera.position, z = zoomOf(camera); for (const q of L) { if (q.back && !q.px.userData.fading) rest(q); const [x, y, zz, r] = q.ball; q.k = q.lv ? levelOf(q.k, hypot(P.x - x, P.y - y, P.z - zz) - r, z) : 0; if (q.k) { q.i0 = q.lv[q.k - 1][0]; q.nm = q.lv[q.k - 1][1]; } else { q.i0 = q.a0; q.nm = q.n0; } } },
  };
}
// 好几块的浪花带子也并成一张（面很少，不用挑）
export function joinPlain(L) { const g = new THREE.BufferGeometry(); for (const k in L[0].attributes) { const a = L[0].attributes[k], o = new a.array.constructor(L.reduce((s, q) => s + q.attributes[k].array.length, 0)); let at = 0; for (const q of L) { o.set(q.attributes[k].array, at); at += q.attributes[k].array.length; } g.setAttribute(k, new THREE.BufferAttribute(o, a.itemSize, a.normalized)); } g.computeBoundingSphere(); return g; }
