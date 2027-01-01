// 外圈居民：約九百個站位，只畫玩家附近的數十人。骨架動作先烘成貼圖，同一種人一次繪製。
// 模型沿用第 24 層鎮民與共用 NPC（tools 減面後打包成 data/people.bin），不另外下載原始檔。
// ai_assisted: true · human_reviewed: true
import * as THREE from 'three';
import { SKYLIGHT_GLSL, skylight } from '../world-skylight.js';
import { loadTextureArray } from './tex-array.js';
import { gunzip, walkHeight, fieldHeight, fieldControl, pushOut } from './field.js';
import { treeBlocks } from './flora.js';
import { applyAir } from './air.js';
import {
  DEFAULT_RADIUS, PRIO, UNRIGGED_LOOKS,
  actorRadius, createWalkerState, stepWalker, findFreeRoutePoint,
  createSeededRng, hashString
} from '../npc-walk.js';
import { NAMED_ROUTES, UNRIGGED_NAMED_IDS, resolveNamedRoute } from '../npc-routes.js';
import { assignUnnamedGuardLooks, buildUnnamedRoute } from '../npc-roles.js';
import { createInteractDirector } from '../npc-interact.js';
const SC = 4 / 32767, JW = 54, _p = new Float64Array(2), T2 = Math.PI * 2;
const GUARD = ['gateguard', 'spearman', 'gateguard'], FOLK = ['crowd_f1', 'crowd_m1', 'crowd_f2', 'crowd_m2', 'ferry', 'crowd_m1', 'herbalist', 'crowd_f1'];
const ROLE = { guard: GUARD, merchant: ['merchant', 'alchemist', 'matron', 'merchant', 'baker'], buyer: FOLK, crowd: FOLK, walk: ['crowd_f1', 'crowd_m1', 'ferry', 'crowd_f2', 'crowd_m2', 'merchant', 'herbalist'], porter: ['porter'], farmer: ['crowd_m1', 'herbalist', 'crowd_f1', 'fisher', 'crowd_m2'], elder: ['elder'], matron: ['matron'], fisher: ['fisher'], kid: ['child'], cook: ['baker'], salter: ['crowd_m2', 'fisher', 'crowd_m1', 'crowd_f2'] };
const RAID = new Set(['vanguard', 'southgate', 'northpass', 'beaconhill', 'rivetpost']), RAIDERS = { guard: ['gateguard', 'knight', 'spearman'], crowd: ['knight', 'ranger', 'smith', 'knight'], buyer: ['ranger', 'knight'], walk: ['spearman'], elder: ['knight'], merchant: ['alchemist'] };
const SCENES = new Set(['market', 'plaza', 'saltworks', 'cave']); // 場景模型到齊才放人，免得站在半空中
const CLOTH = [[1, 1, 1], [0.86, 0.80, 0.70], [0.72, 0.78, 0.86], [0.92, 0.74, 0.62], [0.74, 0.82, 0.68], [0.82, 0.72, 0.80], [0.66, 0.66, 0.68], [1.0, 0.90, 0.72]];
const hash = (a, b) => { let h = Math.imul((a * 91) | 0, 374761393) ^ Math.imul((b * 91) | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const UNRIGGED_NAMED_SET = new Set(UNRIGGED_NAMED_IDS);

const VERT = /* glsl */`
attribute vec4 aJ, aW, iP, iA, iB; uniform highp sampler2D uBones; uniform float uJ, uH0, uTime; varying vec2 vUv2; varying vec3 vPw, vCl; varying float vSk;
mat4 bone(float j, float f) { int x = int(j) * 3, y = int(f); vec4 a = texelFetch(uBones, ivec2(x, y), 0), b = texelFetch(uBones, ivec2(x + 1, y), 0), c = texelFetch(uBones, ivec2(x + 2, y), 0); return mat4(a.x, b.x, c.x, 0.0, a.y, b.y, c.y, 0.0, a.z, b.z, c.z, 0.0, a.w, b.w, c.w, 1.0); }
mat4 pose(float f) { return bone(aJ.x, f) * aW.x + bone(aJ.y, f) * aW.y + bone(aJ.z, f) * aW.z + bone(aJ.w, f) * aW.w; }
void person(inout vec3 p, inout vec3 n) {
  p *= ${SC.toExponential(8)};
  if (uJ > 0.5) { mat4 m = pose(iA.x) * (1.0 - iA.z) + pose(iA.y) * iA.z; p = (m * vec4(p, 1.0)).xyz; n = normalize(mat3(m) * n); }
  else { // 沒有骨架的寫實角色：呼吸、重心轉移與轉頭
    float t = uTime + iB.w * 40.0, u = clamp(p.y / uH0, 0.0, 1.0), hd = smoothstep(0.83, 0.90, u), ch = smoothstep(0.55, 0.72, u) * (1.0 - smoothstep(0.80, 0.86, u)); p.z += ch * 0.006 * sin(t * 1.5); p.x += sin(t * 0.43) * 0.022 * u * u; p.z += sin(t * 0.31 + 1.0) * 0.010 * u * u; float a = (sin(t * 0.37) * 0.6 + sin(t * 0.83 + 2.0) * 0.4) * 0.42 * hd, c = cos(a), s = sin(a); p.xz = mat2(c, -s, s, c) * p.xz; n.xz = mat2(c, -s, s, c) * n.xz; }
  float c = cos(iP.w), s = sin(iP.w); p *= iB.y; p.xz = mat2(c, -s, s, c) * p.xz; n.xz = mat2(c, -s, s, c) * n.xz; p += iP.xyz; vPw = p; vUv2 = uv; vCl = iB.x < 0.5 ? vec3(1.0) : uCloth[int(iB.x + 0.5)]; vSk = 0.0;
}
`;
export class DiscCrowd {
  constructor(engine, npcs, base, tex) {
    this.engine = engine; this.base = base; this.tex = tex; this.group = new THREE.Group(); this.group.name = 'disc-crowd'; this.ready = false; this.list = npcs.map((q, idx) => { const idNum = q.idx ?? idx; return Object.assign(q, { idx: idNum, _id: `disc:${idNum}`, r: hash(q.x, q.z), r2: hash(q.z, q.x + 7) }); }); this.active = []; this._t = -1; this.uPA = { value: null }; this.uPN = { value: null }; this.cap = 44; this.u = { uTime: { value: 0 }, uBones: { value: null }, uCloth: { value: CLOTH.map((c) => new THREE.Vector3(...c)) } };
    this._regActiveIds = new Set();
    this._regNextIds = new Set();
    this._propGrid = null;
    this._scenePropsLoaded = new Set();
    this._scenePropsReady = false;
    this._routedCount = 0;
    this._sharpened = false;
    this._curSite = '';
    this._boundFree = (tx, ty, tz, rad) => this._free(tx, ty, tz, rad, this._curSite);
    this._freeOut = { s: 0, x: 0, z: 0, y: 0, found: false };
    this._stepCtx = { registry: null, isWalkable: this._boundFree, playerPos: null, talkingToPlayer: false, stopNearPlayerDist: 3.2, coarse: false, maxStep: 0.24 };
    this.interact = createInteractDirector({ seed: 15061 });
    this._activeWalkers = [];
    this._interactCtx = { walkers: this._activeWalkers, playerPos: null, talkingNpcId: null, isWalkable: this._boundFree, registry: null };
  }
  async load() {
    const buf = (await gunzip(new URL('people.bin', this.base))).buffer, dv = new DataView(buf), n = dv.getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), B = 4 + n; let rows = 0; for (const h of head) { h.row = rows; rows += h.frames; } const milk = await this._milking(); for (const c of milk.clips) { const h = head.find((k) => k.name === c.name && k.joints === c.joints); if (!h) continue; c.row = rows; rows += c.frames; h.clips.Milk = [c.row - h.row, c.frames, c.seconds]; }
    const bones = new Uint16Array(JW * rows * 4); for (const h of head) if (h.F) { const s = new Uint16Array(buf, B + h.F[0], h.F[1]), w = h.joints * 12; for (let f = 0; f < h.frames; f++) bones.set(s.subarray(f * w, f * w + w), (h.row + f) * JW * 4); }
    for (const c of milk.clips) if (c.row !== undefined) { const w = c.joints * 12, s = new Uint16Array(milk.buf, milk.at + c.at, c.len); for (let f = 0; f < c.frames; f++) bones.set(s.subarray(f * w, f * w + w), (c.row + f) * JW * 4); }
    const bt = new THREE.DataTexture(bones, JW, rows, THREE.RGBAFormat, THREE.HalfFloatType); bt.needsUpdate = true; this.u.uBones.value = bt; this.names = head.map((h) => `people/${h.name}`); await this._maps(512);
    this.types = {}; head.forEach((h, layer) => { this.types[h.name] = this._type(h, buf, B, layer); });
    for (const q of this.list) this._cast(q);
    assignUnnamedGuardLooks(this.list);
    for (const q of this.list) q._radius = this._actorRadius(q);
    await this._loadSceneProps();
    this.ready = true; return this;
  }
  /** 擠奶動作另存一檔，接在居民骨架貼圖後面；讀不到就只是站著 */
  async _milking() { try { const buf = (await gunzip(new URL('milking.bin', this.base))).buffer, n = new DataView(buf).getUint32(0, true); return { buf, at: 4 + n, clips: JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))) }; } catch { return { clips: [] }; } }
  async _maps(size) { const tx = await loadTextureArray({ renderer: this.engine.renderer, base: this.tex, names: this.names, size, threads: 3 }), old = this.maps; this.maps = tx; this.uPA.value = tx.albedo; this.uPN.value = tx.normal; old?.albedo.dispose(); old?.normal.dispose(); }
  sharpen() {
    if (this._sharpened || this.engine?.qualityMode !== 'cinema') return Promise.resolve();
    this._sharpened = true;
    return this._maps(1024);
  }
  _cast(q) {
    const raid = RAID.has(q.site) && RAIDERS[q.role], pool = (q.site === 'quenchyard' && (q.role === 'merchant' || q.role === 'crowd') ? ['smith', 'crowd_m2'] : raid) || ROLE[q.role] || FOLK; q.type = q.look || pool[Math.floor(q.r * pool.length) % pool.length]; q.sc = 0.94 + 0.11 * q.r2; q.cloth = q.type.startsWith('crowd') ? Math.floor(q.r2 * CLOTH.length) : 0; q.yaw = q.ry || 0;
    q._radius = this._actorRadius(q);
  }
  _actorRadius(q) {
    return actorRadius({ look: q.type, role: q.role });
  }
  _createPropStage() {
    return {
      kindList: [], kindMap: new Map(),
      kinds: new Uint16Array(2048),
      xyz: new Float32Array(2048 * 3),
      keys: new Int32Array(2048),
      count: 0
    };
  }
  _stageProp(st, kind, x, y, z) {
    if (!kind || !Number.isFinite(x) || !Number.isFinite(z)) return;
    let kid = st.kindMap.get(kind);
    if (kid === undefined) { kid = st.kindList.length; st.kindList.push(kind); st.kindMap.set(kind, kid); }
    const idx = st.count;
    if (idx >= st.kinds.length) {
      const cap = st.kinds.length * 2;
      const nk = new Uint16Array(cap), nxyz = new Float32Array(cap * 3), nkey = new Int32Array(cap);
      nk.set(st.kinds); nxyz.set(st.xyz); nkey.set(st.keys);
      st.kinds = nk; st.xyz = nxyz; st.keys = nkey;
    }
    st.kinds[idx] = kid;
    const o = idx * 3;
    st.xyz[o] = x; st.xyz[o + 1] = Number.isFinite(y) ? y : 0; st.xyz[o + 2] = z;
    st.keys[idx] = Math.floor(x / 32) * 8192 + Math.floor(z / 32);
    st.count = idx + 1;
  }
  _sealPropStage(st) {
    const EMPTY = -2147483648;
    const n = st.count;
    if (n === 0) {
      return {
        kindList: st.kindList, kinds: new Uint16Array(0), xyz: new Float32Array(0),
        htKey: new Int32Array([EMPTY]), htOff: new Uint32Array(1), htLen: new Uint32Array(1),
        csrIds: new Uint32Array(0), htMask: 0, count: 0
      };
    }
    let cap = 16;
    while (cap < (n >> 2) + 16) cap <<= 1;
    let mask = cap - 1;
    let htKey = new Int32Array(cap).fill(EMPTY), htLen = new Uint32Array(cap), unique = 0;
    const keys = st.keys;
    for (let i = 0; i < n; i++) {
      const k = keys[i];
      if (unique * 2 >= cap) {
        const oldK = htKey, oldL = htLen;
        cap <<= 1; mask = cap - 1;
        htKey = new Int32Array(cap).fill(EMPTY); htLen = new Uint32Array(cap);
        for (let j = 0; j < oldK.length; j++) {
          const ok = oldK[j]; if (ok === EMPTY) continue;
          let s = (Math.imul(ok, 2654435761) >>> 0) & mask;
          while (htKey[s] !== EMPTY) s = (s + 1) & mask;
          htKey[s] = ok; htLen[s] = oldL[j];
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
    const htOff = new Uint32Array(cap);
    let off = 0;
    for (let s = 0; s < cap; s++) if (htKey[s] !== EMPTY) { htOff[s] = off; off += htLen[s]; }
    const csrIds = new Uint32Array(off), cur = new Uint32Array(htOff);
    for (let i = 0; i < n; i++) {
      const k = keys[i];
      let s = (Math.imul(k, 2654435761) >>> 0) & mask;
      while (htKey[s] !== k) s = (s + 1) & mask;
      csrIds[cur[s]++] = i;
    }
    return {
      kindList: st.kindList,
      kinds: st.kinds.slice(0, n),
      xyz: st.xyz.slice(0, n * 3),
      htKey, htOff, htLen, csrIds, htMask: mask, count: n
    };
  }
  _ingestPlaceProps(st, pl, mStack, tmpM) {
    if (!pl?.place) return;
    const N = pl.place.names || [];
    const props = pl.props || {};
    const matOf = (x, y, z, ry, s, o) => {
      const c = Math.cos(ry) * s, sn = Math.sin(ry) * s;
      return o.set(c, 0, sn, x, 0, s, 0, y, -sn, 0, c, z, 0, 0, 0, 1);
    };
    const m12 = (a, o) => o.set(a[0], a[1], a[2], a[3], a[4], a[5], a[6], a[7], a[8], a[9], a[10], a[11], 0, 0, 0, 1);
    const expand = (name, mat, depth) => {
      this._stageProp(st, name, mat.elements[12], mat.elements[13], mat.elements[14]);
      const P = props[name];
      if (!P || depth >= 4) return;
      const cm = mStack[depth + 1];
      for (const [child, a] of P.i || []) {
        cm.multiplyMatrices(mat, m12(a, tmpM));
        expand(child, cm, depth + 1);
      }
    };
    const rootM = mStack[0];
    for (const [k, x, y, z, ry, s] of pl.place.inst || []) {
      const name = N[k];
      if (!name) continue;
      matOf(x, y, z, ry, s, rootM);
      expand(name, rootM, 0);
    }
    for (const [name, x, z] of pl.place.boats || []) {
      this._stageProp(st, name, x, fieldHeight(x, z), z);
    }
    for (const sp of pl.spots || []) {
      if (sp.prefab) this._stageProp(st, sp.prefab, sp.x, sp.y, sp.z);
    }
  }
  async _loadSceneProps() {
    if (this._scenePropsReady) return;
    const st = this._createPropStage();
    const pl = this.engine.disc?.placer;
    const mStack = [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4()];
    const tmpM = new THREE.Matrix4();
    this._ingestPlaceProps(st, pl, mStack, tmpM);
    if (pl?.index?.scenes) {
      const M = new THREE.Matrix4(), T = new THREE.Matrix4();
      const matOf = (x, y, z, ry, s, o) => {
        const c = Math.cos(ry) * s, sn = Math.sin(ry) * s;
        return o.set(c, 0, sn, x, 0, s, 0, y, -sn, 0, c, z, 0, 0, 0, 1);
      };
      const m12 = (a, o) => o.set(a[0], a[1], a[2], a[3], a[4], a[5], a[6], a[7], a[8], a[9], a[10], a[11], 0, 0, 0, 1);
      const expandNested = (name, mat, depth) => {
        this._stageProp(st, name, mat.elements[12], mat.elements[13], mat.elements[14]);
        const P = pl.props?.[name];
        if (!P || depth >= 4) return;
        const cm = mStack[depth + 1];
        for (const [child, a] of P.i || []) {
          cm.multiplyMatrices(mat, m12(a, tmpM));
          expandNested(child, cm, depth + 1);
        }
      };
      const W = mStack[0];
      const cache = pl._sceneJsonCache;
      for (const key of SCENES) {
        if (this._scenePropsLoaded.has(key)) continue;
        const sc = pl.index.scenes[key];
        if (!sc) continue;
        try {
          let d = cache ? (cache instanceof Map ? cache.get(key) : cache[key]) : null;
          if (!d) {
            const res = await fetch(new URL(`scene_${key}.json`, this.base));
            if (!res.ok) continue;
            d = await res.json();
          }
          const [sx, , sz, sry] = sc.at;
          matOf(sx, 0, sz, sry, 1, M);
          for (const entry of d.i || []) {
            const [name, a] = entry;
            T.fromArray(a);
            W.multiplyMatrices(M, T);
            expandNested(name, W, 0);
          }
          this._scenePropsLoaded.add(key);
        } catch {
          // Optional enrichment; place.json props already cover the rest of the disc
        }
      }
    }
    this._propGrid = this._sealPropStage(st);
    this._scenePropsReady = true;
  }
  _ensurePropGrid() {
    if (this._propGrid) return this._propGrid;
    const st = this._createPropStage();
    const pl = this.engine.disc?.placer;
    const mStack = [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4()];
    this._ingestPlaceProps(st, pl, mStack, new THREE.Matrix4());
    this._propGrid = this._sealPropStage(st);
    return this._propGrid;
  }
  _queryProps(x, z, radius = 22) {
    const grid = this._ensurePropGrid();
    const out = [];
    if (!grid.count) return out;
    const EMPTY = -2147483648;
    const { kindList, kinds, xyz, htKey, htOff, htLen, csrIds, htMask } = grid;
    const r2 = radius * radius;
    const x0 = Math.floor((x - radius) / 32), x1 = Math.floor((x + radius) / 32);
    const z0 = Math.floor((z - radius) / 32), z1 = Math.floor((z + radius) / 32);
    for (let gx = x0; gx <= x1; gx++) {
      for (let gz = z0; gz <= z1; gz++) {
        const k = gx * 8192 + gz;
        let s = (Math.imul(k, 2654435761) >>> 0) & htMask;
        let slot = -1;
        while (true) {
          const hk = htKey[s];
          if (hk === k) { slot = s; break; }
          if (hk === EMPTY) break;
          s = (s + 1) & htMask;
        }
        if (slot < 0) continue;
        const start = htOff[slot], end = start + htLen[slot];
        for (let i = start; i < end; i++) {
          const id = csrIds[i], o = id * 3;
          const px = xyz[o], py = xyz[o + 1], pz = xyz[o + 2];
          const dx = px - x, dz = pz - z;
          const d2 = dx * dx + dz * dz;
          if (d2 <= r2) {
            const kind = kindList[kinds[id]];
            out.push({ n: kind, kind, x: px, y: py, z: pz, d: Math.sqrt(d2) });
          }
        }
      }
    }
    out.sort((a, b) => a.d - b.d);
    return out;
  }
  _type(h, buf, B, layer) {
    const A = (T, k, s, norm) => new THREE.BufferAttribute(new T(buf, B + h[k][0], h[k][1]), s, norm), big = h.n > 65535, attrs = { position: A(Int16Array, 'P', 4, false), normal: A(Int8Array, 'N', 4, true), uv: A(Uint16Array, 'U', 2, true), aJ: A(Uint8Array, 'J', 4, false), aW: A(Uint8Array, 'W', 4, true) };
    const uni = { ...this.u, uJ: { value: h.joints }, uH0: { value: h.h }, uPA: this.uPA, uPN: this.uPN, uLayer: { value: layer } }, mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }); mat.name = 'disc-crowd'; const real = !h.joints;
    const vs = (s) => { Object.assign(s.uniforms, uni, skylight); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform vec3 uCloth[${CLOTH.length}];\n${VERT}`); };
    mat.onBeforeCompile = (s) => { vs(s); applyAir(s, 'vPw'); s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal, pp = position; person(pp, objectNormal);').replace('#include <begin_vertex>', 'vec3 transformed = pp;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nprecision highp sampler2DArray; uniform sampler2DArray uPA, uPN; uniform float uLayer, uJ; varying vec2 vUv2; varying vec3 vPw, vCl; float gR2;\n' + SKYLIGHT_GLSL)
        .replace('#include <map_fragment>', /* glsl */`{ vec4 a = texture(uPA, vec3(vUv2, uLayer)); vec3 c = a.rgb; float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b)), sat = (mx - mn) / max(mx, 0.001), skin = step(c.b, c.g) * step(c.g, c.r) * smoothstep(0.30, 0.42, c.r) * smoothstep(0.12, 0.22, sat) * (1.0 - smoothstep(0.62, 0.78, sat)); float l = dot(c, vec3(0.3, 0.59, 0.11));
          if (uJ > 0.5) { vec3 k = mix(vec3(l), c, 0.62) * vCl * 0.74; k = mix(k, k * 0.72, smoothstep(0.55, 0.9, l)); c = mix(k, c * 0.80, skin); } float fade = 1.-smoothstep(3.,12.,distance(vPw,cameraPosition));
          float twill = sin(456.*vUv2.x)*cos(338.*vUv2.y);
          float cloth = (1.-skin)*smoothstep(.32,.78,a.a);
          c *= 1.+cloth*fade*.115*twill;
          diffuseColor.rgb = c*mix(vec3(1.),vec3(1.09,1.01,.94),skin);
          gR2 = clamp(a.a+.07*fade*twill*cloth,0.26,.94); }`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gR2;')
        .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n{ float o = mix(0.30, 1.0, skyOpen(vPw, vec3(0.0, 1.0, 0.0)).x); reflectedLight.indirectDiffuse *= o; reflectedLight.indirectSpecular *= o; reflectedLight.indirectDiffuse += diffuseColor.rgb * lampPool() * 0.8; } // people in a narrow street stand in its shade')
        .replace('#include <normal_fragment_maps>', real ? /* glsl */`{ vec2 nx = texture(uPN, vec3(vUv2, uLayer)).rg * 2.0 - 1.0; vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vUv2), s1 = dFdy(vUv2); vec3 a1 = cross(q1, normal), b1 = cross(normal, q0), Tn = a1 * s0.x + b1 * s1.x, Bn = a1 * s0.y + b1 * s1.y; float d1 = max(dot(Tn, Tn), dot(Bn, Bn)), k1 = d1 == 0.0 ? 0.0 : inversesqrt(d1); normal = normalize(Tn * nx.x * k1 - Bn * nx.y * k1 + normal * sqrt(max(0.05, 1.0 - dot(nx, nx)))); }` : ''); };
    mat.customProgramCacheKey = () => `f015-disc-crowd-${real ? 1 : 0}-2`;
    const dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); dm.onBeforeCompile = (s) => { vs(s); s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position, pn = vec3(0.0, 1.0, 0.0); person(transformed, pn);'); if (!/attribute vec2 uv|USE_UV/.test(s.vertexShader)) s.vertexShader = s.vertexShader; }; dm.customProgramCacheKey = () => 'f015-disc-crowd-d-1';
    const cap = 24, lods = ['I0', 'I1'].map((k) => { const g = new THREE.InstancedBufferGeometry(); for (const a in attrs) g.setAttribute(a, attrs[a]); g.setIndex(new THREE.BufferAttribute(new (big ? Uint32Array : Uint16Array)(buf, B + h[k][0], h[k][1]), 1)); const mk = (s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(s, a); return a; }; const o = { P: mk('iP'), A: mk('iA'), B: mk('iB'), n: 0 }; g.instanceCount = 0; const me = o.mesh = new THREE.Mesh(g, mat); me.customDepthMaterial = dm; me.frustumCulled = false; me.castShadow = true; me.receiveShadow = true; me.visible = false; me.name = `disc-crowd-${h.name}-${k}`; me.matrixAutoUpdate = false; this.group.add(me); return o; });
    return { h, lods, cap, mat, dm };
  }
  _free(x, y, z, rad = 0.35, site = '') {
    const h = walkHeight(x, z, y + 0.7);
    if (!Number.isFinite(h) || Math.abs(h - y) > 0.55) return null;
    if (h < 19 && fieldHeight(x, z) < 19 && h - fieldHeight(x, z) < 0.3 && site !== 'saltworks') return null;
    if (walkHeight(x, z, h + 1.2) - h > 0.65) return null; // 頭頂有平台擋著，鑽不過去
    if (pushOut(x, z, h, Math.max(0.32, rad), _p) || treeBlocks(x, z, 0.45)) return null;
    return h;
  }
  /** 站著不動的人若卡在物件裡，挪到最近的空位（最多 1.5 公尺，免得離開自己的攤位） */
  _nudgeFree(x, y, z, rad, site) {
    const h0 = this._free(x, y, z, rad, site);
    if (h0 !== null) return { x, y: h0, z };
    for (const dist of [0.2, 0.4, 0.6, 0.8, 1, 1.25, 1.5]) {
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * T2;
        const nx = x + Math.cos(a) * dist, nz = z + Math.sin(a) * dist;
        const nh = this._free(nx, y, nz, rad, site);
        if (nh !== null) return { x: nx, y: nh, z: nz };
      }
    }
    return null;
  }
  _isUnrigged(q) {
    const T = this.types[q.type];
    return UNRIGGED_LOOKS.has(q.type) || !T || !T.h.joints || !T.h.clips.Walk;
  }
  _groundHome(q) {
    const wh = walkHeight(q.x, q.z, q.y + 0.8);
    if (Number.isFinite(wh) && Math.abs(wh - q.y) < 3.5 && (wh >= 19 || q.site === 'saltworks')) {
      q.y0 = wh;
    } else {
      q.y0 = q.y;
    }
  }
  _buildIdleLooks(q) {
    const rng = createSeededRng(hashString(`idle:${q.idx}:${q.site}`));
    const nearby = this._queryProps(q.x, q.z, 22);
    const looks = [];
    for (let i = 0; i < nearby.length && looks.length < 3; i++) {
      const p = nearby[i];
      if (p.d < 1.2 || p.d > 16) continue;
      const a = Math.atan2(p.x - q.x, p.z - q.z);
      if (looks.some((l) => Math.abs(Math.atan2(Math.sin(l.yaw - a), Math.cos(l.yaw - a))) < 0.45)) continue;
      looks.push({ x: p.x, z: p.z, yaw: a, dwell: 6, dwellVar: 5 });
    }
    const base = q.ry || 0;
    if (looks.length < 2) {
      looks.push({ yaw: base - 0.65, dwell: 6, dwellVar: 4 });
      looks.push({ yaw: base + 0.65, dwell: 6, dwellVar: 4 });
    }
    return looks;
  }
  _attachWalker(q, { route = null, stationary = true, lookTargets = null, startPhase = 0 } = {}) {
    const T = this.types[q.type];
    const clips = T?.h?.clips || null;
    const unrigged = this._isUnrigged(q);
    const isStat = Boolean(stationary || unrigged || !route || route.length < 0.25);
    let sx = q.x, sz = q.z;
    let startY = (!isStat && Number.isFinite(route?.pts?.[0]?.y)) ? route.pts[0].y : q.y0;
    if (isStat) {
      const clear = this._nudgeFree(sx, startY, sz, 0.34, q.site);
      if (clear) { sx = clear.x; startY = clear.y; sz = clear.z; }
    }
    const ws = createWalkerState({
      id: `disc:${q.idx}`,
      group: 'disc',
      x: sx,
      y: startY,
      z: sz,
      yaw: q.ry || 0,
      look: q.type,
      role: q.role,
      r: q._radius,
      route: isStat ? null : route,
      stationary: isStat,
      lookTargets: isStat ? (lookTargets || this._buildIdleLooks(q)) : null,
      seed: hashString(`disc:${q.idx}:${q.site}`),
      clips,
      startPhase
    });
    if (!isStat && ws.route) {
      const gh = walkHeight(ws.x, ws.z, ws.y + 0.8);
      if (Number.isFinite(gh) && Math.abs(gh - ws.y) < 1.2) ws.y = gh;
    }
    ws._host = q;
    ws._isNamed = Boolean(q.named);
    q._walkState = ws;
    q.path = isStat ? null : ws.route;
    q.wx = ws.x; q.wy = ws.y; q.wz = ws.z; q.cy = ws.y;
    if (++this._routedCount >= this.list.length && this._scenePropsReady) this._propGrid = null;
  }
  /** N2 + N3: Resolve all 53 named residents (45 hand-crafted routes + 8 unrigged stationary) and guard unrigged looks */
  _route(q) {
    this._groundHome(q);
    q._radius = this._actorRadius(q);

    // N3: All 53 named outer-disc residents use hand-crafted story routes (or 4 work lookTargets for the 8 unrigged)
    if (q.named && NAMED_ROUTES[q.site]) {
      const T = this.types[q.type];
      const worldProps = this._queryProps(q.x, q.z, 44);
      const check = (tx, ty, tz, rad) => this._free(tx, ty, tz, rad, q.site);
      const resolved = resolveNamedRoute(q.site, { x: q.x, y: q.y0, z: q.z, ry: q.ry || 0 }, {
        worldProps,
        isWalkable: check,
        clips: T?.h?.clips || null
      });
      q._namedResolved = resolved;
      if (resolved) {
        if (resolved.stationary || this._isUnrigged(q) || !resolved.route) {
          this._attachWalker(q, { stationary: true, lookTargets: resolved.lookTargets });
        } else {
          this._attachWalker(q, { route: resolved.route, stationary: false, startPhase: q.r });
        }
        return;
      }
    }

    // Hard N2 guard: unrigged looks (knight, ranger, alchemist, gateguard, shieldguard, smith) NEVER walk
    if (this._isUnrigged(q)) {
      q._roleRouteReason = q._stationedSentry ? 'stationed_sentry' : 'no_skeleton';
      this._attachWalker(q, { stationary: true });
      return;
    }

    // N4: Role-based, prop-anchored route templates for all ~850+ unnamed outer-disc residents
    const T = this.types[q.type];
    const worldProps = this._queryProps(q.x, q.z, 22);
    const check = (tx, ty, tz, rad) => this._free(tx, ty, tz, rad, q.site);
    const res = buildUnnamedRoute(q, {
      worldProps,
      isWalkable: check,
      roadWeight: (tx, tz) => fieldControl(tx, tz, 0),
      clips: T?.h?.clips || null
    });
    q._roleRouteReason = res.reason;
    this._attachWalker(q, {
      route: res.route,
      stationary: res.stationary,
      lookTargets: res.lookTargets,
      startPhase: res.startPhase
    });
  }
  /** Report routed vs stationary counts per role (used for verification & REPORT_4). */
  roleStats() {
    const stats = {};
    for (let i = 0; i < this.list.length; i++) {
      const q = this.list[i];
      if (q._walkState === undefined) this._route(q);
      const key = q.named ? 'named' : (q.role || 'crowd');
      let entry = stats[key];
      if (!entry) entry = stats[key] = { routed: 0, stationary: 0, total: 0 };
      entry.total++;
      if (q._walkState && !q._walkState.stationary && q._walkState.route) entry.routed++;
      else entry.stationary++;
    }
    return stats;
  }
  _select(px, py, pz) {
    const A = this._cand ??= [], S = this.engine.disc.placer.scenes; A.length = 0;
    const nextIds = this._regNextIds;
    nextIds.clear();
    for (let i = 0; i < this.list.length; i++) {
      const q = this.list[i];
      const d = (q.x - px) ** 2 + (q.z - pz) ** 2;
      if (d < 5200 && Math.abs(q.y - py) < 40 && (!SCENES.has(q.site) || S[q.site]?.near)) { q.d = d; A.push(q); }
      else q.on = false;
    }
    A.sort((a, b) => a.d - b.d);
    if (A.length > this.cap) { for (let i = this.cap; i < A.length; i++) A[i].on = false; A.length = this.cap; }
    const reg = this.engine.npcRegistry;
    // Pass 1: build routes for any newly visible residents and register ALL stationary ones FIRST
    // so no walker can ever spawn on top of a standing resident or tight-stall fallback.
    for (let i = 0; i < A.length; i++) {
      const q = A[i];
      const id = q._id || (q._id = `disc:${q.idx}`);
      nextIds.add(id);
      if (q._walkState === undefined) this._route(q);
      const ws = q._walkState;
      if (ws && ws.stationary && reg) {
        reg.upsert(id, {
          group: 'disc', x: ws.x, y: ws.y, z: ws.z,
          yaw: q.yaw, r: q._radius ?? DEFAULT_RADIUS,
          priority: PRIO.STATIONARY, stationary: true, unrigged: ws.unrigged,
          look: q.type, role: q.role, site: q.site, moving: false, active: true
        });
      }
    }
    // Pass 2: de-conflict every newly entering walker against all stationary NPCs + previously placed walkers
    for (let i = 0; i < A.length; i++) {
      const q = A[i];
      const id = q._id || (q._id = `disc:${q.idx}`);
      const ws = q._walkState;
      if (!q.on) {
        q.on = true;
        if (ws && !ws.stationary && ws.route && reg) {
          this._curSite = q.site;
          findFreeRoutePoint(ws.route, ws.s, ws.y, q._radius, ws.id, reg, this._boundFree, this._freeOut);
          if (this._freeOut.found) {
            ws.s = this._freeOut.s; ws.x = this._freeOut.x; ws.z = this._freeOut.z; ws.y = this._freeOut.y;
          }
          q.wx = ws.x; q.wy = ws.y; q.wz = ws.z;
        }
        q.clip = 'Idle'; q.ct = q.r * 9;
      }
      if (reg && ws) {
        reg.upsert(id, {
          group: 'disc', x: ws.x, y: ws.y, z: ws.z,
          yaw: q.yaw, r: q._radius ?? DEFAULT_RADIUS,
          priority: ws.priority, stationary: ws.stationary, unrigged: ws.unrigged,
          look: q.type, role: q.role, site: q.site,
          moving: Boolean(ws.wantMove), active: true
        });
      }
    }
    if (reg) {
      for (const oldId of this._regActiveIds) {
        if (!nextIds.has(oldId)) reg.setActive(oldId, false);
      }
    }
    this._regNextIds = this._regActiveIds;
    this._regActiveIds = nextIds;
    this.active = A;
  }
  update(dt, cam) {
    if (!this.ready) return; const e = this.engine, p = e.playerPos, now = e.elapsed; this.u.uTime.value = now;
    if (now - this._t > 0.35 || now < this._t) { this._t = now; this._select(p.x, p.y, p.z); }
    const m = cam.matrixWorldInverse.elements;
    const reg = e.npcRegistry;
    const talkingId = e.talkingNpcId || null;
    const ctx = this._stepCtx;
    ctx.registry = reg;
    ctx.playerPos = p;
    ctx.stopNearPlayerDist = 3.2;
    ctx.isWalkable = this._boundFree;

    // N6: Run unified outer-disc inter-NPC interaction director (zero-GC walker list)
    this._activeWalkers.length = 0;
    for (let i = 0; i < this.active.length; i++) {
      const w = this.active[i]._walkState;
      if (w) this._activeWalkers.push(w);
    }
    this._curSite = this.active[0]?.site || '';
    const ictx = this._interactCtx;
    ictx.playerPos = p;
    ictx.talkingNpcId = talkingId;
    ictx.registry = reg;
    this.interact.update(dt, now, ictx);

    for (const k in this.types) for (const l of this.types[k].lods) l.n = 0;

    for (let i = 0; i < this.active.length; i++) {
      const q = this.active[i];
      const T = this.types[q.type], C = T.h.clips;
      const ws = q._walkState;
      const actorId = q._id || (q._id = `disc:${q.idx}`);
      const isTalking = talkingId === actorId;
      const curX = ws ? ws.x : (q.wx ?? q.x);
      const curY = ws ? ws.y : (q.wy ?? q.y0);
      const curZ = ws ? ws.z : (q.wz ?? q.z);
      const vzPre = m[2] * curX + m[6] * (curY + 1) + m[10] * curZ + m[14];
      ctx.talkingToPlayer = isTalking;
      ctx.coarse = vzPre > 6;
      this._curSite = q.site;

      if (ws) {
        stepWalker(ws, dt, ctx);
      }

      if (q.milk && ws) { ws.x = q.x; ws.z = q.z; ws.y = q.y0; ws.yaw = q.ry; } // 擠奶的人坐在矮凳上，不起身也不轉頭
      const x = ws ? ws.x : q.x;
      const y = ws ? ws.y : q.y0;
      const z = ws ? ws.z : q.z;
      const yaw = ws ? ws.yaw : q.yaw;
      let clip = ws ? ws.clip : 'Idle';
      const rate = clip === 'Walk' && ws ? Math.max(0.45, ws.speed / 1.15) : 1;
      const dx = p.x - x, dz = p.z - z, pd = Math.hypot(dx, dz), close = isTalking || (pd < 3.2 && Math.abs(p.y - y) < 2.2);

      // Passing-greet Wave (only if model actually has Wave clip and is not blocked)
      if (!ws?.interacting && q._interactId && ws?.interactClip === 'Wave' && C.Wave) {
        clip = 'Wave';
      } else if (!ws?.interacting && clip === 'Idle' && (close || ((q.role === 'merchant' || q.role === 'crowd' || q.role === 'buyer') && Math.sin(now * 0.21 + q.r * 40) > 0.1)) && C.Talk) {
        clip = 'Talk';
      }
      if (!ws?.interacting && close && C.Wave && q.role !== 'guard' && Math.sin(now * 0.5 + q.r * 9) > 0.55) clip = 'Wave';
      if (q.milk && C.Milk) clip = 'Milk';
      if (!C[clip]) clip = 'Idle';

      q.yaw = yaw; q.wx = x; q.wz = z; q.wy = y;
      if (clip !== q.clip && C[clip]) { q.clip = clip; q.ct = clip === 'Idle' ? q.r * 4 : 0; }

      const vz = m[2] * x + m[6] * (y + 1) + m[10] * z + m[14]; if (vz > 4) continue; // 相機後方不送繪製
      const d = Math.hypot(x - cam.position.x, z - cam.position.z), L = T.lods[d < 17 ? 0 : 1]; if (L.n >= T.cap) continue; const o = L.n++ * 4, F = C[q.clip] || C.Idle; let f0 = 0, f1 = 0, fr = 0; if (F) { q.ct += dt * rate; const f = ((q.ct % F[2]) / F[2]) * F[1]; f0 = Math.floor(f); fr = f - f0; f1 = (f0 + 1) % F[1]; f0 += T.h.row + F[0]; f1 += T.h.row + F[0]; }
      const a = L.P.array, b = L.A.array, c = L.B.array; a[o] = x; a[o + 1] = y - 0.01; a[o + 2] = z; a[o + 3] = q.yaw; b[o] = f0; b[o + 1] = f1; b[o + 2] = fr; b[o + 3] = 0; c[o] = q.cloth; c[o + 1] = q.sc; c[o + 2] = 0; c[o + 3] = q.r;
    }
    for (const k in this.types) {
      const lods = this.types[k].lods;
      for (let i = 0; i < lods.length; i++) {
        const l = lods[i];
        l.mesh.visible = l.n > 0;
        l.mesh.geometry.instanceCount = l.n;
        if (l.n) {
          const cnt = l.n * 4;
          l.P.clearUpdateRanges(); l.P.addUpdateRange(0, cnt); l.P.needsUpdate = true;
          l.A.clearUpdateRanges(); l.A.addUpdateRange(0, cnt); l.A.needsUpdate = true;
          l.B.clearUpdateRanges(); l.B.addUpdateRange(0, cnt); l.B.needsUpdate = true;
        }
      }
    }
  }
  /** 玩家不會穿過人 */
  push(x, z, y, r, out) { let hit = false; for (const q of this.active) { const qx = q.wx ?? q.x, qz = q.wz ?? q.z, dx = x - qx, dz = z - qz, d = Math.hypot(dx, dz), R = r + (q._radius ?? 0.35); if (d < R && Math.abs(y - (q.wy ?? q.y)) < 1.4) { const k = d < 1e-3 ? 1 : R / d; out[0] = qx + (d < 1e-3 ? R : dx * k); out[1] = qz + dz * k; x = out[0]; z = out[1]; hit = true; } } return hit; }
  setQuality(mode) {
    this.cap = mode === 'cinema' ? 64 : mode === 'fast' ? 18 : 44;
    for (const k in this.types || {}) for (const l of this.types[k].lods) l.mesh.castShadow = mode !== 'fast';
    if (mode === 'cinema' && this.ready && !this._sharpened && this.names) {
      this._sharpened = true;
      this._maps(1024);
    }
  }
  dispose() {
    this._propGrid = null;
    const reg = this.engine.npcRegistry;
    if (reg) { for (const id of this._regActiveIds) reg.setActive(id, false); this._regActiveIds.clear(); }
    this._regNextIds.clear();
    for (const k in this.types || {}) { const t = this.types[k]; t.mat.dispose(); t.dm.dispose(); for (const l of t.lods) l.mesh.geometry.dispose(); }
    this.maps?.albedo.dispose(); this.maps?.normal.dispose(); this.u.uBones.value?.dispose(); this.group.removeFromParent();
  }
}
