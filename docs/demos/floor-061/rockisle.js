// rockisle.js — 第 61 层 八座无名小岛：岩石的远近切换（2026-12-29）
//   图纸 rockplan.js、岩石 rockcarve.js、地面 rockland.js。这里只管「离多近画哪一份」：
//     600 米外很远版（往外走到 640 米才换回去）、近一点远版（都是整座一份，开网页时另外一条线就算好）→ 离岛 420 米内整座换细的（24 米一块，并成一张：rockpile.js）→ 42 米内那几块换更细的；全部慢慢渐变（lodfade.js）
//   手机：只画远的那一份；走路用的高度表还是要算
import * as THREE from 'three';
import { RK, fieldsIn, look, rockH } from './rockplan.js';
import { colTop, isleShape, rockGeo } from './rockcarve.js';
import { landTop } from './rockland.js';
import { surfMat } from './surf.js';
import * as LF from './lodfade.js';
import { NEAR, buildPile, joinPlain, lowOf, lowTodo } from './rockpile.js';

const { max, min, abs, hypot, floor, round } = Math;
function geoOf(r) {
  const n = r.p.length / 3, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(r.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(r.n, 3, true)); g.setAttribute('color', new THREE.BufferAttribute(r.c, 3, true)); g.setAttribute('aPave', new THREE.BufferAttribute(new Uint8Array(n), 1)); g.setAttribute('aRock', new THREE.BufferAttribute(new Uint8Array(n).fill(5), 1)); g.setIndex(new THREE.BufferAttribute(r.i, 1)); g.computeBoundingSphere(); return g;
}
// 走路用：岩石、地面最高的那一面在哪（半米一格，走到哪算到哪、算过记着）
//   small＝多小的散石就不算：手机只画远版，那份没有半径 2.6 米以下的，算进去人会被看不见的石头挡住、垫高
function topOf(D, small = 0.5) {
  let S = null, LT = null; const C1 = new Map(), C2 = new Map(), G = 0.5, cell = (i, j, g0 = G, C = C1) => { const k = (i + 32768) * 65536 + j + 32768; let y = C.get(k); if (y !== undefined) return y; const x = i * g0, z = j * g0, F = fieldsIn(D.k); let g = look(D, F, F.G, x, z); { const m = min(look(D, F, F.G, x - 0.9, z), look(D, F, F.G, x + 0.9, z), look(D, F, F.G, x, z - 0.9), look(D, F, F.G, x, z + 0.9)); if (g - m > 1.9) g = m; }   /* 陡墙：那里没有地，照墙脚 */ if (!S) S = isleShape(D, [D.x - D.R * 1.4, D.z - D.R * 1.4, D.x + D.R * 1.4, D.z + D.R * 1.4], small) || { f: () => 9 };
    let a = max(g, look(D, F, F.H, x, z)) + 3.2; for (let q = 0; q < 34 && S.f(x, a, z, true) <= 0; q++) a += 0.45;   /* 起点在石头里：往上找到外面，不然人会走进石头 */
    while (a > g && S.f(x, a, z, true) > 0) a -= 0.45; if (a <= g) y = g; else { let b = a + 0.45; for (let q = 0; q < 5; q++) { const m = (a + b) / 2; if (S.f(x, m, z, true) > 0) b = m; else a = m; } y = max(g, (a + b) / 2); } if (C.size > 60000) C.clear(); C.set(k, y); return y; };
  return (x, z) => { if (D.col) { if (!LT) LT = landTop(D); return max(LT(x, z), colTop(D, x, z) ?? -99); }   /* 石柱直上直下，不能取平均：照画面上的草地和石柱顶 */ const i = floor(x / G), j = floor(z / G), u = x / G - i, v = z / G - j; const a = cell(i, j), b = cell(i + 1, j), c = cell(i, j + 1), d = cell(i + 1, j + 1); if (max(a, b, c, d) - min(a, b, c, d) > 1.3) return cell(Math.round(x * 8), Math.round(z * 8), 0.125, C2);   /* 石壁边、碎石上：取平均会踩在半空，改用细的格子 */ return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v; };
}
// 手机走路用：手机只画远的那一份（3 米一格的粗石头），照细的形状走，石头边上会踩在半空（差到两米多）。所以直接找「画出来的那张石头、草地」在 (x, z) 最高的那一面
function seenTop(D, geo) {
  const P = geo.attributes.position.array, I = geo.index.array, LT = landTop(D), F = fieldsIn(D.k), B = new Map(), C = 3, key = (i, j) => (i + 32768) * 65536 + j + 32768;
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3; if ((P[b + 2] - P[a + 2]) * (P[c] - P[a]) - (P[b] - P[a]) * (P[c + 2] - P[a + 2]) < 1e-5) continue;   // 朝下的、直立的面踩不到
    for (let i = floor(min(P[a], P[b], P[c]) / C); i <= floor(max(P[a], P[b], P[c]) / C); i++) for (let j = floor(min(P[a + 2], P[b + 2], P[c + 2]) / C); j <= floor(max(P[a + 2], P[b + 2], P[c + 2]) / C); j++) { const k = key(i, j), L = B.get(k); if (L) L.push(a, b, c); else B.set(k, [a, b, c]); }
  }
  return (x, z) => {
    let y = LT(x, z); const L = B.get(key(floor(x / C), floor(z / C))); if (!L) return y; const lim = D.limb ? max(look(D, F, F.G, x, z), look(D, F, F.H, x, z)) + 3.2 : 1e9;   // 有石拱的岛：头顶上的石头不算
    for (let t = 0; t < L.length; t += 3) { const a = L[t], b = L[t + 1], c = L[t + 2], ux = P[b] - P[a], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vz = P[c + 2] - P[a + 2], d = uz * vx - ux * vz, px = x - P[a], pz = z - P[a + 2], u = (pz * vx - px * vz) / d, v = (uz * px - ux * pz) / d; if (u < -1e-4 || v < -1e-4 || u + v > 1.0002) continue; const h = P[a + 1] + u * (P[b + 1] - P[a + 1]) + v * (P[c + 1] - P[a + 1]); if (h > y && h < lim) y = h; }
    return y;
  };
}
// 影子芯：把远的那份往里缩两三米，只用来挡太阳（平常看不见）。没有它的话，太阳从岛背后照来，石缝里朝着太阳的那一面会一条条发亮
let CORE = null; function coreOf(r, cut) {
  if (!CORE) { CORE = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }); CORE.shadowSide = THREE.FrontSide; CORE.name = '无名小岛影子芯'; }
  const p = new Float32Array(r.p.length); for (let i = 0; i < p.length; i++) p[i] = r.p[i] - (r.n[i] / 32767) * cut; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setIndex(new THREE.BufferAttribute(r.i, 1)); g.computeBoundingSphere(); const m = new THREE.Mesh(g, CORE); m.name = 'rockisle-core'; m.castShadow = true; m.userData.noMirror = true; m.userData.noCut = 1; return m;
}
export function buildRockIsles({ scene, mat, islets, camera, CUT, dirty, lo, give, compile }) {
  const uT = { value: 0 }, info = window.__isl = { todo: 0, tri: {} }, rest = () => new Promise((r) => { let ok = false; const go = () => { if (!ok) { ok = true; r(); } }; requestAnimationFrame(go); setTimeout(go, 60); });
  const mesh = (r, name) => { const m = new THREE.Mesh(geoOf(r), mat); m.name = name; m.castShadow = m.receiveShadow = true; m.userData.noCut = 1; return m; };
  const L = islets.filter((q) => RK[q.id]).map((isl) => { const g = new THREE.Group(); g.name = 'rockisle-' + isl.id; scene.add(g); return { isl, id: isl.id, D: RK[isl.id], g, far: null, vf: null, core: null, st: 0, B: null, pile: null, fm: null, on: false, asked: false, ready: false }; });
  for (const q of L) { let T = null, M = null; q.isl.topH = (x, z) => { if (!fieldsIn(q.D.k)) return rockH(q.id, x, z); if (lo && q.far) { if (!M) M = seenTop(q.D, q.far.geometry); return M(x, z); } if (!T) T = topOf(q.D, lo ? 2.6 : 0.5); return T(x, z); }; }
  const pick = (q, st) => { const o = [q.vf, q.far]; if (st === q.st) return false; if (o[q.st]) LF.show(o[q.st], false); if (o[st]) LF.show(o[st], true); q.st = st; if (q.core) q.core.visible = st > 0; return true; };   // st：0 很远、1 远、2 整座细的
  const addFar = (q, [r, v]) => { if (!r || !r.i.length || q.far) return; q.far = mesh(r, 'rockisle-far-' + q.D.k); q.vf = mesh(v, 'rockisle-vfar-' + q.D.k); q.core = coreOf(r, q.D.col ? 1.3 : 2.4); q.far.visible = q.st === 1; q.vf.visible = q.st === 0; q.core.visible = q.st > 0; q.g.add(q.far, q.vf, q.core); info.tri[q.D.k] = [r.i.length / 3, v.i.length / 3]; dirty(); };
  Promise.resolve(give).then(async (G) => { for (const q of L) addFar(q, G && G[q.id] ? G[q.id] : [await rockGeo({ k: q.id, lv: 'far' }, rest), await rockGeo({ k: q.id, lv: 'vfar' }, rest)]); }).catch((e) => console.warn('无名小岛：' + (e.stack || e)));
  let busy = false; const work = async (f) => { busy = true; try { await f(); } catch (e) { console.warn('无名小岛雕石头出错', e); } busy = false; };
  let made = null; const ready = () => made || (made = (async () => { const h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)); h.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(9), 3)); h.setAttribute('aU', new THREE.BufferAttribute(new Float32Array(3), 1)); const m = new THREE.Mesh(h, surfMat(uT)); m.receiveShadow = true; await compile(m); })().catch(() => {}));   // 浪花的材质先编好，第一次看到才不会卡
  const warm = async (m) => { const n = m.geometry.drawRange.count; m.frustumCulled = false; m.geometry.setDrawRange(0, 0); m.visible = true; await rest(); await rest(); m.visible = false; m.geometry.setDrawRange(0, n); m.frustumCulled = true; };   // 画零个三角形一次：资料先进显卡
  async function carve(q, b, lv) {
    const r = await rockGeo({ k: q.id, lv, bx: b.bx, col: q.D.col ? b.first : false }, rest); await rest(); if (!r.i.length) { b[lv] = 0; return; }
    if (lv === 'mid') b.mid = { g: geoOf(r) }; else { const m = mesh(r, 'rockisle-' + lv); q.g.add(m); b['w' + lv] = true; warm(m).then(() => { b[lv] = m; b['w' + lv] = false; lowOf(CUT, m, camera, NEAR); }); }
    if (r.fp.length) { const h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.BufferAttribute(r.fp, 3)); h.setAttribute('aU', new THREE.BufferAttribute(r.fu, 1)); h.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(r.fp.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); h.computeBoundingSphere(); b.fg = h; }
  }
  // 整座的每一块都雕好了：并成一张，浪花也并成一张
  async function gather(q) {
    const L = q.B.filter((b) => b.mid); L.forEach((b, i) => { b.pi = i; }); if (L.length) { q.pile = buildPile({ CUT, mat, name: 'rockisle-mid', parts: L.map((b) => ({ g: b.mid.g, on: true })), home: q.g, camera }); await q.pile.warm(warm); } for (const b of L) b.mid = true;
    const F = q.B.filter((b) => b.fg).map((b) => b.fg); if (F.length) { const m = (q.fm = new THREE.Mesh(joinPlain(F), surfMat(uT))); m.name = 'rockisle-foam'; m.renderOrder = 3; m.userData.noMirror = true; m.receiveShadow = true; m.visible = false; q.g.add(m); for (const b of q.B) b.fg = null; await warm(m); } q.ready = true;
  }
  const drop = (q, b) => { if (b.fine) { LF.show(b.fine, false); b.fine.userData.gone = true; q.g.remove(b.fine); b.fine.geometry.dispose(); } b.fine = undefined; b.st = 1; };
  function tick(t) {
    uT.value = t % 3600; const P = camera.position; let want = null, wd = 1e9, ch = false;
    for (const q of L) {
      const D = q.D, d = hypot(max(0, hypot(P.x - D.x, P.z - D.z) - D.R), max(0, P.y - 50)); if (!q.on) ch = pick(q, d < (q.st ? 640 : 600) ? 1 : 0) || ch; if (lo) { if (d < 620 && !q.asked && !busy) { q.asked = true; work(async () => { fieldsIn(q.D.k, (await rockGeo({ k: q.id, lv: 'plan' }, rest)).F); }); } continue; }   /* 手机不雕细的，可是走路要用的高度表照样要：不然人会走进石柱里 */
      if (d < 620 && !q.asked && !busy) { q.asked = true; work(async () => { await ready(); const r = await rockGeo({ k: q.id, lv: 'plan' }, rest); fieldsIn(D.k, r.F); q.B = r.B.map((bx, i) => ({ bx, first: i === 0, mid: undefined, fine: undefined, st: 0 })); }); }
      if (!q.B) { if (d < 620) want = want || []; continue; } const dB = (b) => { const x = max(b.bx[0] - P.x, 0, P.x - b.bx[2]), z = max(b.bx[1] - P.z, 0, P.z - b.bx[3]), y = max(0, P.y - b.bx[4]); return hypot(x, y, z); };
      if (!q.ready && d < 620) { if (!q.join && q.B.every((b) => b.mid !== undefined)) { q.join = true; gather(q).catch((e) => console.warn('无名小岛并石头出错', e)); } if (!q.join) for (const b of q.B) if (b.mid === undefined && !b.wmid) { const e = dB(b); if (e < wd) { wd = e; want = [q, b, 'mid']; } } }
      const on = q.ready && d < (q.on ? 450 : 420); if (on !== q.on) { q.on = on; ch = true; pick(q, on ? 2 : 1); if (q.pile) q.pile.all(on, true); if (q.fm) LF.show(q.fm, on); if (!on) for (const b of q.B) { if (b.fine) LF.show(b.fine, false); b.st = 1; } }
      if (!on) { if (d > 500) for (const b of q.B) if (b.fine) drop(q, b); continue; }
      for (const b of q.B) { if (!b.mid) continue; const e = dB(b) * (b.first && D.col ? 0.5 : 1), st = b.fine && e < (b.st === 2 ? 48 : 42) ? 2 : 1; if (st !== b.st) { b.st = st; LF.show(b.fine, st === 2); q.pile.show(b.pi, st !== 2); ch = true; } if (b.fine === undefined && !b.wfine && e < 62 && 100 + e < wd) { wd = 100 + e; want = [q, b, 'fine']; } }
      if (q.pile) q.pile.tick();
    }
    info.todo = want || busy || L.some((q) => q.asked && !q.ready && q.B) ? 1 : 0; info.low = lowTodo(); if (want && want.length && !busy) work(() => carve(...want)); if (ch) dirty();
  }
  info.L = L;   // 检查用
  return { tick, L };
}
void round; void min; void abs;
