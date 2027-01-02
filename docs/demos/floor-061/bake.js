// 先算好存起来（2026-12-25）
//   排房子、铺路、开门、种树……每次打开算出来都一模一样，却要花六七秒 → 先在电脑上算好，存成 data/bake_a.bin、bake_b.bin…，网页直接读。名字用「w.」开头的另外放 bake_w.bin：只有 geow.js 那几条线要，主程式不读。
//   · 下载、解压、还原数字都在另外一条线（Worker）做，主程式不用停；index.html 一打开就先叫它开始（window.__bake）
//   · 改过程式、忘了重存也不会错：存档里记着「当时是哪几个程式档、内容的指纹」，读的时候再算一次，对不上就整份不用、照旧现场算（只是慢）
//   · 重新存：在自己电脑上跑存档工具（合版本的 step.sh、merge.sh 最后会自己跑）
//   · 网址加 ?live=1＝不用存档，全部现场算（比较用）
// 用法（map.js）：BAKE.get(名字)＝存档里的东西，没有就是 undefined；BAKE.put(名字, () => 要存的)＝只有在存档的时候才真的做；BAKE.do(名字, 现场算的函式)＝有存档就读、没有就算（要回传得出、存得了的资料）
//   存得了的：数字、文字、是非、阵列、普通物件、Map、Set、一串串数字的阵列（typed array）；好几个地方指到同一个物件，读回来也还是同一个。函式不行

import { floorFetch, hear } from './files.js';
const TY = { i8: Int8Array, u8: Uint8Array, c8: Uint8ClampedArray, i16: Int16Array, u16: Uint16Array, i32: Int32Array, u32: Uint32Array, f32: Float32Array, f64: Float64Array };
const tyOf = (a) => { for (const k in TY) if (a.constructor === TY[k] || a.constructor.name === TY[k].name) return k; throw new Error('存不了这种阵列 ' + a.constructor.name); };

// ---------- 存 ----------
// 一整串数字：挑一种刚好装得下、一点都不差的格式
function tight(a) {
  let int = true, f32 = true, lo = Infinity, hi = -Infinity;
  for (let i = 0; i < a.length; i++) { const v = a[i]; if (v < lo) lo = v; if (v > hi) hi = v; if (int && (!Number.isInteger(v) || Object.is(v, -0))) int = false; if (f32 && Math.fround(v) !== v) f32 = false; }
  if (int) { if (lo >= 0) { if (hi < 256) return Uint8Array.from(a); if (hi < 65536) return Uint16Array.from(a); if (hi < 4294967296) return Uint32Array.from(a); } else { if (lo >= -128 && hi < 128) return Int8Array.from(a); if (lo >= -32768 && hi < 32768) return Int16Array.from(a); if (lo >= -2147483648 && hi < 2147483648) return Int32Array.from(a); } }
  return f32 ? Float32Array.from(a) : Float64Array.from(a);
}
const allNum = (a) => { if (a.length < 12) return false; for (let i = 0; i < a.length; i++) if (typeof a[i] !== 'number' || !Number.isFinite(a[i])) return false; return true; };
export function pack(root) {   // → { json, arrs: [typed array…] }
  const cnt = new Map(), arrs = [], ids = new Map(), S = [], stack = [root];
  while (stack.length) {   // 第一遍：每个物件被指到几次
    const v = stack.pop(); if (v === null || typeof v !== 'object') continue; const n = cnt.get(v) || 0; cnt.set(v, n + 1); if (n || ArrayBuffer.isView(v)) continue;
    if (v instanceof Map) for (const [a, b] of v) stack.push(a, b); else if (v instanceof Set) for (const a of v) stack.push(a);
    else if (Array.isArray(v)) { if (!allNum(v)) for (let i = 0; i < v.length; i++) stack.push(v[i]); } else for (const k of Object.keys(v)) stack.push(v[k]);
  }
  const put = (a) => { arrs.push(a); return arrs.length - 1; };
  const emit = (v, path, top) => {
    if (v === undefined) return { $: 'u' }; if (v === null || typeof v === 'string' || typeof v === 'boolean') return v;
    if (typeof v === 'number') return Number.isFinite(v) && !Object.is(v, -0) ? v : { $: 'n', v: Object.is(v, -0) ? '-0' : String(v) };
    if (typeof v !== 'object') throw new Error('存不了 ' + typeof v + '：' + path);
    if (!top && cnt.get(v) > 1) { let i = ids.get(v); if (i === undefined) { i = S.length; ids.set(v, i); S.push(null); S[i] = emit(v, path, true); } return { $: 'r', i }; }
    if (ArrayBuffer.isView(v)) return { $: 't', i: put(v) };
    if (v instanceof Map) { const K = [...v.keys()], V = [...v.values()]; return { $: 'm', k: emit(K, path + '〔键〕', true), v: emit(V, path + '〔值〕', true) }; }
    if (v instanceof Set) return { $: 's', v: emit([...v], path + '〔集〕', true) };
    if (Array.isArray(v)) { if (allNum(v)) return { $: 'a', i: put(tight(v)) }; const o = new Array(v.length); for (let i = 0; i < v.length; i++) o[i] = emit(v[i], path + '[' + i + ']'); return o; }
    const p = Object.getPrototypeOf(v); if (p !== Object.prototype && p !== null) throw new Error('存不了这种物件 ' + (v.constructor && v.constructor.name) + '：' + path);
    const o = {}; for (const k of Object.keys(v)) { if (k === '$') throw new Error('名字不能叫 $：' + path); o[k] = emit(v[k], path + '.' + k); } return o;
  };
  const r = emit(root, '', true); return { json: JSON.stringify({ s: S, r }), arrs };
}
// 数字拆成一层层的 byte（同一位的放一起），再存「跟前面第 k 个差多少」：压缩得小很多。how＝k（0＝不减）
export function shred(a, k) {
  const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength), w = a.BYTES_PER_ELEMENT, n = a.length, o = new Uint8Array(b.length);
  for (let p = 0; p < w; p++) { const q = p * n; for (let i = 0; i < n; i++) o[q + i] = k && i >= k ? b[i * w + p] - b[(i - k) * w + p] : b[i * w + p]; } return o;
}

// ---------- 读 ----------
function unshred(src, off, T, n, k) {
  const w = T.BYTES_PER_ELEMENT, a = new T(n), b = new Uint8Array(a.buffer);
  for (let p = 0; p < w; p++) { const q = off + p * n; if (!k) for (let i = 0, j = p; i < n; i++, j += w) b[j] = src[q + i]; else { const m = Math.min(k, n); for (let i = 0, j = p; i < m; i++, j += w) b[j] = src[q + i]; const back = k * w; for (let i = m, j = p + m * w; i < n; i++, j += w) b[j] = src[q + i] + b[j - back]; } }
  return a;
}
export function unpack({ json, arrs }) {
  const { s, r } = JSON.parse(json), num = (v) => (v === '-0' ? -0 : Number(v)), leaf = (v) => (v.$ === 'a' ? Array.from(arrs[v.i]) : v.$ === 't' ? arrs[v.i] : undefined);
  const made = s.map((v) => (Array.isArray(v) || v.$ === undefined ? v : v.$ === 'm' ? new Map() : v.$ === 's' ? new Set() : leaf(v)));   // 先把壳做好（两个物件互相指也不怕），再填里面
  const fill = (v) => { if (Array.isArray(v)) for (let i = 0; i < v.length; i++) { const q = v[i]; if (q !== null && typeof q === 'object') v[i] = fix(q); } else for (const k in v) { const q = v[k]; if (q !== null && typeof q === 'object') v[k] = fix(q); } return v; };
  const mapOf = (v, m) => { const K = fix(v.k), V = fix(v.v); for (let i = 0; i < K.length; i++) m.set(K[i], V[i]); return m; }, setOf = (v, m) => { for (const q of fix(v.v)) m.add(q); return m; };
  const fix = (v) => { if (Array.isArray(v) || v.$ === undefined) return fill(v); switch (v.$) { case 'r': return made[v.i]; case 'u': return undefined; case 'n': return num(v.v); case 'm': return mapOf(v, new Map()); case 's': return setOf(v, new Set()); default: return leaf(v); } };
  s.forEach((v, i) => { if (Array.isArray(v) || v.$ === undefined) fill(v); else if (v.$ === 'm') mapOf(v, made[i]); else if (v.$ === 's') setOf(v, made[i]); });
  return r !== null && typeof r === 'object' ? fix(r) : r;
}

// ---------- 指纹：几个程式档的内容（换行符号不算：Windows 和网站上的可能不一样）----------
export function printOf(h, u8) { let a = h[0], b = h[1]; for (let i = 0; i < u8.length; i++) { const c = u8[i]; if (c === 13) continue; a = Math.imul(a ^ c, 16777619); b = Math.imul(b ^ c, 2246822519) + 1 | 0; } h[0] = a; h[1] = b; return h; }
export const PRINT0 = () => [-2128831035, 24036583], printText = (h) => (h[0] >>> 0).toString(16).padStart(8, '0') + (h[1] >>> 0).toString(16).padStart(8, '0');

// ---------- 档案：gzip 包着 [表头长度 4 bytes][表头 JSON][一串串 byte]；表头 { v, id, src, print, n 第几份, of 一共几份, keys: [[名字, json, [[格式, 几个, 减第几个], …]], …] } ----------
export function encodeFile(head, arrs) {   // arrs＝[[typed array, k], …] 照 keys 的先后
  const h = new TextEncoder().encode(JSON.stringify(head)), P = arrs.map(([a, k]) => shred(a, k)), L = P.reduce((s, p) => s + p.length, 0), r = new Uint8Array(4 + h.length + L); new DataView(r.buffer).setUint32(0, h.length, true); r.set(h, 4); let o = 4 + h.length; for (const p of P) { r.set(p, o); o += p.length; } return r;
}
const gunzip = async (r) => new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
async function readBin(base, x) { const r = await floorFetch(new URL('./data/bake_' + x + '.bin', base).href); if (!r.ok || !r.body) throw new Error('没有存档 ' + x); const u = await gunzip(r), hl = new DataView(u.buffer).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(u.subarray(4, 4 + hl))); return { u, H, o: 4 + hl }; }
const splitBin = ({ u, H, o }) => { let p = o; return H.keys.map(([, , L]) => L.map(([t, n, k]) => { const a = unshred(u, p, TY[t], n, k); p += n * a.BYTES_PER_ELEMENT; return a; })); };
// 只读一个档、不核对指纹（geow.js 那几条线用：主程式会看 id 是不是同一次存的）→ { H 表头, arrs: 每个名字的那几串数字 }
export async function fetchBake(base, x) { const q = await readBin(base, x); return { H: q.H, arrs: splitBin(q) }; }
async function loadAll(base) {   // → { keys: [[名字, json, [typed array…]], …], id } 或 { why }
  if (typeof DecompressionStream === 'undefined') return { why: '浏览器太旧' };
  const one = (n) => readBin(base, 'abcdefgh'[n]);
  try {
    const A = await one(0); if (A.H.v !== 1) return { why: '存档版本不对' };
    const rest = Promise.all(Array.from({ length: A.H.of - 1 }, (_, i) => one(i + 1))), h = PRINT0();
    const S = await Promise.all(A.H.src.map(async (f) => { const r = await fetch(new URL('./' + f, base).href); if (!r.ok) throw new Error('读不到 ' + f); return new Uint8Array(await r.arrayBuffer()); })); for (const u of S) printOf(h, u);
    if (printText(h) !== A.H.print) return { why: '程式改过了，存档是旧的（要重新存一次）' };
    const keys = [], F = [A, ...(await rest)]; for (const q of F) { if (q.H.id !== A.H.id) return { why: '几份存档不是同一次存的' }; const X = splitBin(q); q.H.keys.forEach(([name, json], i) => keys.push([name, json, X[i]])); }
    return { keys, id: A.H.id };
  } catch (e) { return { why: String((e && e.message) || e) }; }
}
// 这个档自己被当成另外一条线打开的时候
if (typeof document === 'undefined' && typeof WorkerGlobalScope !== 'undefined' && self.location.pathname.endsWith('/bake.js')) loadAll(import.meta.url).then((r) => { const T = []; if (r.keys) for (const [, , L] of r.keys) for (const a of L) if (a.byteLength && !T.includes(a.buffer)) T.push(a.buffer); self.postMessage(r, T); self.close(); });

// ---------- 主程式用 ----------
export function openBake({ live = false, rec = false, wait = 45000 } = {}) {   // wait：網路慢也等它下載完（現場重算要更久）；讀不到會馬上知道，不會乾等
  const M = new Map(), REC = rec ? new Map() : null, st = { on: false, why: live ? '指定现场算' : '', used: [], ms: 0, at: 0 };
  const src = live || rec ? Promise.resolve({ why: st.why }) : (typeof window !== 'undefined' && window.__bake) || (typeof Worker === 'undefined' ? loadAll(import.meta.url) : new Promise((ok) => { try { const w = hear(new Worker(new URL('./bake.js', import.meta.url), { type: 'module' })); w.onmessage = (e) => { if (!e.data.f61) ok(e.data); }; w.onerror = () => ok({ why: '另外那条线开不起来' }); } catch (e) { ok({ why: String(e.message) }); } }));
  const B = {
    ready: Promise.race([src, new Promise((ok) => setTimeout(() => ok({ why: '等太久' }), wait))]).then((r) => { st.at = Math.round(performance.now()); if (r.keys) { for (const [n, json, arrs] of r.keys) M.set(n, { json, arrs }); st.on = true; st.id = r.id; } else { st.why = r.why; if (!live && !rec && r.why) console.warn('没用到先算好的存档，照旧现场算：' + r.why); } return st.on; }),
    get(name) { const q = M.get(name); if (!q) return undefined; const t = performance.now(), v = unpack(q); M.delete(name); st.used.push(name); st.ms += performance.now() - t; return v; },   // 只能拿一次（拿走就是你的，可以改）
    has: (name) => M.has(name), id: () => st.id,   // id＝这份存档的指纹
    put(name, fn) { if (REC) REC.set(name, pack(fn())); },
    do(name, fn) { const v = B.get(name); if (v !== undefined) return v; const r = fn(); if (REC) REC.set(name, pack(r)); return r; },
    rec: REC, probe: () => ({ ...st, ms: Math.round(st.ms), left: [...M.keys()] }),
  };
  return B;
}
