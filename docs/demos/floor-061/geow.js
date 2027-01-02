// 另外几条线先把形状算好（2026-12-25）
//   城堡、屋顶、行人、船、树……这些形状每次打开都要重算，加起来一秒多；存成档又太大（十几 MB）
//   → 开四到六条线（Worker）跟主程式同时算，主程式走到那一步直接拿来用。算的就是原本那几个函式，结果一个点都不差
//   · 需要「那里的地多高」的（城堡、小屋）：另外那条线没有地形，照问的先后次序拿存好的答案（data/bake_w.bin，tools/bake.mjs 存的）
//   · 存档是旧的、线开不起来、算到一半出错 → 主程式照旧自己算（只是慢），画面一样
//   · 网址加 ?live=1＝不用（全部主程式现场算）
// 用法（map.js）：const geo = await GEOW.take('boats')＝算好的东西；没有就是 null（那就自己算）
import { hear } from './files.js';
import { fetchBake, unpack } from './bake.js';

// ---------- 每一件事 ----------：imp(档名)＝载入程式、IN(名字)＝存档里的资料 → 回传形状和数字（不能有材质、贴图）
let small = false;   // 手机：真叶子用不到，不算
const JOBS = {
  async abbeyFar(imp, IN) { const q = IN('w.abbey'), [A, S] = await Promise.all([imp('./abbey.js'), imp('./stonebin.js')]), T = [q.ground, q.land, q.slope, q.foot].map(tapePlay); await S.STONES_READY; const r = A.abbeyWith(q, T[3], () => A.abbeyFar({ groundY: T[0], landY: T[1], slope: T[2], half: small })); T.forEach((t) => t.end()); return r; },
  async abbeyNear(imp, IN) { const q = IN('w.abbey'), A = await imp('./abbey.js'), t = tapePlay(q.foot2), r = A.abbeyWith(q, t, () => A.abbeyNear(small)); t.end(); return r; },
  async roof(imp, IN) {
    const q = IN('w.roof'), R = await imp('./roof.js'), H = rows(q.houses), W = rows(q.wall).map((w) => ({ ...w, col: [w.c0, w.c1, w.c2], dk: [w.d0, w.d1, w.d2] })), no = new Map(H.map((h, i) => [h, i])), PL = R.planRoofs({ houses: H, isMsm: (h) => q.msm[no.get(h)] === 1, asuna: q.asuna, wallType: (i) => q.kind[i] });
    return R.roofParts(PL.plans.filter(Boolean), (i) => W[i]);
  },
  async lab(imp) { const [M, Y, G] = await Promise.all([imp('./labroad.js'), imp('./layout.js'), imp('./isletgeo.js')]); void Y; void G; return M.labRoadGeo(small); },   // 登天大道（labroad.js）
  // 迷宮島走近才看得到的石头、水：开网页时就先砌好放着，传送过去不用等（labstone＝塔、回廊、拱门；labrock＝岩石、瀑布）
  async labstone(imp) { const [H, T] = await Promise.all([imp('./labhall.js'), imp('./labtower.js')]); return { hall: runAll(H.hallNear()), tower: T.towerNear ? runAll(T.towerNear()) : null }; },
  async labrock(imp) { const [C, F, G] = await Promise.all([imp('./labcrag.js'), imp('./labfalls.js'), imp('./labland.js')]), a = globalThis.__labPos, top = G.labLandTop(a ? { count: a.length / 3, getX: (i) => a[i * 3], getY: (i) => a[i * 3 + 1], getZ: (i) => a[i * 3 + 2] } : G.labLandGeo((g) => g).attributes.position); return { crag: runAll(C.cragNearHere(top, small)), falls: runAll(F.fallsNear(top, small)) }; },
  async hut(imp, IN) { const q = IN('w.hut'), M = await imp('./islet.js'), t = tapePlay(q.tape), r = M.hutGeo({ cab: q.cab, dock: q.dock, top: q.top, H: t }); t.end(); return r; },
  async con(imp) { const M = await imp('./conlodge.js'); return { lodge: runAll(M.lodgeNear(small)) }; },
  async islets(imp) { const [M, Y] = await Promise.all([imp('./isletgeo.js'), imp('./layout.js')]), L = Y.buildIslets(); M.setIslets(L); return { key: M.isletKey(L), L: L.map((i) => M.isletGeo(i)) }; },
  async isles(imp) { const [C, P] = await Promise.all([imp('./rockcarve.js'), imp('./rockplan.js')]), o = {}; for (const D of P.RKL) o[D.id] = [runAll(C.rockJob({ k: D.id, lv: 'far' })), runAll(C.rockJob({ k: D.id, lv: 'vfar' }))]; return o; },   // 八座无名小岛的岩石：远的、很远的
  async crag(imp, IN) { const [C, S] = await Promise.all([imp('./crags.js'), imp('./stonebin.js')]), t = tapePlay(IN('w.crag')); await S.STONES_READY; const r = C.cragGeo(t); t.end(); return r; },
  async shore(imp) { const [C, S] = await Promise.all([imp('./shore.js'), imp('./stonebin.js')]); await S.STONES_READY; return C.shoreGeo(); },
  async winlight(imp, IN, q) { return (await imp('./lamp.js')).winLight(q); },
  async people(imp) { const M = await imp('./people.js'); await M.PPL_READY; return M.peopleGeo(); },
  async plaza(imp) { return (await imp('./plazakit.js')).plazaGeo(); },   // 转移门广场的石头（plazakit.js）
  async boats(imp) { return (await imp('./boats.js')).boatGeo(); },
  async flora(imp) { return (await imp('./flora.js')).floraGeo(); },
  async green(imp) { return (await imp('./castlegreen.js')).greenGeo(); },
  async trees(imp) { return (await imp('./dress.js')).dressTrees(small); },
  async king(imp) { return (await imp('./kingbody.js')).kingData(small); },   // 守层王和它的房间：走近迷宫区才算（GEOW.late）
  async lair(imp) { return (await imp('./lair.js')).lairData(small); },
};
const runAll = (g) => { for (;;) { const q = g.next(); if (q.done) return q.value; } }, PC_ONLY = new Set(['labstone', 'labrock', 'con']);   // PC_ONLY＝手机不先算（走近才自己算，省记忆体）
const GIVE = new Set(['winlight']);   // 资料由主程式当场交过来的（GEOW.give）
const NEED = new Set(['abbeyFar', 'abbeyNear', 'roof', 'crag']);   // 要用到存档的
// 哪条线做什么（照主程式要用的先后排）。电脑核心多（8 个以上）开六条：城堡近处那份不用排在屋顶后面等；手机、小电脑开四条（多开反而抢来抢去、也占记忆体）
const LINES4 = [['abbeyFar', 'boats'], ['roof', 'abbeyNear', 'winlight'], ['people', 'plaza', 'lab', 'trees', 'labstone'], ['islets', 'crag', 'shore', 'flora', 'green', 'isles', 'labrock', 'con']];
const LINES6 = [['islets', 'crag', 'shore', 'labrock'], ['abbeyFar', 'isles', 'con'], ['abbeyNear', 'green'], ['roof', 'winlight'], ['people', 'plaza', 'lab', 'labstone'], ['boats', 'trees', 'flora']];

// 答案照次序录下来 / 放出来
export function tapeRec(fn) { const L = [], f = (...a) => { const v = fn(...a); L.push(v); return v; }; f.tape = () => Float64Array.from(L); return f; }
function tapePlay(a) { let i = 0; const f = () => { if (i >= a.length) throw new Error('答案不够用'); return a[i++]; }; f.end = () => { if (i !== a.length) throw new Error('答案没用完 ' + i + '／' + a.length); }; return f; }
// 一串物件 ↔ 一栏一栏（压缩得小很多）：只留数字、文字、是非
export function cols(L) { const K = new Set(), o = { n: L.length, c: {} }; for (const h of L) if (h) for (const k in h) if (typeof h[k] !== 'object' && typeof h[k] !== 'function' && h[k] !== undefined) K.add(k); for (const k of K) o.c[k] = L.map((h) => (h ? h[k] : undefined)); return o; }
function rows({ n, c }) { const L = Array.from({ length: n }, () => ({})); for (const k in c) c[k].forEach((v, i) => { if (v !== undefined) L[i][k] = v; }); return L; }

// ---------- 形状装箱（送去主程式）、开箱 ----------
const isO = (q) => q !== null && typeof q === 'object';
function boxUp(v, T) {
  if (v === null || typeof v !== 'object') return v; if (ArrayBuffer.isView(v)) { if (v.byteLength && !T.includes(v.buffer)) T.push(v.buffer); return v; } if (Array.isArray(v)) return v.some(isO) ? v.map((q) => boxUp(q, T)) : v;
  if (v.isBufferGeometry) { const s = v.boundingSphere, b = v.boundingBox; return { $g: 1, at: Object.entries(v.attributes).map(([n, a]) => [n, boxUp(a.array, T), a.itemSize, a.normalized]), ix: v.index && boxUp(v.index.array, T), s: s && [...s.center.toArray(), s.radius], b: b && [...b.min.toArray(), ...b.max.toArray()] }; }
  const o = {}; for (const k in v) o[k] = boxUp(v[k], T); return o;
}
function openUp(v, THREE) {
  if (v === null || typeof v !== 'object' || ArrayBuffer.isView(v)) return v; if (Array.isArray(v)) { if (v.some(isO)) for (let i = 0; i < v.length; i++) v[i] = openUp(v[i], THREE); return v; }
  if (v.$g) { const g = new THREE.BufferGeometry(), { s, b } = v; for (const [n, a, k, m] of v.at) g.setAttribute(n, new THREE.BufferAttribute(a, k, m)); if (v.ix) g.setIndex(new THREE.BufferAttribute(v.ix, 1)); if (s) g.boundingSphere = new THREE.Sphere(new THREE.Vector3(s[0], s[1], s[2]), s[3]); if (b) g.boundingBox = new THREE.Box3(new THREE.Vector3(b[0], b[1], b[2]), new THREE.Vector3(b[3], b[4], b[5])); return g; }
  for (const k in v) v[k] = openUp(v[k], THREE); return v;
}

// ---------- 在另外那条线里 ----------
const openBox = async (base) => { const { H, arrs } = await fetchBake(base, 'w'), M = new Map(H.keys.map(([n, json], i) => [n, { json, arrs: arrs[i] }])); return { id: H.id, get: (n) => { if (!M.has(n)) throw new Error('存档里没有 ' + n); return unpack(M.get(n)); } }; };
// 网页的 importmap（'three' 指到哪）在 Worker 里不算数 → 自己把每个档读进来，把 import 的名字换成真的网址
function loader(three, addons) {
  const M = new Map(), RE = /(^|[\n;])(\s*(?:import|export)\b[^'"\n;]*?from\s*')([^'\n]+)(')/g;
  const blob = (url) => {
    if (M.has(url)) return M.get(url);
    const p = (async () => {
      const r = await fetch(url); if (!r.ok) throw new Error('读不到 ' + url); let s = await r.text(); const to = new Map();
      await Promise.all([...new Set([...s.matchAll(RE)].map((m) => m[3]))].map(async (n) => { to.set(n, n === 'three' ? three : n.startsWith('three/addons/') ? addons + n.slice(13) : /^https?:/.test(n) ? n : await blob(new URL(n, url).href)); }));
      s = s.replace(RE, (all, a, b, n, c) => a + b + to.get(n) + c).replaceAll('import.meta.url', JSON.stringify(url)); return URL.createObjectURL(new Blob([s], { type: 'text/javascript' }));
    })(); M.set(url, p); return p;
  };
  return async (f) => import(await blob(new URL(f, import.meta.url).href));
}
if (typeof document === 'undefined' && typeof WorkerGlobalScope !== 'undefined' && self.location.pathname.endsWith('/geow.js') && !self.__geowOn) (async () => {
  self.__geowOn = true;   // 这个档自己也会被 abbey.js 再载入一次：别又从头跑一遍
  const q = new URLSearchParams(self.location.search), L = q.get('jobs').split(','), _ = (small = q.get('half') === '1'), imp = loader(q.get('three'), q.get('addons')), box = L.some((n) => NEED.has(n)) ? openBox(import.meta.url).catch((e) => ({ err: String(e.message || e) })) : null;
  const gave = new Map(), want = new Map(); self.onmessage = (e) => { const { n, q } = e.data; gave.set(n, q); if (want.has(n)) want.get(n)(); };
  for (const n of L) {
    if (GIVE.has(n) && !gave.has(n)) await new Promise((ok) => want.set(n, ok));
    const t0 = performance.now(), T = []; try { let b = null; if (NEED.has(n)) { b = await box; if (b.err) throw new Error(b.err); } const r = boxUp(await JOBS[n](imp, b && b.get, gave.get(n)), T); self.postMessage({ n, r, id: b && b.id, ms: [Math.round(performance.timeOrigin + t0), Math.round(performance.now() - t0)] }, T); } catch (e) { self.postMessage({ n, err: String((e && e.message) || e) }); }
  }
  self.close();
})();

// ---------- 主程式用 ----------
export function openGeow({ on = true, THREE, bake, half = false }) {
  small = half;
  const st = { on, got: {}, bad: {} }, P = new Map(), done = new Map(), line = new Map(), given = new Map();
  const three = () => { const m = JSON.parse(document.querySelector('script[type=importmap]').textContent).imports; return [m.three, m['three/addons/']].map((u) => new URL(u, document.baseURI).href); };
  let late = () => {};   // 开好以后才要算的：再开一条线
  if (on && typeof Worker !== 'undefined') try {
    const [t, a] = three(), keep = new URLSearchParams(location.search); for (const k of ['jobs', 'three', 'addons', 'half']) keep.delete(k);   // 网址后面的参数也带过去（layout.js 会看）
    late = (L) => {
      for (const n of L) P.set(n, new Promise((ok) => done.set(n, ok)));
      const u = new URL('./geow.js', import.meta.url), q = new URLSearchParams(keep); q.set('jobs', L.join()); q.set('three', t); q.set('addons', a); q.set('half', half ? 1 : 0); u.search = q; const w = hear(new Worker(u, { type: 'module' }));
      for (const n of L) line.set(n, w);
      w.onmessage = (e) => { if (!e.data.f61) done.get(e.data.n)(e.data); }; w.onerror = (e) => { for (const n of L) done.get(n)({ err: '线开不起来 ' + (e.message || '') }); };
    };
    for (const L of (navigator.hardwareConcurrency || 4) >= 8 ? LINES6 : LINES4) late(half ? L.filter((n) => !PC_ONLY.has(n)) : L);
  } catch (e) { for (const [n, ok] of done) ok({ err: String(e.message) }); st.on = false; }
  let boxP = null; const here = async (n) => { try { let b = null; if (NEED.has(n)) b = await (boxP || (boxP = openBox(import.meta.url))); return { r: boxUp(await JOBS[n]((f) => import(f), b && b.get, given.get(n)), []), id: b && b.id }; } catch (e) { return { err: String((e && e.message) || e) }; } };   // 没有 Worker（Node 里的检查）：同一套做法在这里做，结果一样
  return {
    late(L) { try { late(L); } catch (e) { /* 开不起来：take 会在主程式自己算 */ } },
    give(n, fn) { if (!st.on) return; const q = fn(); if (line.has(n)) line.get(n).postMessage({ n, q }); else given.set(n, q); },   // 把资料交给那条线
    async take(n) {   // 只能拿一次
      if (!st.on) return null; const t = performance.now(); if (NEED.has(n) && !(await bake.ready)) { st.bad[n] = '存档没用上'; return null; }
      const q = await (P.has(n) ? Promise.race([P.get(n), new Promise((ok) => setTimeout(() => ok({ err: '等太久' }), 30000))]) : here(n)); P.delete(n);
      if (q.err || !q.r || (NEED.has(n) && q.id !== bake.id())) { st.bad[n] = q.err || (q.r ? '存档不是同一次存的' : '没有东西'); console.warn('另外那条线没算成「' + n + '」，主程式自己算：' + st.bad[n]); return null; }
      const r = openUp(q.r, THREE); st.got[n] = { wait: Math.round(performance.now() - t), at: Math.round(t), from: q.ms && Math.round(q.ms[0] - performance.timeOrigin), ms: q.ms && q.ms[1] }; return r;
    },
    probe: () => st,
  };
}
