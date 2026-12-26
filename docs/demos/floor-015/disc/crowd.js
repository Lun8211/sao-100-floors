// 外圈居民：約九百個站位，只畫玩家附近的數十人。骨架動作先烘成貼圖，同一種人一次繪製。
// 模型沿用第 24 層鎮民與共用 NPC（tools 減面後打包成 data/people.bin），不另外下載原始檔。
// ai_assisted: true · human_reviewed: false
import * as THREE from 'three';
import { loadTextureArray } from './tex-array.js';
import { gunzip, walkHeight, fieldHeight, pushOut } from './field.js';
import { treeBlocks } from './flora.js';
import { applyAir } from './air.js';
import {
  DEFAULT_RADIUS, SPEARMAN_RADIUS, PRIO, UNRIGGED_LOOKS,
  actorRadius, buildRoute, createWalkerState, stepWalker, findFreeRoutePoint,
  createSeededRng, hashString
} from '../npc-walk.js';
const SC = 4 / 32767, JW = 54, _p = new Float64Array(2), T2 = Math.PI * 2;
const GUARD = ['gateguard', 'spearman', 'gateguard'], FOLK = ['crowd_f1', 'crowd_m1', 'crowd_f2', 'crowd_m2', 'ferry', 'crowd_m1', 'herbalist', 'crowd_f1'];
const ROLE = { guard: GUARD, merchant: ['merchant', 'alchemist', 'matron', 'merchant', 'baker'], buyer: FOLK, crowd: FOLK, walk: ['crowd_f1', 'crowd_m1', 'ferry', 'crowd_f2', 'crowd_m2', 'merchant', 'herbalist'], porter: ['porter'], farmer: ['crowd_m1', 'herbalist', 'crowd_f1', 'fisher', 'crowd_m2'], elder: ['elder'], matron: ['matron'], fisher: ['fisher'], kid: ['child'], cook: ['baker'], salter: ['crowd_m2', 'fisher', 'crowd_m1', 'crowd_f2'] };
const RAID = new Set(['vanguard', 'southgate', 'northpass', 'beaconhill', 'rivetpost']), RAIDERS = { guard: ['gateguard', 'knight', 'spearman'], crowd: ['knight', 'ranger', 'smith', 'knight'], buyer: ['ranger', 'knight'], walk: ['spearman'], elder: ['knight'], merchant: ['alchemist'] };
const SCENES = new Set(['market', 'plaza', 'saltworks', 'cave']); // 場景模型到齊才放人，免得站在半空中
const CLOTH = [[1, 1, 1], [0.86, 0.80, 0.70], [0.72, 0.78, 0.86], [0.92, 0.74, 0.62], [0.74, 0.82, 0.68], [0.82, 0.72, 0.80], [0.66, 0.66, 0.68], [1.0, 0.90, 0.72]];
const hash = (a, b) => { let h = Math.imul((a * 91) | 0, 374761393) ^ Math.imul((b * 91) | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// N2: 8 named residents whose looks have 0 joints stay in original look & turn toward 2-4 work directions
const UNRIGGED_NAMED_WORK = {
  northpass:  [['brazier'], ['s_northpass', 'banner_red'], ['crate', 'crate_stack'], ['bench', 'barrel_water']],
  quenchyard: [['barrel_water'], ['brazier', 'campfire'], ['minecart', 'crate_stack'], ['stall_gear', 'notice_board']],
  southgate:  [['s_seawall', 's_keep'], ['brazier'], ['stall_gear', 'crate_stack'], ['barrel_water', 'lamp_post']],
  hunters:    [['drying_rack', 'stall_gear'], ['campfire'], ['s_huntlodge', 'tent'], ['log_stack', 'fence_wattle']],
  gullcliff:  [['s_gullhide', 'gull'], ['cliff', 'lamp_post'], ['crate', 'barrel'], ['bench', 'sack_pile']],
  vanguard:   [['s_camp', 'banner_red'], ['campfire', 'brazier'], ['stall_gear', 'crate_stack'], ['tent', 'notice_board']],
  beaconhill: [['s_beacon', 'brazier'], ['log_stack', 'crate'], ['banner_orange', 'lamp_post'], ['bench', 'barrel_water']],
  eastrim:    [['s_eastgate', 'banner_blue'], ['brazier', 'lamp_post'], ['notice_board', 'crate_stack'], ['barrel_water', 'bench']]
};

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
    this.engine = engine; this.base = base; this.tex = tex; this.group = new THREE.Group(); this.group.name = 'disc-crowd'; this.ready = false; this.list = npcs.map((q, idx) => Object.assign(q, { idx: q.idx ?? idx, r: hash(q.x, q.z), r2: hash(q.z, q.x + 7) })); this.active = []; this._t = -1; this.uPA = { value: null }; this.uPN = { value: null }; this.cap = 44; this.u = { uTime: { value: 0 }, uBones: { value: null }, uCloth: { value: CLOTH.map((c) => new THREE.Vector3(...c)) } };
    this._regActiveIds = new Set();
    this._propGrid = null;
    this._scenePropsLoaded = new Set();
    this._scenePropsReady = false;
    this._freeOut = { s: 0, x: 0, z: 0, y: 0, found: false };
    this._stepCtx = { registry: null, isWalkable: null, playerPos: null, talkingToPlayer: false, stopNearPlayerDist: 3.2, coarse: false, maxStep: 0.24 };
  }
  async load() {
    const buf = (await gunzip(new URL('people.bin', this.base))).buffer, dv = new DataView(buf), n = dv.getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), B = 4 + n; let rows = 0; for (const h of head) { h.row = rows; rows += h.frames; }
    const bones = new Uint16Array(JW * rows * 4); for (const h of head) if (h.F) { const s = new Uint16Array(buf, B + h.F[0], h.F[1]), w = h.joints * 12; for (let f = 0; f < h.frames; f++) bones.set(s.subarray(f * w, f * w + w), (h.row + f) * JW * 4); }
    const bt = new THREE.DataTexture(bones, JW, rows, THREE.RGBAFormat, THREE.HalfFloatType); bt.needsUpdate = true; this.u.uBones.value = bt; this.names = head.map((h) => `people/${h.name}`); await this._maps(512);
    this.types = {}; head.forEach((h, layer) => { this.types[h.name] = this._type(h, buf, B, layer); });
    for (const q of this.list) this._cast(q);
    this._assignUnnamedGuardLooks();
    await this._loadSceneProps();
    this.ready = true; return this;
  }
  async _maps(size) { const tx = await loadTextureArray({ renderer: this.engine.renderer, base: this.tex, names: this.names, size, threads: 3 }), old = this.maps; this.maps = tx; this.uPA.value = tx.albedo; this.uPN.value = tx.normal; old?.albedo.dispose(); old?.normal.dispose(); }
  sharpen() { return this._maps(1024); }
  _cast(q) {
    const raid = RAID.has(q.site) && RAIDERS[q.role], pool = (q.site === 'quenchyard' && (q.role === 'merchant' || q.role === 'crowd') ? ['smith', 'crowd_m2'] : raid) || ROLE[q.role] || FOLK; q.type = q.look || pool[Math.floor(q.r * pool.length) % pool.length]; q.sc = 0.94 + 0.11 * q.r2; q.cloth = q.type.startsWith('crowd') ? Math.floor(q.r2 * CLOTH.length) : 0; q.yaw = q.ry || 0;
    q._radius = this._actorRadius(q);
  }
  _actorRadius(q) {
    return actorRadius({ look: q.type, role: q.role });
  }
  /** N2: keep >=1 stationed gateguard per site, camp knight/ranger stationary, extra patrolling guards -> spearman */
  _assignUnnamedGuardLooks() {
    const gateKeeperBySite = new Map();
    for (let i = 0; i < this.list.length; i++) {
      const q = this.list[i];
      if (q.named && q.type === 'gateguard') gateKeeperBySite.set(q.site, q);
    }
    for (let i = 0; i < this.list.length; i++) {
      const q = this.list[i];
      if (q.named || q.role !== 'guard') continue;
      if (q.type === 'knight' || q.type === 'ranger' || q.type === 'shieldguard') {
        q._stationedSentry = true;
        continue;
      }
      const siteKey = q.site || `cell_${Math.round(q.x / 40)}_${Math.round(q.z / 40)}`;
      if (!gateKeeperBySite.has(siteKey)) {
        q.type = 'gateguard';
        q._stationedSentry = true;
        gateKeeperBySite.set(siteKey, q);
      } else if (q.type === 'gateguard') {
        q.type = 'spearman';
        q._stationedSentry = false;
        q._radius = SPEARMAN_RADIUS;
      }
    }
  }
  _addPropToGrid(grid, kind, x, y, z) {
    if (!kind || !Number.isFinite(x) || !Number.isFinite(z)) return;
    const gx = Math.floor(x / 32), gz = Math.floor(z / 32);
    const key = `${gx},${gz}`;
    let arr = grid.get(key);
    if (!arr) { arr = []; grid.set(key, arr); }
    arr.push({ kind, x, y: Number.isFinite(y) ? y : 0, z });
  }
  async _loadSceneProps() {
    if (this._scenePropsReady) return;
    const grid = this._ensurePropGrid();
    const pl = this.engine.disc?.placer;
    if (!pl?.index?.scenes) { this._scenePropsReady = true; return; }
    const M = new THREE.Matrix4(), T = new THREE.Matrix4(), W = new THREE.Matrix4();
    const matOf = (x, y, z, ry, s, o) => {
      const c = Math.cos(ry) * s, sn = Math.sin(ry) * s;
      return o.set(c, 0, sn, x, 0, s, 0, y, -sn, 0, c, z, 0, 0, 0, 1);
    };
    const m12 = (a, o) => o.set(a[0], a[1], a[2], a[3], a[4], a[5], a[6], a[7], a[8], a[9], a[10], a[11], 0, 0, 0, 1);
    const expandNested = (name, mat, depth) => {
      this._addPropToGrid(grid, name, mat.elements[12], mat.elements[13], mat.elements[14]);
      const P = pl.props?.[name];
      if (!P || depth >= 4) return;
      for (const [child, a] of P.i || []) {
        const cm = new THREE.Matrix4().multiplyMatrices(mat, m12(a, new THREE.Matrix4()));
        expandNested(child, cm, depth + 1);
      }
    };
    for (const key of SCENES) {
      if (this._scenePropsLoaded.has(key)) continue;
      const sc = pl.index.scenes[key];
      if (!sc) continue;
      try {
        const res = await fetch(new URL(`scene_${key}.json`, this.base));
        if (!res.ok) continue;
        const d = await res.json();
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
    this._scenePropsReady = true;
  }
  _ensurePropGrid() {
    if (this._propGrid) return this._propGrid;
    const grid = new Map();
    const pl = this.engine.disc?.placer;
    if (pl?.place) {
      const N = pl.place.names || [];
      const props = pl.props || {};
      const M = new THREE.Matrix4();
      const matOf = (x, y, z, ry, s, o) => {
        const c = Math.cos(ry) * s, sn = Math.sin(ry) * s;
        return o.set(c, 0, sn, x, 0, s, 0, y, -sn, 0, c, z, 0, 0, 0, 1);
      };
      const m12 = (a, o) => o.set(a[0], a[1], a[2], a[3], a[4], a[5], a[6], a[7], a[8], a[9], a[10], a[11], 0, 0, 0, 1);
      const expand = (name, mat, depth) => {
        this._addPropToGrid(grid, name, mat.elements[12], mat.elements[13], mat.elements[14]);
        const P = props[name];
        if (!P || depth >= 4) return;
        for (const [child, a] of P.i || []) {
          const cm = new THREE.Matrix4().multiplyMatrices(mat, m12(a, new THREE.Matrix4()));
          expand(child, cm, depth + 1);
        }
      };
      for (const [k, x, y, z, ry, s] of pl.place.inst || []) {
        const name = N[k];
        if (!name) continue;
        matOf(x, y, z, ry, s, M);
        expand(name, M, 0);
      }
      for (const [name, x, z] of pl.place.boats || []) {
        this._addPropToGrid(grid, name, x, fieldHeight(x, z), z);
      }
      for (const sp of pl.spots || []) {
        if (sp.prefab) this._addPropToGrid(grid, sp.prefab, sp.x, sp.y, sp.z);
      }
    }
    this._propGrid = grid;
    return grid;
  }
  _queryProps(x, z, radius = 22) {
    const grid = this._ensurePropGrid();
    const out = [];
    const r2 = radius * radius;
    const x0 = Math.floor((x - radius) / 32), x1 = Math.floor((x + radius) / 32);
    const z0 = Math.floor((z - radius) / 32), z1 = Math.floor((z + radius) / 32);
    for (let gx = x0; gx <= x1; gx++) {
      for (let gz = z0; gz <= z1; gz++) {
        const arr = grid.get(`${gx},${gz}`);
        if (!arr) continue;
        for (let i = 0; i < arr.length; i++) {
          const p = arr[i];
          const dx = p.x - x, dz = p.z - z;
          const d2 = dx * dx + dz * dz;
          if (d2 <= r2) out.push({ kind: p.kind, x: p.x, y: p.y, z: p.z, d: Math.sqrt(d2) });
        }
      }
    }
    out.sort((a, b) => a.d - b.d);
    return out;
  }
  _type(h, buf, B, layer) {
    const A = (T, k, s, norm) => new THREE.BufferAttribute(new T(buf, B + h[k][0], h[k][1]), s, norm), big = h.n > 65535, attrs = { position: A(Int16Array, 'P', 4, false), normal: A(Int8Array, 'N', 4, true), uv: A(Uint16Array, 'U', 2, true), aJ: A(Uint8Array, 'J', 4, false), aW: A(Uint8Array, 'W', 4, true) };
    const uni = { ...this.u, uJ: { value: h.joints }, uH0: { value: h.h }, uPA: this.uPA, uPN: this.uPN, uLayer: { value: layer } }, mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }); mat.name = 'disc-crowd'; const real = !h.joints;
    const vs = (s) => { Object.assign(s.uniforms, uni); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform vec3 uCloth[${CLOTH.length}];\n${VERT}`); };
    mat.onBeforeCompile = (s) => { vs(s); applyAir(s, 'vPw'); s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal, pp = position; person(pp, objectNormal);').replace('#include <begin_vertex>', 'vec3 transformed = pp;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nprecision highp sampler2DArray; uniform sampler2DArray uPA, uPN; uniform float uLayer, uJ; varying vec2 vUv2; varying vec3 vPw, vCl; float gR2;')
        .replace('#include <map_fragment>', /* glsl */`{ vec4 a = texture(uPA, vec3(vUv2, uLayer)); vec3 c = a.rgb; float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b)), sat = (mx - mn) / max(mx, 0.001), skin = step(c.b, c.g) * step(c.g, c.r) * smoothstep(0.30, 0.42, c.r) * smoothstep(0.12, 0.22, sat) * (1.0 - smoothstep(0.62, 0.78, sat)); float l = dot(c, vec3(0.3, 0.59, 0.11));
          if (uJ > 0.5) { vec3 k = mix(vec3(l), c, 0.62) * vCl * 0.74; k = mix(k, k * 0.72, smoothstep(0.55, 0.9, l)); c = mix(k, c * 0.80, skin); } diffuseColor.rgb = c; gR2 = clamp(a.a, 0.2, 1.0); }`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gR2;')
        .replace('#include <normal_fragment_maps>', real ? /* glsl */`{ vec2 nx = texture(uPN, vec3(vUv2, uLayer)).rg * 2.0 - 1.0; vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vUv2), s1 = dFdy(vUv2); vec3 a1 = cross(q1, normal), b1 = cross(normal, q0), Tn = a1 * s0.x + b1 * s1.x, Bn = a1 * s0.y + b1 * s1.y; float d1 = max(dot(Tn, Tn), dot(Bn, Bn)), k1 = d1 == 0.0 ? 0.0 : inversesqrt(d1); normal = normalize(Tn * nx.x * k1 - Bn * nx.y * k1 + normal * sqrt(max(0.05, 1.0 - dot(nx, nx)))); }` : ''); };
    mat.customProgramCacheKey = () => `f015-disc-crowd-${real ? 1 : 0}-1`;
    const dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); dm.onBeforeCompile = (s) => { vs(s); s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position, pn = vec3(0.0, 1.0, 0.0); person(transformed, pn);'); if (!/attribute vec2 uv|USE_UV/.test(s.vertexShader)) s.vertexShader = s.vertexShader; }; dm.customProgramCacheKey = () => 'f015-disc-crowd-d-1';
    const cap = 24, lods = ['I0', 'I1'].map((k) => { const g = new THREE.InstancedBufferGeometry(); for (const a in attrs) g.setAttribute(a, attrs[a]); g.setIndex(new THREE.BufferAttribute(new (big ? Uint32Array : Uint16Array)(buf, B + h[k][0], h[k][1]), 1)); const mk = (s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(s, a); return a; }; const o = { P: mk('iP'), A: mk('iA'), B: mk('iB'), n: 0 }; g.instanceCount = 0; const me = o.mesh = new THREE.Mesh(g, mat); me.customDepthMaterial = dm; me.frustumCulled = false; me.castShadow = true; me.receiveShadow = true; me.visible = false; me.name = `disc-crowd-${h.name}-${k}`; me.matrixAutoUpdate = false; this.group.add(me); return o; });
    return { h, lods, cap, mat, dm };
  }
  _free(x, y, z, rad = 0.35, site = '') {
    const h = walkHeight(x, z, y + 0.7);
    if (!Number.isFinite(h) || Math.abs(h - y) > 0.55) return null;
    if (h < 19 && fieldHeight(x, z) < 19 && h - fieldHeight(x, z) < 0.3 && site !== 'saltworks') return null;
    if (pushOut(x, z, h, Math.max(0.32, rad), _p) || treeBlocks(x, z, 0.45)) return null;
    return h;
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
    const workSpecs = q.named && UNRIGGED_NAMED_WORK[q.site];
    if (workSpecs) {
      for (let i = 0; i < workSpecs.length; i++) {
        const kinds = workSpecs[i];
        const hit = nearby.find((p) => p.d > 0.9 && kinds.some((k) => p.kind === k || p.kind.startsWith(k)));
        if (hit) {
          looks.push({ x: hit.x, z: hit.z, yaw: Math.atan2(hit.x - q.x, hit.z - q.z), dwell: 6.5, dwellVar: 4.5 });
        }
      }
    }
    if (looks.length < 2) {
      for (let i = 0; i < nearby.length && looks.length < 3; i++) {
        const p = nearby[i];
        if (p.d < 1.2 || p.d > 16) continue;
        const a = Math.atan2(p.x - q.x, p.z - q.z);
        if (looks.some((l) => Math.abs(Math.atan2(Math.sin(l.yaw - a), Math.cos(l.yaw - a))) < 0.45)) continue;
        looks.push({ x: p.x, z: p.z, yaw: a, dwell: 6, dwellVar: 5 });
      }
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
    const ws = createWalkerState({
      id: `disc:${q.idx}`,
      group: 'disc',
      x: q.x,
      y: q.y0,
      z: q.z,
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
    const reg = this.engine.npcRegistry;
    if (!isStat && ws.route && reg) {
      const check = (tx, ty, tz, rad) => this._free(tx, ty, tz, rad, q.site);
      findFreeRoutePoint(ws.route, ws.s, q.y0, q._radius, ws.id, reg, check, this._freeOut);
      if (this._freeOut.found) {
        ws.s = this._freeOut.s;
        ws.x = this._freeOut.x;
        ws.z = this._freeOut.z;
        ws.y = this._freeOut.y;
      } else {
        const gh = this._free(ws.x, q.y0, ws.z, q._radius, q.site);
        if (gh !== null) ws.y = gh;
      }
    }
    q._walkState = ws;
    q.path = isStat ? null : ws.route;
    q.wx = ws.x; q.wy = ws.y; q.wz = ws.z; q.cy = ws.y;
  }
  /** N2: Strictly keep unrigged looks stationary (0 displacement); build npc-walk.js route for active walkers & patrolling spearmen */
  _route(q) {
    this._groundHome(q);
    q._radius = this._actorRadius(q);

    // Hard N2 guard: unrigged looks (knight, ranger, alchemist, gateguard, shieldguard, smith) NEVER walk
    if (this._isUnrigged(q)) {
      this._attachWalker(q, { stationary: true });
      return;
    }

    const canWalkN2 = !q.named && (
      q.role === 'walk' ||
      (q.role === 'kid' && q.r > 0.4) ||
      (q.role === 'porter' && q.r2 > 0.5) ||
      (q.role === 'guard' && q.type === 'spearman' && !q._stationedSentry)
    );
    if (!canWalkN2) {
      this._attachWalker(q, { stationary: true });
      return;
    }

    let best = null;
    for (let k = 0; k < 8; k++) {
      const a = (q.ry || 0) + (k * Math.PI) / 8, c = Math.sin(a), s = Math.cos(a), end = [0, 0];
      for (const [i, dir] of [[0, 1], [1, -1]]) {
        let y = q.y0, d = 0;
        while (d < 10.5) {
          const h = this._free(q.x + c * dir * (d + 0.55), y, q.z + s * dir * (d + 0.55), q._radius, q.site);
          if (h === null) break;
          y = h; d += 0.55;
        }
        end[i] = Math.max(0, d - 0.55);
      }
      const L = end[0] + end[1];
      if (!best || L > best.L + 1) best = { L, c, s, e: end };
      if (L > 13) break;
    }
    if (!best || best.L <= 3) {
      this._attachWalker(q, { stationary: true });
      return;
    }

    const ax = q.x - best.c * best.e[1], az = q.z - best.s * best.e[1];
    const bx = q.x + best.c * best.e[0], bz = q.z + best.s * best.e[0];
    const spd = q.role === 'kid' ? 1.55 : q.role === 'guard' ? 0.96 : (0.88 + 0.28 * q.r2);
    const route = buildRoute({
      id: `disc:${q.idx}`,
      waypoints: [
        { x: ax, z: az, dwell: 2.0 + 3.5 * q.r2, clip: 'Idle' },
        { x: q.x, z: q.z, dwell: 0 },
        { x: bx, z: bz, dwell: 2.0 + 3.5 * q.r, clip: 'Idle' }
      ],
      loop: false,
      speed: spd,
      cornerRadius: 1.0
    });
    this._attachWalker(q, { route, stationary: false, startPhase: q.r });
  }
  _select(px, py, pz) {
    const A = this._cand ??= [], S = this.engine.disc.placer.scenes; A.length = 0;
    const nextIds = new Set();
    for (const q of this.list) {
      const d = (q.x - px) ** 2 + (q.z - pz) ** 2;
      if (d < 5200 && Math.abs(q.y - py) < 40 && (!SCENES.has(q.site) || S[q.site]?.near)) { q.d = d; A.push(q); }
      else q.on = false;
    }
    A.sort((a, b) => a.d - b.d);
    if (A.length > this.cap) { for (let i = this.cap; i < A.length; i++) A[i].on = false; A.length = this.cap; }
    const reg = this.engine.npcRegistry;
    // Pass 1: pre-ground and register every newly visible stationary / unrigged resident FIRST
    // so walking NPCs never pick a spawn point on top of a standing resident.
    for (const q of A) {
      const id = `disc:${q.idx}`;
      nextIds.add(id);
      if (q.y0 === undefined) {
        this._groundHome(q);
        q._radius = this._actorRadius(q);
      }
      const likelyStat = this._isUnrigged(q) || (q._walkState ? q._walkState.stationary : (
        q.named || !(
          q.role === 'walk' ||
          (q.role === 'kid' && q.r > 0.4) ||
          (q.role === 'porter' && q.r2 > 0.5) ||
          (q.role === 'guard' && q.type === 'spearman' && !q._stationedSentry)
        )
      ));
      if (likelyStat && reg) {
        reg.upsert(id, {
          group: 'disc', x: q.wx ?? q.x, y: q.wy ?? q.y0 ?? q.y, z: q.wz ?? q.z,
          yaw: q.yaw, r: q._radius ?? DEFAULT_RADIUS,
          priority: PRIO.STATIONARY, stationary: true, unrigged: this._isUnrigged(q),
          look: q.type, role: q.role, site: q.site, moving: false, active: true
        });
      }
    }
    // Pass 2: build/re-enter routes with full registry awareness and register every active resident
    for (const q of A) {
      const id = `disc:${q.idx}`;
      if (!q.on) {
        q.on = true;
        if (q._walkState === undefined) this._route(q);
        else if (q._walkState && !q._walkState.stationary && q._walkState.route && reg) {
          const ws = q._walkState;
          const check = (tx, ty, tz, rad) => this._free(tx, ty, tz, rad, q.site);
          findFreeRoutePoint(ws.route, ws.s, ws.y, q._radius, ws.id, reg, check, this._freeOut);
          if (this._freeOut.found) {
            ws.s = this._freeOut.s; ws.x = this._freeOut.x; ws.z = this._freeOut.z; ws.y = this._freeOut.y;
          }
          q.wx = ws.x; q.wy = ws.y; q.wz = ws.z;
        }
        q.clip = 'Idle'; q.ct = q.r * 9;
      }
      if (reg) {
        const ws = q._walkState;
        reg.upsert(id, {
          group: 'disc', x: q.wx ?? q.x, y: q.wy ?? q.y0 ?? q.y, z: q.wz ?? q.z,
          yaw: q.yaw, r: q._radius ?? DEFAULT_RADIUS,
          priority: ws ? ws.priority : PRIO.STATIONARY,
          stationary: ws ? ws.stationary : true,
          unrigged: ws ? ws.unrigged : this._isUnrigged(q),
          look: q.type, role: q.role, site: q.site,
          moving: Boolean(ws?.wantMove), active: true
        });
      }
    }
    if (reg) {
      for (const oldId of this._regActiveIds) {
        if (!nextIds.has(oldId)) reg.setActive(oldId, false);
      }
    }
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
    for (const k in this.types) for (const l of this.types[k].lods) l.n = 0;

    for (const q of this.active) {
      const T = this.types[q.type], C = T.h.clips;
      const ws = q._walkState;
      const actorId = `disc:${q.idx}`;
      const isTalking = talkingId === actorId;
      const curX = ws ? ws.x : (q.wx ?? q.x);
      const curY = ws ? ws.y : (q.wy ?? q.y0);
      const curZ = ws ? ws.z : (q.wz ?? q.z);
      const vzPre = m[2] * curX + m[6] * (curY + 1) + m[10] * curZ + m[14];
      ctx.talkingToPlayer = isTalking;
      ctx.coarse = vzPre > 6;
      ctx.isWalkable = (tx, ty, tz, rad) => this._free(tx, ty, tz, rad, q.site);

      if (ws) {
        stepWalker(ws, dt, ctx);
      }

      const x = ws ? ws.x : q.x;
      const y = ws ? ws.y : q.y0;
      const z = ws ? ws.z : q.z;
      const yaw = ws ? ws.yaw : q.yaw;
      let clip = ws ? ws.clip : 'Idle';
      const rate = clip === 'Walk' && ws ? Math.max(0.45, ws.speed / 1.15) : 1;
      const dx = p.x - x, dz = p.z - z, pd = Math.hypot(dx, dz), close = isTalking || (pd < 3.2 && Math.abs(p.y - y) < 2.2);

      if (clip === 'Idle' && (close || ((q.role === 'merchant' || q.role === 'crowd' || q.role === 'buyer') && Math.sin(now * 0.21 + q.r * 40) > 0.1)) && C.Talk) clip = 'Talk';
      if (close && C.Wave && q.role !== 'guard' && Math.sin(now * 0.5 + q.r * 9) > 0.55) clip = 'Wave';
      if (!C[clip]) clip = 'Idle';

      q.yaw = yaw; q.wx = x; q.wz = z; q.wy = y;
      if (clip !== q.clip && C[clip]) { q.clip = clip; q.ct = clip === 'Idle' ? q.r * 4 : 0; }

      const vz = m[2] * x + m[6] * (y + 1) + m[10] * z + m[14]; if (vz > 4) continue; // 相機後方不送繪製
      const d = Math.hypot(x - cam.position.x, z - cam.position.z), L = T.lods[d < 17 ? 0 : 1]; if (L.n >= T.cap) continue; const o = L.n++ * 4, F = C[q.clip] || C.Idle; let f0 = 0, f1 = 0, fr = 0; if (F) { q.ct += dt * rate; const f = ((q.ct % F[2]) / F[2]) * F[1]; f0 = Math.floor(f); fr = f - f0; f1 = (f0 + 1) % F[1]; f0 += T.h.row + F[0]; f1 += T.h.row + F[0]; }
      const a = L.P.array, b = L.A.array, c = L.B.array; a[o] = x; a[o + 1] = y - 0.01; a[o + 2] = z; a[o + 3] = q.yaw; b[o] = f0; b[o + 1] = f1; b[o + 2] = fr; b[o + 3] = 0; c[o] = q.cloth; c[o + 1] = q.sc; c[o + 2] = 0; c[o + 3] = q.r;
    }
    for (const k in this.types) for (const l of this.types[k].lods) { l.mesh.visible = l.n > 0; l.mesh.geometry.instanceCount = l.n; if (l.n) for (const a of [l.P, l.A, l.B]) { a.clearUpdateRanges(); a.addUpdateRange(0, l.n * 4); a.needsUpdate = true; } }
  }
  /** 玩家不會穿過人 */
  push(x, z, y, r, out) { let hit = false; for (const q of this.active) { const qx = q.wx ?? q.x, qz = q.wz ?? q.z, dx = x - qx, dz = z - qz, d = Math.hypot(dx, dz), R = r + (q._radius ?? 0.35); if (d < R && Math.abs(y - (q.wy ?? q.y)) < 1.4) { const k = d < 1e-3 ? 1 : R / d; out[0] = qx + (d < 1e-3 ? R : dx * k); out[1] = qz + dz * k; x = out[0]; z = out[1]; hit = true; } } return hit; }
  setQuality(mode) { this.cap = mode === 'cinema' ? 64 : mode === 'fast' ? 18 : 44; for (const k in this.types || {}) for (const l of this.types[k].lods) l.mesh.castShadow = mode !== 'fast'; }
  dispose() {
    const reg = this.engine.npcRegistry;
    if (reg) { for (const id of this._regActiveIds) reg.setActive(id, false); this._regActiveIds.clear(); }
    for (const k in this.types || {}) { const t = this.types[k]; t.mat.dispose(); t.dm.dispose(); for (const l of t.lods) l.mesh.geometry.dispose(); }
    this.maps?.albedo.dispose(); this.maps?.normal.dispose(); this.u.uBones.value?.dispose(); this.group.removeFromParent();
  }
}
