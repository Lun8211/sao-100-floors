// passes.js — 湖面倒影、太阳影子这两趟，各画哪一份（2026-12-28）
//   倒影那张图只有画面的三分之一大，又被水波揉糊；影子图一格 16 公分。以前这两趟都拿脚边看的最细模型，把整座城再画一遍（倒影 110 万、影子 80 万个三角形）。
//   swap('m', [平常画的…], 省面版或 null, 什么时候)＝倒影那一趟：平常画的那几个只要有一个看得到，就全部藏起来、换成省面版；null＝这一趟干脆不画
//   swap('s', …)＝影子那一趟；'ms'＝两趟都是。省面版平常藏着；画完马上放回来
// 太阳的影子图分几格画（split）：先画到备用的那张，一格画一部分，全部画完才换上去。以前影子图要重画的那一格＝画面＋整座城的影子，是最重的一格
//   split＝{ sun, scene, spare() 开一张备用的, most() 这次最多分几格（1＝一格画完）, again() 请下一格再来, asks() 别人叫过几次重画, edits() 会投影子的东西换过几次, hold(要不要) 挑远近的位置先定住 }
const LIMIT = 104e4, LEAST = 45e3;   // 画面、倒影加影子一格最多几个三角形（规定 110 万，留一点余地；2026-12-29 以前没把倒影算进去）；影子一格至少画几个。画面不重的地方一格就画完，重的地方才分好几格
// 大网格（街上的树、屋顶）自己也切成几段，一格画一段；编号单子在第一格就定下来，后面几格照同一张
import * as THREE from 'three';
export const SLICE = { k: 0, n: 1, id: 0 };
export function slice(r, o) {
  const { k, n, id } = SLICE; if (n < 2 || r.J !== id) o.userData.shade = r.sum / 3; if (n < 2) return r;
  if (r.J !== id) { r.J = id; r.k0 = k; r.S = { C: r.C.slice(0, r.n), O: r.O.slice(0, r.n), sum: r.sum }; r.P = { C: new Int32Array(r.n + 2), O: new Int32Array(r.n + 2), n: 0, sum: 0, full: 0 }; }
  const { C, O, sum } = r.S, P = r.P, cut = (q) => (q >= n ? sum : Math.round((sum * q) / n / 3) * 3), a = k === r.k0 ? 0 : cut(k), b = cut(k + 1); let at = 0, m = 0;
  for (let i = 0; i < C.length; i++) { const s = Math.max(a, at), e = Math.min(b, at + C[i]); if (e > s) { P.C[m] = e - s; P.O[m++] = O[i] + (s - at) * r.by; } at += C[i]; }
  P.n = m; P.sum = b - a; P.full = r.full; return P;
}
export function buildPasses({ renderer, before = null, split = null }) {
  const L = { m: [], s: [] }, back = [];
  const put = (o, v) => { back.push(o, o.visible); o.visible = v; };
  function enter(k) { for (const q of L[k]) { if (q.when && !q.when()) continue; let on = false; for (const o of q.near) if (o.visible) { on = true; put(o, false); } if (on && q.low) put(q.low, true); } }
  function leave() { for (let i = back.length - 2; i >= 0; i -= 2) back[i].visible = back[i + 1]; back.length = 0; }
  const sm = renderer.shadowMap, r0 = sm.render;   // three 要重画影子图的时候会叫 shadowMap.render：在它前后换上、换回（主画面要画哪些那时候已经挑好了，不受影响）
  // 画一趟影子：off＝这一趟先不画的。顺便记下每样东西花几个三角形，下次好分
  const cost = new WeakMap(), info = renderer.info.render, nop = () => {}, tri = (o) => (o.userData.slices ? o.userData.shade : cost.get(o)) || 0; let job = null, spare = null, ids = 0, used = 0, main = 0, mir = 0; /* used＝这一格影子画了几个、main＝上一格画面几个 */ const live = { x: 1e9, z: 0 };
  function pass(self, lights, scene, camera, off) {
    const rb = renderer.renderBufferDirect, seen = new Set(), i0 = info.triangles; let last = null, t0 = 0; const close = () => { if (!last) return; cost.set(last, (seen.has(last) ? cost.get(last) : 0) + info.triangles - t0); seen.add(last); last = null; };
    renderer.renderBufferDirect = function (c, s, g, m, o, gr) { close(); last = o; t0 = info.triangles; rb.call(this, c, s, g, m, o, gr); }; for (const o of off) o.castShadow = false;
    try { return r0.call(self, lights, scene, camera); } finally { close(); used += info.triangles - i0; renderer.renderBufferDirect = rb; for (const o of off) o.castShadow = true; }
  }
  const drop = () => { if (!job) return 0; const n = job.re + 1; spare = job.map; job = null; split.hold(false); return n; };
  function parts(self, lights, scene, camera) {
    const L = split.sun, sh = L.shadow, c = sh.camera, at = L.target.position, half = c.right, most = split.most(), jump = (p) => Math.hypot(at.x - p.x, at.z - p.z) > half * 0.6;   // 一下子跳很远：不能等，一格画完
    const whole = () => { drop(); live.x = at.x; live.z = at.z; return pass(self, lights, scene, camera, []); }; if (most < 2 || jump(live) || (job && jump(job.at))) return whole();
    let re = 0; if (job && split.edits() !== job.edits) { if (job.re > 1) { job.edits = split.edits(); job.more = true; } else re = drop(); }   // 画到一半，投影子的东西换了：从头来（最多两次；再换就先画完这一轮，马上再来一轮。以前是一格画完，走近小岛一块一块雕好的时候会一格冒出四十几万）
    const C = []; scene.traverseVisible((o) => { if (o.castShadow && (o.isMesh || o.isPoints || o.isLine)) C.push(o); }); const big = C.filter((o) => o.userData.slices);
    if (!job) {
      const all = C.reduce((s, o) => s + tri(o), 0), n = Math.min(most, Math.ceil(all / Math.max(LEAST, LIMIT - main))); if (n < 2) return whole();   // 一格放得下
      job = { n, k: 0, id: ++ids, re, lim: (all - big.reduce((s, o) => s + tri(o), 0)) / n, done: new Set(), pos: L.position.clone(), at: at.clone(), box: [c.left, c.right, c.top, c.bottom], map: spare || split.spare(), asks: split.asks(), edits: split.edits() }; spare = null; split.hold(true);
    }
    const J = job, k = J.k++, end = J.k >= J.n, now = [L.position.clone(), at.clone(), [c.left, c.right, c.top, c.bottom]], old = sh.map, M = sh.matrix.clone(), wipe = renderer.clear;
    const put = (p, a, b) => { L.position.copy(p); L.target.position.copy(a); L.updateMatrixWorld(); L.target.updateMatrixWorld(); [c.left, c.right, c.top, c.bottom] = b; c.updateProjectionMatrix(); };
    // 这一格画哪些：大的先挑，挑到这一格该有的份量为止；最后一格把剩下的（还有中途才冒出来的）全部画完
    const rest = C.filter((o) => !o.userData.slices && !J.done.has(o)); let mine = rest; if (!end) { mine = []; let s = 0; for (const o of rest.sort((a, b) => tri(b) - tri(a))) { const q = tri(o); if (!mine.length || s + q <= J.lim * 1.06) { mine.push(o); s += q; } } }
    const on = new Set([...mine, ...big]), off = C.filter((o) => !on.has(o)); put(J.pos, J.at, J.box); sh.map = J.map; if (k) renderer.clear = nop;   // 第二格起不能擦掉前面画好的
    SLICE.k = k; SLICE.n = J.n; SLICE.id = J.id; try { pass(self, lights, scene, camera, off); } finally { SLICE.n = 1; renderer.clear = wipe; put(...now); }
    for (const o of mine) J.done.add(o); if (end) { spare = old; live.x = J.at.x; live.z = J.at.z; job = null; split.hold(false); if (split.asks() !== J.asks || J.more) split.again(); } else { sh.map = old; sh.matrix.copy(M); split.again(); }   // 全部画好才换上去：影子图和它的座标一起换。中途又有人叫重画：再来一轮
  }
  // 湖面倒影也分几格画（2026-12-29）：画面加倒影超过 HEAVY 的地方，倒影先画到备用的那张，一格画一部分，全部画完才换上去（map.js 的 WATER）。不重的地方照旧一格画完
  //   天空（不写深度的）在第一格、半透明的在最后一格，中间照份量分；同一趟用同一个镜头，深度一直留着，所以跟一格画完一模一样
  const HEAVY = 108e4, SM = { cost: new WeakMap(), full: 0, sum: 0, done: null, share: 0 }, SG = { cost: null, full: 0, sum: 0, done: null, share: 0 }; let view = 0, mn = 1;   // SM＝湖面、SG＝木屋窗玻璃（各记各的）：full＝上一整张几个、share＝这一张每格该画几个；view＝上一格画面几个
  function mparts() { const lim = mn > 1 ? HEAVY - 5e4 : HEAVY; return (mn = view + SM.full <= lim ? 1 : Math.max(2, Math.min(5, Math.ceil(SM.full / Math.max(6e4, lim - view))))); }
  const frus = new THREE.Frustum(), fm = new THREE.Matrix4();
  function guess(o) {   // 还没画过的东西大概几个三角形：不在镜头里的算 0
    if (o.frustumCulled !== false && o.geometry && !frus.intersectsObject(o)) return 0; if (o.isBatchedMesh) { let s = 0; for (let i = 0; i < o._multiDrawCount; i++) s += o._multiDrawCounts[i]; return s / 3; }
    const g = o.geometry; if (!g || !o.isMesh) return 0; const n = g.index ? g.index.count : g.attributes.position ? g.attributes.position.count : 0; return (Math.min(n, g.drawRange.count) / 3) * (o.isInstancedMesh ? o.count : 1);
  }
  const mpart = (k, n, scene, cam, fn) => slice(SM, k, n, scene, cam, fn), gpart = (k, n, scene, cam, fn) => { if (!k) SG.cost = new WeakMap(); slice(SG, k, n, scene, cam, fn); };   // 窗玻璃每一面朝的方向都不一样，上一面的数字不能用
  function slice(S, k, n, scene, cam, fn) {
    if (!k) { S.done = new Set(); S.sum = 0; S.share = 0; } const mats = (o) => (Array.isArray(o.material) ? o.material : [o.material]), hid = [], L = []; enter('m'); const a0 = info.triangles;
    scene.traverseVisible((o) => { if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && o.material && o.layers.test(cam.layers)) L.push(o); });
    if (n > 1) {
      const last = k === n - 1, late = (o) => mats(o).some((m) => m.transparent), first = (o) => !late(o) && mats(o).some((m) => !m.depthWrite), left = L.filter((o) => !S.done.has(o)), mine = new Set(); let s = 0; if (!last) { frus.setFromProjectionMatrix(fm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); for (const o of left) if (!S.cost.has(o)) S.cost.set(o, guess(o)); } if (!k) S.share = left.reduce((q, o) => q + S.cost.get(o), 0) / n;
      if (last) for (const o of left) mine.add(o); else { for (const o of left) if (first(o)) mine.add(o); for (const o of left.filter((q) => !late(q) && !first(q)).sort((p, q) => S.cost.get(q) - S.cost.get(p))) { const c = S.cost.get(o); if (!s || s + c <= S.share * 1.05) { mine.add(o); s += c; } } }
      for (const o of L) if (mine.has(o)) S.done.add(o); else { hid.push(o, o.layers.mask); o.layers.mask = 0; }
    }
    const rb = renderer.renderBufferDirect, seen = new Set(), ac = renderer.autoClear, bg = scene.background; let last = null, t0 = 0; const close = () => { if (!last) return; S.cost.set(last, (seen.has(last) ? S.cost.get(last) : 0) + info.triangles - t0); seen.add(last); last = null; };
    renderer.renderBufferDirect = function (c, s, g, m, o, gr) { close(); last = o; t0 = info.triangles; rb.call(this, c, s, g, m, o, gr); }; if (k) { renderer.autoClear = false; scene.background = null; }   // 第二格起不能擦掉前面画好的
    try { fn(); } finally { close(); renderer.renderBufferDirect = rb; if (k) { renderer.autoClear = ac; scene.background = bg; } for (let i = 0; i < hid.length; i += 2) hid[i].layers.mask = hid[i + 1]; leave(); const d = Math.max(0, info.triangles - a0); mir += d; S.sum += d; if (k === n - 1) S.full = S.sum; }
  }
  sm.render = function (lights, scene, camera) {
    if (sm.enabled === false || (sm.autoUpdate === false && sm.needsUpdate === false) || !lights.length) return r0.call(this, lights, scene, camera); if (before) before(); enter('s');
    try { return split && scene === split.scene && lights.length === 1 && lights[0] === split.sun && split.sun.shadow.map ? parts(this, lights, scene, camera) : pass(this, lights, scene, camera, []); } finally { leave(); }
  };
  return {
    swap(ks, near, low = null, when = null) { const q = { near: [].concat(near), low, when }; if (low && !low.userData.passKeep) low.visible = false; for (const k of ks) L[k].push(q); return q; },
    mparts, mpart, gpart,   // gpart＝木屋窗玻璃的那几张
    frame(fn) { const a = info.triangles; used = 0; fn(); view = info.triangles - a - used; main = view + mir; mir = 0; },   // 画主画面的时候包一层：记下画面、倒影几个三角形（影子不算）
    list: L, get job() { return job && { k: job.k, n: job.n, re: job.re }; },
  };
}
