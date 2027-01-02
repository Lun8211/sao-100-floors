// 8.6 km 圓盤的高度場：地形網格、水面、植被與角色站立共用同一份資料。無 THREE 依賴，可在 Node 測試。
// 核心峽谷（半徑 338 m 內）仍由 world-assets.js 的公式負責，這裡只回答外圈。
// ai_assisted: true · human_reviewed: true
import { readBytes } from './files.js';
import { shapeLand } from './earthworks.js';
import { clearRubble, despike } from './despike.js';
export const DISC_R = 4300, FIELD_N = 2048, CELL = (2 * DISC_R) / FIELD_N, CORE_R = 338;
const N = FIELD_N, CS = 4, EMPTY = -2147483648;
function nextPow2(v) { let n = 16; while (n < v) n <<= 1; return n; }
function createSpatialHash(stride, DataCtor = Float32Array) {
  return {
    stride, DataCtor, data: new DataCtor(256 * stride), count: 0,
    stKeys: new Int32Array(1024), stIds: new Uint32Array(1024), stCount: 0,
    sealed: false, htKey: null, htOff: null, htLen: null, csrIds: null, htMask: 0,
    cellCount: 0, refCount: 0
  };
}
function unsealHash(g) {
  if (!g.sealed) return;
  const n = g.refCount, cap = Math.max(1024, n + (n >> 1) + 64);
  const stKeys = new Int32Array(cap), stIds = new Uint32Array(cap);
  let w = 0;
  if (g.htKey && n > 0) {
    const htKey = g.htKey, htOff = g.htOff, htLen = g.htLen, csrIds = g.csrIds;
    for (let s = 0; s < htKey.length; s++) {
      const k = htKey[s]; if (k === EMPTY) continue;
      const off = htOff[s], end = off + htLen[s];
      for (let p = off; p < end; p++) { stKeys[w] = k; stIds[w] = csrIds[p]; w++; }
    }
  }
  g.stKeys = stKeys; g.stIds = stIds; g.stCount = w;
  g.htKey = g.htOff = g.htLen = g.csrIds = null; g.htMask = 0; g.sealed = false;
}
function growData(g) {
  const next = new g.DataCtor(Math.max(256, g.count * 2) * g.stride);
  next.set(g.data.subarray(0, g.count * g.stride));
  g.data = next;
}
function stagePair(g, k, id) {
  if (k === EMPTY) return;
  if (g.stCount >= g.stKeys.length) {
    const cap = g.stKeys.length * 2, nk = new Int32Array(cap), ni = new Uint32Array(cap);
    nk.set(g.stKeys); ni.set(g.stIds); g.stKeys = nk; g.stIds = ni;
  }
  const idx = g.stCount++; g.stKeys[idx] = k; g.stIds[idx] = id;
}
function sealHash(g) {
  if (g.sealed) return;
  const n = g.stCount;
  if (n === 0) {
    g.htKey = new Int32Array(1); g.htKey[0] = EMPTY;
    g.htOff = new Uint32Array(1); g.htLen = new Uint32Array(1); g.csrIds = new Uint32Array(0);
    g.htMask = 0; g.cellCount = 0; g.refCount = 0;
    g.stKeys = null; g.stIds = null; g.stCount = 0; g.sealed = true;
    return;
  }
  const stKeys = g.stKeys, stIds = g.stIds;
  let cap = nextPow2(Math.max(16, (n >> 1) + 16)), mask = cap - 1;
  let htKey = new Int32Array(cap).fill(EMPTY), htLen = new Uint32Array(cap), unique = 0;
  for (let i = 0; i < n; i++) {
    const k = stKeys[i];
    if (unique * 2 >= cap) {
      const oldKey = htKey, oldLen = htLen;
      cap <<= 1; mask = cap - 1;
      htKey = new Int32Array(cap).fill(EMPTY); htLen = new Uint32Array(cap);
      for (let j = 0; j < oldKey.length; j++) {
        const ok = oldKey[j]; if (ok === EMPTY) continue;
        let s = (Math.imul(ok, 2654435761) >>> 0) & mask;
        while (htKey[s] !== EMPTY) s = (s + 1) & mask;
        htKey[s] = ok; htLen[s] = oldLen[j];
      }
    }
    let s = (Math.imul(k, 2654435761) >>> 0) & mask;
    while (true) {
      const hk = htKey[s];
      if (hk === k) { htLen[s]++; break; }
      if (hk === EMPTY) { htKey[s] = k; htLen[s] = 1; unique++; break; }
      s = (s + 1) & mask;
    }
  }
  const finalCap = nextPow2(Math.max(16, unique * 2));
  if (finalCap < cap) {
    const oldKey = htKey, oldLen = htLen;
    cap = finalCap; mask = cap - 1;
    htKey = new Int32Array(cap).fill(EMPTY); htLen = new Uint32Array(cap);
    for (let j = 0; j < oldKey.length; j++) {
      const ok = oldKey[j]; if (ok === EMPTY) continue;
      let s = (Math.imul(ok, 2654435761) >>> 0) & mask;
      while (htKey[s] !== EMPTY) s = (s + 1) & mask;
      htKey[s] = ok; htLen[s] = oldLen[j];
    }
  }
  const htOff = new Uint32Array(cap);
  let off = 0;
  for (let s = 0; s < cap; s++) if (htKey[s] !== EMPTY) { htOff[s] = off; off += htLen[s]; }
  const csrIds = new Uint32Array(off), cur = new Uint32Array(htOff);
  for (let i = 0; i < n; i++) {
    const k = stKeys[i];
    let s = (Math.imul(k, 2654435761) >>> 0) & mask;
    while (htKey[s] !== k) s = (s + 1) & mask;
    csrIds[cur[s]++] = stIds[i];
  }
  const need = g.count * g.stride;
  if (g.data.length > need) g.data = g.data.slice(0, need);
  g.htKey = htKey; g.htOff = htOff; g.htLen = htLen; g.csrIds = csrIds;
  g.htMask = mask; g.cellCount = unique; g.refCount = off;
  g.stKeys = null; g.stIds = null; g.stCount = 0; g.sealed = true;
}
function lookupSlot(g, k) {
  if (g.refCount === 0 || k === EMPTY) return -1;
  const htKey = g.htKey, mask = g.htMask;
  let s = (Math.imul(k, 2654435761) >>> 0) & mask;
  while (true) {
    const hk = htKey[s];
    if (hk === k) return s;
    if (hk === EMPTY) return -1;
    s = (s + 1) & mask;
  }
}
const _triGrid = createSpatialHash(10, Float64Array), _colGrid = createSpatialHash(7);
/** 單一障礙的檢視：直接讀寫 CSR 內的資料，供聲音遮擋與可破壞的箱桶使用 */
class ColliderView {
  get tone() { return acousticTags.get(this.o); }
  constructor(id) { this.o = id * 7; }
  get x() { return _colGrid.data[this.o]; } get z() { return _colGrid.data[this.o + 1]; } get r() { return _colGrid.data[this.o + 4]; }
  get x2() { const v = _colGrid.data[this.o + 2]; return v === v ? v : undefined; } get z2() { return this.x2 === undefined ? undefined : _colGrid.data[this.o + 3]; }
  get y0() { return _colGrid.data[this.o + 5]; } set y0(v) { _colGrid.data[this.o + 5] = v; }
  get y1() { return _colGrid.data[this.o + 6]; } set y1(v) { _colGrid.data[this.o + 6] = v; }
}
const acousticTags = new Map();
const _views = [];
/** 沿用原本 Map 的 get／clear 介面，鍵為 4 m 網格編號 */
const colliderCells = {
  get(k) { const g = _colGrid; if (!g.sealed) { sealHash(g); _syncFieldStats(); } const s = lookupSlot(g, k); if (s < 0) return undefined; const out = []; for (let n = g.htOff[s], e = n + g.htLen[s]; n < e; n++) { const id = g.csrIds[n]; out.push(_views[id] ??= new ColliderView(id)); } return out; },
  clear() { acousticTags.clear(); Object.assign(_colGrid, createSpatialHash(7)); _views.length = 0; _syncFieldStats(); },
};
export const field = {
  ready: false, H: null, C: null, meta: null, tris: new Map(), cols: colliderCells,
  triCount: 0, colCount: 0, triCellCount: 0, triRefCount: 0, colCellCount: 0, colRefCount: 0,
  sealed: false, deck: null
};
function _syncFieldStats() {
  field.triCount = _triGrid.count; field.colCount = _colGrid.count;
  field.triCellCount = _triGrid.cellCount; field.triRefCount = _triGrid.refCount;
  field.colCellCount = _colGrid.cellCount; field.colRefCount = _colGrid.refCount;
  field.sealed = _triGrid.sealed && _colGrid.sealed;
}
/** 封裝空間雜湊表為連續 TypedArray CSR（免除數萬筆 JS 物件與 Map 桶），亦可於首次查詢時自動封裝 */
export function sealField() { sealHash(_triGrid); sealHash(_colGrid); _syncFieldStats(); return field; }
async function inflate(buf) { return new Uint8Array(await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); }
export const gunzip = async (url) => inflate(await readBytes(url));
/** 位元組平面＋二維差分還原 */
export function decodeHeight(b) {
  const n = N * N, H = new Float32Array(n), prev = new Uint16Array(N), cur = new Uint16Array(N);
  for (let j = 0, k = 0; j < N; j++) { let l = 0, pl = 0; for (let i = 0; i < N; i++, k++) { const v = ((b[k] | (b[k + n] << 8)) + l + prev[i] - pl) & 65535; pl = prev[i]; cur[i] = l = v; H[k] = v / 32 - 16; } prev.set(cur); }
  return H;
}
export function decodeControl(b) { const n = N * N, C = new Uint8Array(n * 4); for (let c = 0; c < 4; c++) { let k = c * n; for (let j = 0; j < N; j++) { let v = 0; for (let i = 0; i < N; i++, k++) { v = (v + b[k]) & 255; C[(j * N + i) * 4 + c] = v; } } } return C; }
/** 只載入資料；整個外圈備妥後才由 DiscWorld 把 field.ready 設為 true */
export async function loadField(base) {
  const json = async (f) => { const r = await fetch(new URL(f, base)); if (!r.ok) throw new Error(`${f} ${r.status}`); return r.json(); };
  const [h, c, meta, plan] = await Promise.all([gunzip(new URL('height.bin', base)), gunzip(new URL('control.bin', base)), json('meta.json'), json('earthworks.json')]);
  field.H = decodeHeight(h); field.C = decodeControl(c); field.meta = meta;
  supportPaving(field.H, meta.scenes);
  for (const r of RIM_ROADS) stampRoad(...r);
  shapeLand(field, plan); // 步道、地基與海岸坡道
  clearRubble(field.H, Object.values(meta.scenes));
  despike(field.H);
  return field;
}

// 岩壁底面在離線切地形時也會挖掉鋪面下的土。只補實地石鋪面的地基，
// 保留碼頭下的水路、跨谷棧道與鹽池。先補高度再產生 GPU 地形、法線與碰撞。
export function supportPaving(H, scenes) {
  const margin = CELL * Math.SQRT2;
  function bed([cx, y, cz, yaw], bounds, surface, levelStreet = false) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const index = x => Math.floor((x + DISC_R) / CELL);
    for (let j = index(cz - 85); j <= index(cz + 85); j++) {
      for (let i = index(cx - 85); i <= index(cx + 85); i++) {
        const dx = (i + 0.5) * CELL - DISC_R - cx, dz = (j + 0.5) * CELL - DISC_R - cz;
        const x = dx * c - dz * s, z = dx * s + dz * c;
        // 多覆蓋一格對角線，旋轉後的邊緣仍由四個實心採樣點支撐。
        const d = bounds(x, z) - margin;
        if (d > CELL * 2) continue;
        const k = j * N + i, t = Math.max(0, d / (2 * CELL));
        const target = surface(x, z, y);
        // 上街尾端的山脊也會穿出鋪石，只在街道範圍內整平。窟市保留外圍岩壁。
        const delta = levelStreet && z < -27 ? target - H[k] : Math.max(0, target - H[k]);
        H[k] += delta * (1 - t * t * (3 - 2 * t));
      }
    }
  }
  // 布萊恩港下層廣場及上層街道，留出兩者間的樓梯。
  bed(scenes.plaza, (x, z) => Math.max(-40 - x, x - 30, -20 - z, z - 36), (_, __, y) => y - 0.21);
  bed(scenes.plaza, (x, z) => Math.max(-8 - x, x - 9, -68 - z, z + 23.6), (_, z) =>
    Math.min(38.4, 36.98 + (-z - 23.6) * 1.42 / 44.4, 32 + Math.max(0, -z - 23.5) * 0.85) - 0.21, true);
  // 錨石站入口往西南延伸，沿斜邊收窄，避開洞口海岸。
  bed(scenes.cave, (x, z) => Math.max(-32 - z, z - 38, x - 23, -20 - x - 0.52 * (z + 32)),
    (_, __, y) => y - 0.18);
}

// 上街石階由斜面承托，離線抽出的踏步立面不能再被當成橫牆。
// 只辨識廣場這段六公尺寬的梯道，保留側牆、柱子、其他高度與場景手工碰撞。
export function isPlazaRiser([x, , z, yaw], segment) {
  if (segment.length !== 7) return false;
  const [ax, az, bx, bz, radius, bottom, top] = segment;
  if (radius > 0.13 || bottom < 32 || top > 37 || Math.abs(ax - x) > 25 || Math.abs(az - z) > 25) return false;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const onStair = (px, pz, width) => {
    const u = (px - x) * c - (pz - z) * s - 1.6, v = (px - x) * s + (pz - z) * c + 15.6;
    const across = u * Math.cos(0.04) + v * Math.sin(0.04);
    const run = u * Math.sin(0.04) - v * Math.cos(0.04);
    return Math.abs(across) <= width && run >= 0 && run <= 8.2;
  };
  // 跨過踏步的線段端點可能伸入兩側石欄，中點仍須落在踏面內。
  return onStair(ax, az, 3.3) && onStair(bx, bz, 3.3) && onStair((ax + bx) / 2, (az + bz) / 2, 2.8);
}
/** 核心區聯外道路跨過接縫的兩小段（對應 world-gorge.js 的 TOWN_ROADS） */
const RIM_ROADS = [[-330, -36, -372, -40], [330, 46, 352, 56], [352, 56, 372, 60]];
function stampRoad(ax, az, bx, bz) {
  const g = (v) => (v + DISC_R) / CELL - 0.5, dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
  for (let j = Math.floor(g(Math.min(az, bz)) - 2); j <= g(Math.max(az, bz)) + 2; j++) for (let i = Math.floor(g(Math.min(ax, bx)) - 2); i <= g(Math.max(ax, bx)) + 2; i++) {
    const x = (i + 0.5) * CELL - DISC_R - ax, z = (j + 0.5) * CELL - DISC_R - az, t = Math.max(0, Math.min(1, (x * dx + z * dz) / l2)), k = (j * N + i) * 4;
    field.C[k] = Math.max(field.C[k], 255 * Math.max(0, Math.min(1, 1.45 - Math.hypot(x - dx * t, z - dz * t) / 3.4)));
  }
}
/** 地表高度（雙線性，與地形網格同源） */
export function fieldHeight(x, z) {
  const u = Math.min(N - 1.001, Math.max(0, (x + DISC_R) / CELL - 0.5)), v = Math.min(N - 1.001, Math.max(0, (z + DISC_R) / CELL - 0.5)), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * N + i, H = field.H;
  return (H[k] * (1 - a) + H[k + 1] * a) * (1 - b) + (H[k + N] * (1 - a) + H[k + N + 1] * a) * b;
}
/** 0 道路、1 田地、2 森林、3 石楠（0..1） */
export function fieldControl(x, z, c) { const i = Math.min(N - 1, Math.max(0, ((x + DISC_R) / CELL) | 0)), j = Math.min(N - 1, Math.max(0, ((z + DISC_R) / CELL) | 0)); return field.C[(j * N + i) * 4 + c] / 255; }
export function fieldSlope(x, z, e = 2) { return Math.hypot(fieldHeight(x + e, z) - fieldHeight(x - e, z), fieldHeight(x, z + e) - fieldHeight(x, z - e)) / (2 * e); }
export const outside = (x, z) => field.ready && x * x + z * z > CORE_R * CORE_R;
/** 可行走平台：三角形放進 4 m 網格（平攤 Float32Array + CSR 空間雜湊） */
export function addWalkTriangle(a, b, c, kind = 0) {
  const ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]); if (Math.abs(ny) < 1e-5) return;
  const g = _triGrid;
  if (g.sealed) unsealHash(g);
  const id = g.count, o = id * 10;
  if (o + 10 > g.data.length) growData(g);
  const d = g.data;
  d[o] = a[0]; d[o + 1] = a[1]; d[o + 2] = a[2];
  d[o + 3] = b[0]; d[o + 4] = b[1]; d[o + 5] = b[2];
  d[o + 6] = c[0]; d[o + 7] = c[1]; d[o + 8] = c[2]; d[o + 9] = kind;
  g.count = id + 1;
  const x0 = Math.floor(Math.min(a[0], b[0], c[0]) / CS), x1 = Math.floor(Math.max(a[0], b[0], c[0]) / CS);
  const z0 = Math.floor(Math.min(a[2], b[2], c[2]) / CS), z1 = Math.floor(Math.max(a[2], b[2], c[2]) / CS);
  for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) stagePair(g, i * 8192 + j, id);
  field.triCount = g.count; field.sealed = false;
}
export const hit = { y: -1e9, kind: 0 };
/** 腳下（不高於 y + step）最高的平台；沒有則回傳 -Infinity */
export function deckAt(x, z, y = 1e9, step = 0.62) {
  hit.y = -Infinity;
  if (!Number.isFinite(x) || !Number.isFinite(z)) return hit.y;
  const g = _triGrid;
  if (!g.sealed) { sealHash(g); _syncFieldStats(); }
  const s = lookupSlot(g, Math.floor(x / CS) * 8192 + Math.floor(z / CS));
  if (s < 0) return hit.y;
  const data = g.data, csrIds = g.csrIds, start = g.htOff[s], end = start + g.htLen[s], top = y + step;
  for (let n = start; n < end; n++) {
    const o = csrIds[n] * 10, x0 = data[o], z0 = data[o + 2], ux = data[o + 3] - x0, uz = data[o + 5] - z0, vx = data[o + 6] - x0, vz = data[o + 8] - z0;
    const d = ux * vz - uz * vx, px = x - x0, pz = z - z0, a = (px * vz - pz * vx) / d, b = (ux * pz - uz * px) / d;
    if (a < -0.002 || b < -0.002 || a + b > 1.002) continue;
    const h = data[o + 1] + a * (data[o + 4] - data[o + 1]) + b * (data[o + 7] - data[o + 1]);
    if (h <= top && h > hit.y) { hit.y = h; hit.kind = data[o + 9]; }
  }
  return hit.y;
}
export function walkHeight(x, z, y) { return Math.max(fieldHeight(x, z), deckAt(x, z, y === undefined ? 1e9 : y)); }
/** 圓柱或線段障礙，放進 4 m 網格（平攤 Float32Array + CSR 空間雜湊） */
export function addCollider(c) {
  const hasSeg = c.x2 !== undefined;
  const x2 = hasSeg ? c.x2 : c.x, z2 = hasSeg ? c.z2 : c.z;
  const p = c.r + 0.6, ax = Math.min(c.x, x2) - p, bx = Math.max(c.x, x2) + p, az = Math.min(c.z, z2) - p, bz = Math.max(c.z, z2) + p;
  if (!Number.isFinite(ax) || !Number.isFinite(bx) || !Number.isFinite(az) || !Number.isFinite(bz)) return;
  const g = _colGrid;
  if (g.sealed) unsealHash(g);
  const id = g.count, o = id * 7;
  if(c.tone) acousticTags.set(o,c.tone);
  if (o + 7 > g.data.length) growData(g);
  const d = g.data;
  d[o] = c.x; d[o + 1] = c.z; d[o + 2] = hasSeg ? c.x2 : NaN; d[o + 3] = hasSeg ? c.z2 : 0;
  d[o + 4] = c.r; d[o + 5] = c.y0 === undefined ? -Infinity : c.y0; d[o + 6] = c.y1 === undefined ? Infinity : c.y1;
  g.count = id + 1;
  const i0 = Math.floor(ax / CS), i1 = Math.floor(bx / CS), j0 = Math.floor(az / CS), j1 = Math.floor(bz / CS);
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) stagePair(g, i * 8192 + j, id);
  field.colCount = g.count; field.sealed = false;
}
export function collidersNear(x,z,r) {
  const result = new Set();
  for (let i=Math.floor((x-r)/CS); i<=Math.floor((x+r)/CS); i++) {
    for (let j=Math.floor((z-r)/CS); j<=Math.floor((z+r)/CS); j++) {
      const list = field.cols.get(i*8192+j);
      if (list) for (const c of list) result.add(c);
    }
  }
  return result;
}

/** 將半徑 rad 的角色推出障礙；out＝[x, z]，回傳是否碰到 */
export function pushOut(x, z, y, rad, out, h = 1.6) {
  if (!Number.isFinite(x) || !Number.isFinite(z)) { out[0] = x; out[1] = z; return false; }
  let hitAny = false;
  const g = _colGrid;
  if (!g.sealed) { sealHash(g); _syncFieldStats(); }
  if (g.refCount > 0) {
    const data = g.data, csrIds = g.csrIds, htOff = g.htOff, htLen = g.htLen;
    for (let pass = 0; pass < 2; pass++) {
      const s = lookupSlot(g, Math.floor(x / CS) * 8192 + Math.floor(z / CS));
      if (s < 0) break;
      const start = htOff[s], end = start + htLen[s];
      let moved = false;
      for (let n = start; n < end; n++) {
        const o = csrIds[n] * 7;
        if (y + h < data[o + 5] || y + 0.45 > data[o + 6]) continue;
        let px = data[o], pz = data[o + 1];
        const x2 = data[o + 2];
        if (x2 === x2) {
          const ux = x2 - px, uz = data[o + 3] - pz, L = ux * ux + uz * uz;
          const t = L ? Math.max(0, Math.min(1, ((x - px) * ux + (z - pz) * uz) / L)) : 0;
          px += ux * t; pz += uz * t;
        }
        const dx = x - px, dz = z - pz, r = data[o + 4] + rad, d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        const d = Math.sqrt(d2) || 1e-4;
        x = px + (dx / d) * r; z = pz + (dz / d) * r;
        moved = hitAny = true;
      }
      if (!moved) break;
    }
  }
  out[0] = x; out[1] = z; return hitAny;
}
/** 從高平台往外跳：前方 1～3 公尺都沒有落腳處就擋下，否則會掉進建物底下 */
function leavesDeck(fx, fz, tx, tz, y) {
  const base = deckAt(fx, fz, y); if (base < fieldHeight(fx, fz) + 0.4 || base < y - 1.6) return false; const l = Math.hypot(tx - fx, tz - fz), ux = (tx - fx) / l, uz = (tz - fz) / l;
  for (let s = 1; s <= 3; s += 0.5) {
    const ax = tx + ux * s, az = tz + uz * s, h = walkHeight(ax, az, y); if (base - h <= 2.2) return false;
    if (base - h <= 3.6 && h > fieldHeight(ax, az) + 0.4 && Math.abs(walkHeight(ax + ux * 0.5, az + uz * 0.5, y) - h) < 0.3) return false; // 下一層平台
  }
  return true;
}
/** 外圈的行進阻擋：平台邊緣不掉落、陡坡不攀爬 */
export function blocked(fx, fz, tx, tz, y, airborne) {
  if (tx * tx + tz * tz > (DISC_R - 26) ** 2) return true; const l = Math.hypot(tx - fx, tz - fz); if (l < 1e-4) return false; const g = fieldHeight(tx, tz), d = deckAt(tx, tz, y), to = Math.max(g, d), from = walkHeight(fx, fz, y);
  if (d > g - 0.25 && d > y - 1.2) return to - y > 0.95 && !airborne; if (to > y + 1.1) return true; if (airborne) return leavesDeck(fx, fz, tx, tz, y); if (from - to > 2.2 && deckAt(fx, fz, y) > fieldHeight(fx, fz) + 0.4) return true;
  const s1 = fieldSlope(tx, tz, 1.1); return s1 > 1.05 && s1 >= fieldSlope(fx, fz, 1.1) - 0.04;
}
const near = (s, x, z) => (x - s.x) ** 2 + (z - s.z) ** 2;
/** 所在地點：場景優先，其次為 meta.sites */
export function siteAt(x, z, pad = 24) { let best = null, bd = 1e12; for (const k in field.meta.sites) { const s = field.meta.sites[k], d = near(s, x, z), r = s.r + pad; if (d < r * r && d < bd) { bd = d; best = k; } } return best; }
