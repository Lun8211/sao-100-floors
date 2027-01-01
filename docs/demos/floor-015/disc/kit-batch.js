// 大量靜態物件的批次繪製：同一份幾何、同一個材質，以 multi-draw 一次送出。自行做網格剔除、細節等級與陰影清單。
// ai_assisted: true · human_reviewed: true
import { KIT_INDEX as L } from './kit-layers.js';
import { deepenPan } from './salt-terrace.js';
import { standardsPack } from './standards.js';
import { trimQuay, isQuay } from './market-stairs.js';
import { fittings } from './harbor-fittings.js';
import { LITE } from '../phone-lite.js';
import * as THREE from 'three';
import { loadPacks } from './pack.js';
import { stripCrown } from './crowns.js';
import { THIN_PROPS } from '../sight.js';
import { snuffCones } from './fixtures.js';
import { chartFlows, poolContacts } from './brine.js';
import { stoneRanges, emitStoneRanges } from './stone-ranges.js';
const MAXD = 8192;

// The shipwright's awning already carries UVs measured along each bent spar.
// Reuse the unwrap at the timber layer's two-metre scale on the batch copy.
// Keep the pack intact for context recovery and skip painted or lit surfaces.
function dressHull(m, start, P, U, K) {
  for (let i=start;i<start+m.nv;i++) {
    const k=i*4;
    if (K[k]!==L.plain || K[k+3] || m.off[2]+P[k+2]*m.sc/65535<8) continue;
    K[k]=L.wood_weathered;
    U[2*i]=Math.round((U[2*i]+32768)/2);
  }
}
/** 幾何庫：多個 pack 併成一份 BufferGeometry。models：label → { cls: { off, sc, lods:[{start,count}|null], c:[x,y,z], r } } */
export class KitLibrary {
  constructor(packs) {
    this.urls = packs.map((p) => p.url);
    if (packs.some(p=>p.items.some(m=>m.label==='lamp_post'))) packs = [...packs,standardsPack()];
    let nv = 0, ni = 0; for (const p of packs) { nv += p.views[1].length / 4; ni += p.views[5].length; }
    // 額外頂點放在所有封包之後，索引則緊接各自的 LOD，保留一次繪製。
    this.outlets=[];
    const details = new Map();
    let tail = nv;
    for (const p of packs) for (const m of p.items) {
      const part = fittings(m, LITE, p.views);
      if (!part) continue;
      if (isQuay(m)) {
        const before = m.ni;
        trimQuay(m, p.views);
        ni -= before - m.ni;
      }
      details.set(m, part);
      nv += part.vertices.length;
      ni += part.indices.length;
    }
    const P = new Uint16Array(nv * 4), N = new Int8Array(nv * 4), U = new Uint16Array(nv * 2), C = new Uint8Array(nv * 4), K = new Uint8Array(nv * 4), thin = new Uint8Array(nv), I = new Uint32Array(ni); let v = 0, q = 0; this.models = new Map(); this.crowns = new Map();
    for (const p of packs) {
      P.set(p.views[0], v * 4); N.set(p.views[1], v * 4); U.set(p.views[2], v * 2); C.set(p.views[3], v * 4); K.set(p.views[4], v * 4);
      for (const m of p.items) {
        if (m.label==='pan_low' && m.cls==='kit') deepenPan(m,P,v+m.v0);
        if (m.label==='s_hullhouse') dressHull(m,v+m.v0,P,U,K);
        const a = v + m.v0, s = q, src = p.views[5], see = THIN_PROPS.has(m.label);
        for (let k = 0; k < m.ni; k++) { const w = I[q++] = src[m.i0 + k] + a; if (see) thin[w] = 1; } snuffCones(m.label, I, s, q, K); stripCrown(m, this.crowns, P, K, I, s, q);
        if (m.label==='saltworks' && m.cls.startsWith('waterfall')) {
          chartFlows(m,P,U,K,I,s,q,this.outlets);
        }
        const part = details.get(m);
        if (part) {
          for (const i of part.indices) I[q++] = tail + i;
          for (const pt of part.vertices) {
            P.set(pt.p, tail * 4);
            N.set(pt.normal, tail * 4);
            U.set([Math.round(32768 + pt.s * 1024), Math.round(32768 + pt.t * 1024)], tail * 2);
            C.set(pt.tint, tail * 4);
            K[tail * 4] = pt.layer;
            // Reserve the sub-threshold salt byte for the embroidered field.
            if (m.cls==='standard' && pt.layer===L.canvas) K[tail * 4+1] = 1;
            thin[tail++] = Number(see);
          }
        }
        let M = this.models.get(m.label); if (!M) this.models.set(m.label, M = {}); let G = M[m.cls]; if (!G) G = M[m.cls] = { off: m.off, sc: m.sc, lods: [null, null, null], ext: [0, 0, 0] }; G.lods[m.lod] = { start: s * 4, count: q - s }; for (let k = 0; k < 3; k++) G.ext[k] = Math.max(G.ext[k], m.ext[k] / 65535 * m.sc);
      }
      v += p.views[1].length / 4;
    }
    for (const M of this.models.values()) for (const G of Object.values(M)) { G.c = G.ext.map((e, k) => G.off[k] + e / 2); G.r = Math.hypot(...G.ext) / 2; }
    // 若大型場景區塊缺少 LOD1/LOD2（僅有 LOD0 > 3000 面），利用既有量化頂點緩衝自動合成精簡索引子段
    const extraI = [];
    const synthLod = (srcStart, srcCount, shift) => {
      const cellMap = new Map(), out = [];
      const base = srcStart >>> 2;
      const repOf = (w) => {
        const key = (P[w * 4] >> shift) + ((P[w * 4 + 1] >> shift) << 7) + ((P[w * 4 + 2] >> shift) << 14) + ((K[w * 4] & 63) << 21);
        let r = cellMap.get(key);
        if (r === undefined) { r = w; cellMap.set(key, r); }
        return r;
      };
      for (let t = 0; t + 2 < srcCount; t += 3) {
        const a = repOf(I[base + t]), b = repOf(I[base + t + 1]), c = repOf(I[base + t + 2]);
        if (a === b || b === c || c === a) continue;
        out.push(a, b, c);
      }
      return out;
    };
    let idxTail = ni;
    for (const M of this.models.values()) for (const G of Object.values(M)) {
      const l0 = G.lods[0];
      if (!l0 || l0.count <= 9000 || G.lods[1]) continue;
      const l1 = synthLod(l0.start, l0.count, 9);
      if (l1.length >= 300 && l1.length < l0.count * 0.75) {
        G.lods[1] = { start: idxTail * 4, count: l1.length };
        extraI.push(l1); idxTail += l1.length;
      }
      if (!G.lods[2]) {
        const l2 = synthLod(l0.start, l0.count, 10);
        const cap = (G.lods[1]?.count ?? l0.count) * 0.78;
        if (l2.length >= 150 && l2.length < cap) {
          G.lods[2] = { start: idxTail * 4, count: l2.length };
          extraI.push(l2); idxTail += l2.length;
        }
      }
    }
    if(this.outlets.length) this.outlets=poolContacts(this.outlets,this.models.get('saltworks'),P,I);
    let idxBuf = I;
    if (extraI.length) {
      idxBuf = new Uint32Array(idxTail); idxBuf.set(I, 0);
      let off = ni;
      for (const chunk of extraI) { idxBuf.set(chunk, off); off += chunk.length; }
    }
    const g = this.geometry = new THREE.BufferGeometry(), drop = function () { this.array = null; }; // 上傳後釋放 CPU 副本
    const at = (n, a, s, norm) => { const b = new THREE.BufferAttribute(a, s, norm); b.onUpload(drop); g.setAttribute(n, b); }; at('position', P, 4, true); at('normal', N, 4, true); at('uv', U, 2, true); at('aTint', C, 4, true); at('aKit', K, 4, false); at('thin', thin, 1, false); const ix = new THREE.BufferAttribute(idxBuf, 1); ix.onUpload(drop); g.setIndex(ix); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); this.vertices = nv; this.triangles = ni / 3;
  }
  /** 繪圖環境中斷後 GPU 緩衝會消失，而 CPU 副本已釋放：重新讀檔補回，補好前這個庫的批次不畫。 */
  watch(renderer) {
    if (this.unwatch) return;
    const el = renderer.domElement, on = () => this._reload();
    el.addEventListener('webglcontextrestored', on); this.unwatch = () => el.removeEventListener('webglcontextrestored', on);
  }
  async _reload() {
    const run = this.run = (this.run || 0) + 1; this.loading = true;
    try {
      const fresh = new KitLibrary(await loadPacks(this.urls)).geometry;
      if (run !== this.run) return;
      for (const [n, a] of Object.entries(this.geometry.attributes)) a.array = fresh.attributes[n].array;
      this.geometry.index.array = fresh.index.array; this.loading = false;
    } catch (err) { console.warn('[Floor015] 外圈模型重新載入失敗', err); }
  }
  dispose() { this.run = (this.run || 0) + 1; this.unwatch?.(); this.geometry.dispose(); }
}
const texSize = (n) => { let s = Math.ceil(Math.sqrt(n * 4) / 4) * 4; return Math.max(s, 4); };
const _m = new THREE.Matrix4(), _q = new THREE.Matrix4(), _v = new THREE.Vector3(), fr = new THREE.Frustum(), _pv = new THREE.Matrix4();
/** 介面與 BatchedMesh 相同的繪製物件；項目於建立時固定，matrix 可逐項更新（dynamic）。 */
// Houses are hollow. With back faces alone in the shadow map the sun shines through the near wall onto doors, reveals and the floor
// inside. Front faces cast as well, but from 0.45 m behind themselves, so that a coarse model never shades the fine wall in front of it.
// The top-down height map uses the same pass and must stay exact.
// Omit gl_FragDepth so hardware Early-Z / Hi-Z remains active on the shadow pass while RGBA depth packing keeps the front-face bias.
const shadowDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
shadowDepth.onBeforeCompile = (sh) => {
  sh.vertexShader = sh.vertexShader.replace('void main() {', 'varying float vSink;\nvoid main() {\n  vSink = abs((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).z) < 0.97 ? 0.225 * abs(projectionMatrix[2][2]) : 0.0;');
  sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'varying float vSink;\nvoid main() {').replace(/(float fragCoordZ = [^;]+;)/, '$1\n  if (gl_FrontFacing) fragCoordZ = clamp(fragCoordZ + vSink, 0.0, 1.0);');
};
export class KitBatch extends THREE.Mesh {
  /** items: [{ m: Matrix4|number[16], n: label, cls, ao, lamp }] */
  constructor(lib, material, items, { cell = 80, cast = true, minPx = 2.6, dynamic = false, name = 'disc-batch' } = {}) {
    super(lib.geometry, material); this.lib = lib; this.name = name; this.isBatchedMesh = true; if (material?.side === THREE.FrontSide && material.shadowSide === null && !dynamic) material.shadowSide = THREE.DoubleSide; if (material?.shadowSide === THREE.DoubleSide) this.customDepthMaterial = shadowDepth; this.depthFirst = false; this.frustumCulled = false; this.castShadow = cast; this.receiveShadow = true; this.matrixAutoUpdate = false; this.dynamic = dynamic; this.minPx = minPx; this.quality = 1; this.shadowR = 90; this.lodBias = 0.5; this._dirty = true; this._inited = false; this._shadowInited = false;
    const n = this.count = items.length, S = texSize(Math.max(1, n)), M = new Float32Array(S * S * 4), cs = Math.ceil(Math.sqrt(Math.max(1, n))), col = new Float32Array(cs * cs * 4);
    this._matricesTexture = new THREE.DataTexture(M, S, S, THREE.RGBAFormat, THREE.FloatType); this._colorsTexture = new THREE.DataTexture(col, cs, cs, THREE.RGBAFormat, THREE.FloatType); this._colorsTexture.colorSpace = THREE.ColorManagement.workingColorSpace;
    this.cx = new Float32Array(n); this.cy = new Float32Array(n); this.cz = new Float32Array(n); this.cr = new Float32Array(n); this.st = new Uint32Array(n * 3); this.ct = new Uint32Array(n * 3); this.plain = Uint8Array.from(items, (it) => it.n.startsWith('th_') ? 1 : 0); this.items = dynamic ? items : null; this.pre = dynamic ? new Array(n) : null;
    let capacity=n;
    if (!dynamic && /^disc-(cave|saltworks)-kit$/.test(name)) {
      const chunks=this.chunks=new Map(), transform=new THREE.Matrix4();
      for (let i=0;i<n;i++) {
        const it=items[i], G=lib.models.get(it.n)[it.cls];
        const cache=new Map();
        for(let l=0;l<3;l++) {
          const lod=G.lods[l] || G.lods[l-1] || G.lods[l+1] || G.lods[2] || G.lods[0];
          if(lod.count<1536) continue;
          if (!cache.has(lod)) {
            _m.fromArray(it.m.elements || it.m);
            transform.makeScale(G.sc,G.sc,G.sc).setPosition(...G.off).premultiply(_m);
            cache.set(lod,stoneRanges(lib.geometry,lod,transform));
          }
          chunks.set(i*3+l,cache.get(lod));
        }
        capacity+=Math.max(1,...Array.from(cache.values(),a=>a.length))-1;
      }
      // Fall back to whole meshes if the indirect list cannot hold all runs.
      if (capacity>MAXD) { this.chunks=null; capacity=n; }
    }
    const list = this._list(capacity), sh = this._list(n); this.lists = { main: list, shadow: sh }; this._multiDrawInstances = null; this._bind(list); const grid = new Map();
    for (let i = 0; i < n; i++) {
      const it = items[i], G = lib.models.get(it.n)[it.cls]; this._pre(G, i); _m.fromArray(it.m.elements || it.m); this._put(i, G, _m); col[i * 4] = it.ao ?? 1; col[i * 4 + 1] = it.lamp ?? 0; col[i * 4 + 2] = it.dye ?? 0; col[i * 4 + 3] = 1; for (let l = 0; l < 3; l++) { const L = G.lods[l] || G.lods[l - 1] || G.lods[l + 1] || G.lods[2] || G.lods[0]; this.st[i * 3 + l] = L.start; this.ct[i * 3 + l] = L.count; }
      const k = Math.floor(this.cx[i] / cell) * 4096 + Math.floor(this.cz[i] / cell); let c = grid.get(k); if (!c) grid.set(k, c = []); c.push(i);
    }
    this._matricesTexture.needsUpdate = this._colorsTexture.needsUpdate = true;
    this.cells = [...grid.values()].map((ids) => { let a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9], big = 0; for (const i of ids) { const r = this.cr[i], p = [this.cx[i], this.cy[i], this.cz[i]]; big = Math.max(big, r); for (let k = 0; k < 3; k++) { a[k] = Math.min(a[k], p[k] - r); b[k] = Math.max(b[k], p[k] + r); } } ids.sort((x, y) => this.cr[y] - this.cr[x]); return { ids: Uint32Array.from(ids), s: new THREE.Sphere(new THREE.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 2), big, d: 0 }; });
    this.lastPV = new THREE.Matrix4(); this.lastEye = new THREE.Vector3();
    this.vis = []; this.stats = { draws: 0, tris: 0 };
  }
  _pre(G, i) { if (this.pre) this.pre[i] = G; }
  _put(i, G, m) { const o = G.off, s = G.sc, M = this._matricesTexture.image.data; _q.makeScale(s, s, s).setPosition(o[0], o[1], o[2]).premultiply(m).toArray(M, i * 16); _v.set(G.c[0], G.c[1], G.c[2]).applyMatrix4(m); this.cx[i] = _v.x; this.cy[i] = _v.y; this.cz[i] = _v.z; this.cr[i] = G.r * m.getMaxScaleOnAxis(); }
  setMatrixAt(i, m) { this._put(i, this.pre[i], m); this._matricesTexture.needsUpdate = true; this._dirty = true; }
  /** 單件收起或放回（被打壞的箱桶） */
  hide(i, on) { this.gone ??= new Uint8Array(this.count); if (this.gone[i] === Number(on)) return; this.gone[i] = Number(on); this._dirty = true; }
  _list(capacity) { const S = Math.ceil(Math.sqrt(Math.min(MAXD, Math.max(1, capacity)))), t = new THREE.DataTexture(new Uint32Array(S * S), S, S, THREE.RedIntegerFormat, THREE.UnsignedIntType); return { starts: new Int32Array(S * S), counts: new Int32Array(S * S), n: 0, cap: S * S, ids: t, tris: 0 }; }
  _bind(l) { this._multiDrawStarts = l.starts; this._multiDrawCounts = l.counts; this._multiDrawCount = l.n; this._indirectTexture = l.ids; }
  /** 每幀一次：依相機重建可見清單（相機未動時跳過上傳；陰影清單僅於陰影更新時重建） */
  update(camera, h, shadowDirty) {
    if (this.lib.loading) { this._dirty = true; this.visible = false; return; }
    const L = this.lists.main, S = this.lists.shadow, p = camera.position, mw = camera.matrixWorldInverse.elements, projY = camera.projectionMatrix.elements[5];
    const shr = this.castShadow ? this.shadowR : 0;
    let camMoved = !this._inited || this._dirty || camera !== this.main || h !== this._lh || projY !== this._lproj || this.lodBias !== this._lb || this.minPx !== this._lmp || this.quality !== this._lqlt;
    if (!camMoved) {
      const dx = p.x - this._lx, dy = p.y - this._ly, dz = p.z - this._lz;
      const fwdDot = mw[2] * this._lf0 + mw[6] * this._lf1 + mw[10] * this._lf2;
      const upDot = mw[1] * this._lu0 + mw[5] * this._lu1 + mw[9] * this._lu2;
      camMoved = dx * dx + dy * dy + dz * dz > 0.15 * 0.15 || fwdDot < 0.99998 || upDot < 0.99998;
    }
    const shrChanged = shr !== this._lshr;
    const needMain = camMoved;
    const needShadow = (shr > 0 && shadowDirty !== false && (camMoved || shrChanged || !this._shadowInited || shadowDirty === true)) || (shr === 0 && shrChanged);
    if (!needMain && !needShadow) { this._bind(L); this.visible = L.n + S.n > 0; return; }
    if (needMain) {
      this._inited = true; this._dirty = false; this._lh = h; this._lproj = projY; this._lb = this.lodBias; this._lmp = this.minPx; this._lqlt = this.quality;
      this._lx = p.x; this._ly = p.y; this._lz = p.z;
      this._lf0 = mw[2]; this._lf1 = mw[6]; this._lf2 = mw[10];
      this._lu0 = mw[1]; this._lu1 = mw[5]; this._lu2 = mw[9];
    }
    if (needShadow) this._lshr = shr;
    _pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(_pv);
    const px = (h / 2) * projY * this.quality, k0 = 34 / this.lodBias, k1 = 7 / this.lodBias, vis = this.vis; vis.length = 0;
    const high = 1 - 0.28 * Math.max(0, Math.min(1, (p.y - 46) / 16)); // from far above the roofs the whole town is in view: coarser models sooner
    const mainIds = L.ids.image.data, shadowIds = S.ids.image.data;
    let mainChanged = !L.ids.version, shadowChanged = !S.ids.version;
    if (needMain) { L.n = 0; L.tris = 0; }
    if (needShadow) S.n = 0;
    const activeShr = needShadow ? shr : 0;
    for (const c of this.cells) {
      // A moving instance may be kilometres from its construction-time cell.
      if (this.dynamic) { c.in = needMain; vis.push(c); continue; }
      const d = Math.max(0, c.s.center.distanceTo(p) - c.s.radius); c.d = d;
      c.in = needMain && c.big * px > d * this.minPx && fr.intersectsSphere(c.s);
      if (c.in || (needShadow && d < activeShr)) vis.push(c);
    }
    vis.sort((a, b) => a.d - b.d);
    for (const c of vis) for (const i of c.ids) {
      if (this.gone?.[i]) continue;
      const dx = this.cx[i] - p.x, dy = this.cy[i] - p.y, dz = this.cz[i] - p.z, r = this.cr[i], d = Math.sqrt(dx * dx + dy * dy + dz * dz), denom = Math.max(r > 6 ? 12 : 1, d), s = r * px / denom;
      if (s < this.minPx) { if (!this.dynamic && d > c.s.radius * 2 + r) break; continue; }
      // 大型場景建築半徑以 18 m 封頂計算 LOD，避免身處建築群內所有遠側翼樓全鎖死 LOD0；視錐剔除維持原半徑零彈跳
      const sLod = Math.min(r, 18) * px * high / denom, l = sLod > k0 * 5.5 ? 0 : sLod > k1 * (this.plain[i] ? 6.5 : 4.5) ? 1 : 2; // town houses read well in their far version; stairs and towers need theirs longer
      if (needShadow && d - r < activeShr && s > 9 && S.n < S.cap) { const q = 2; S.starts[S.n] = this.st[i * 3 + q]; S.counts[S.n] = this.ct[i * 3 + q]; if (shadowIds[S.n] !== i) { shadowIds[S.n] = i; shadowChanged = true; } S.n++; }
      if (!c.in || L.n >= L.cap) continue; const P = fr.planes; let ok = true; for (let q = 0; q < 6; q++) { const a = P[q], nn = a.normal; if (nn.x * this.cx[i] + nn.y * this.cy[i] + nn.z * this.cz[i] + a.constant < -r) { ok = false; break; } } if (!ok) continue;
      const chunks=this.chunks?.get(i*3+l);
      if (chunks) {
        if (emitStoneRanges(chunks,fr,L,mainIds,i)) mainChanged=true;
        continue;
      }
      L.starts[L.n] = this.st[i * 3 + l]; L.counts[L.n] = this.ct[i * 3 + l]; L.tris += this.ct[i * 3 + l] / 3; if (mainIds[L.n] !== i) { mainIds[L.n] = i; mainChanged = true; } L.n++;
    }
    if (needMain) { if (mainChanged) L.ids.needsUpdate = true; this.main = camera; this.stats.draws = L.n; this.stats.tris = L.tris; }
    if (needShadow) { if (shadowChanged && S.n) S.ids.needsUpdate = true; this._shadowInited = true; }
    this._bind(L); this.visible = L.n + S.n > 0;
  }
  onBeforeRender(renderer, scene, camera, geometry) {
    this.lib.watch(renderer); this._bind(this.lists.main); if (camera !== this.main) { this._multiDrawCount = 0; return; }
  }
  /** 遠距陰影專用清單：以 (x, z) 為中心、半徑 R 內的構件，全用最粗的模型；只在遠距陰影重畫時建立。 */
  listFar(x, z, R, minR = 0.9) {
    const F = this.lists.far ??= this._list(this.count); F.n = 0; if (this.lib.loading || !this.castShadow || this.off) return 0;
    const ids = F.ids.image.data;
    for (let i = 0; i < this.count && F.n < F.cap; i++) { const r = this.cr[i]; if (r < minR || this.gone?.[i] || Math.abs(this.cx[i] - x) > R + r || Math.abs(this.cz[i] - z) > R + r) continue; F.starts[F.n] = this.st[i * 3 + 2]; F.counts[F.n] = this.ct[i * 3 + 2]; ids[F.n++] = i; }
    F.ids.needsUpdate = true; if (F.n) this.visible = true; return F.n;
  }
  onBeforeShadow(renderer, object, camera, shadowCamera) { this._bind(shadowCamera?.userData.far ? this.lists.far || this.lists.shadow : this.lists.shadow); }
  dispose() { this.dispatchEvent({ type: 'dispose' }); this._matricesTexture.dispose(); this._colorsTexture.dispose(); for (const l of Object.values(this.lists)) l.ids.dispose(); }
}
