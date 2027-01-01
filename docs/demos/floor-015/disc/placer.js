// 把 place.json（聚落、道路、峽谷壁、野外小景）與四個主場景展開成批次繪製清單，並把碰撞與平台交給 field。
// ai_assisted: true · human_reviewed: true
import { propTone } from '../impact-sounds.js';
import { poolSampler } from '../water-motion.js';
import { markOf, mountFor } from './standards.js';
import { dyes } from './regional-craft.js';
import { abutments } from './harbor-fittings.js';
import { marketDeck, oldQuaySolid } from './market-stairs.js';
import { southQuay, rockWalls, onSouthQuay } from './south-quay.js';
import { seatPans, panBase } from './salt-terrace.js';
import { sceneCliffs, castSceneCliffs } from './scene-cliffs.js';
import { castCliff } from './cliff.js';
import { seat } from './seat.js';
import { Fixtures } from './fixtures.js';
import { LIVE } from './herd.js';
import * as THREE from 'three';
import { loadPacks } from './pack.js';
import { KitLibrary, KitBatch } from './kit-batch.js';
import { createPoolMaterial, createFallMaterial, outletSpray } from './fluids.js';
import { addWalkTriangle, addCollider, fieldHeight, isPlazaRiser, siteAt } from './field.js';
export const SCENE_KEYS = ['market', 'plaza', 'saltworks', 'cave'];
const v = new THREE.Vector3(), M = new THREE.Matrix4(), T = new THREE.Matrix4(), IDENT = new THREE.Matrix4();
const matOf = (x, y, z, ry, s = 1, o = new THREE.Matrix4()) => { const c = Math.cos(ry) * s, q = Math.sin(ry) * s; return o.set(c, 0, q, x, 0, s, 0, y, -q, 0, c, z, 0, 0, 0, 1); };
const m12 = (a, o = new THREE.Matrix4()) => o.set(a[0], a[1], a[2], a[3], a[4], a[5], a[6], a[7], a[8], a[9], a[10], a[11], 0, 0, 0, 1);
const json = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(`${u} ${r.status}`); return r.json(); };
/** 沒有手工碰撞的小物件，依模型實際尺寸自動產生：圓柱取短邊、長條沿長邊。數字是縮放比例。 */
const AUTO = { cyl: { well: 0.8, barrel: 0.9, barrel_water: 0.9, barrel_salt: 0.9, hay_stack: 0.82, bee_skep: 0.8, boulder: 0.8, boulder_big: 0.8, boulder_dark: 0.8, brazier: 0.7, gravestone: 0.9, milestone: 0.8, sack_pile: 0.7, crate: 0.95, jar_group: 0.7, salt_pile_big: 0.6, tent: 0.72, table_set: 0.55, winch: 0.7, donkey: 1, donkey_plain: 1 }, seg: { fence: 1, fence_wattle: 1, stone_wall: 1, stone_wall_broken: 1, notice_board: 0.6, crate_stack: 0.85, log_stack: 0.9, cart_empty: 0.7, cart_sacks: 0.7, table: 0.9, sack_wall: 0.9, boat_row: 0.7, wheelbarrow: 0.7, drying_rack: 0.5, fish_table: 0.85, minecart: 0.9, shelf_wares: 0.9, chest: 0.9, shrine: 0.8, stone_bridge: 0 } };
const autoSolid = (n, lib) => {
  if (n.startsWith('stall_')) return [{ k: 'seg', a: [-1.35, 0.68], b: [1.35, 0.68], y: [0, 1.1], t: 0.4 }]; if (n === 'ruin_arch') return [-1.9, 1.9].map((x) => ({ k: 'cyl', c: [x, 0], r: 0.52, y: [0, 3.6] })); if (n === 'lamp_post' || n === 'signpost' || n.startsWith('banner_')) return [{ k: 'cyl', c: [0, 0], r: 0.1, y: [0, 2.4] }];
  const cyl = AUTO.cyl[n], seg = AUTO.seg[n], G = (cyl || seg) && Object.values(lib.models.get(n) || {})[0]; if (!G) return null; const [cx, , cz] = G.c, [w, , d] = G.ext, y = [G.off[1], G.off[1] + G.ext[1] * 0.9];
  if (cyl) return [{ k: 'cyl', c: [cx, cz], r: Math.min(w, d) / 2 * cyl, y }]; const t = Math.max(0.12, Math.min(w, d) / 2 * seg), L = Math.max(0, Math.max(w, d) / 2 - t); return [w > d ? { k: 'seg', a: [cx - L, cz], b: [cx + L, cz], y, t } : { k: 'seg', a: [cx, cz - L], b: [cx, cz + L], y, t }];
};
/** [x, z, 半徑, 低, 高] 或 [x1, z1, x2, z2, 半徑, 低, 高] */
const thin = (e) => (e.length === 5 ? { k: 'cyl', c: [e[0], e[1]], r: e[2], y: [e[3], e[4]] } : { k: 'seg', a: [e[0], e[1]], b: [e[2], e[3]], t: e[4], y: [e[5], e[6]] });
export class DiscPlacer {
  /** thin：零件庫用的材質，細物件會讓出視線。會挖洞的材質讓顯示卡少做遮擋剔除，所以主場景的建築與會動的物件用一般的 material。 */
  constructor({ data, models, kitU, material, thin = material, breakables = null, onCrowns = null }) { this.onCrowns = onCrowns; this.breakables = breakables; this.fixtures = new Fixtures(kitU); this.thin = thin; this.data = data; this.models = models; this.kitU = kitU; this.material = material; this.group = new THREE.Group(); this.group.name = 'disc-placed'; this.group.add(this.fixtures.group); this.batches = []; this.lights = []; this.npcs = []; this.boats = []; this.spots = []; this.scenes = {}; this._sceneJsonCache = Object.create(null); this.mats = { pool: createPoolMaterial(kitU), clear: createPoolMaterial(kitU, { salt: 0 }), fall: createFallMaterial(kitU) }; }
  async _sceneJson(key) {
    if (this._sceneJsonCache[key]) return this._sceneJsonCache[key];
    const d = await json(new URL('scene_' + key + '.json', this.data));
    return this._sceneJsonCache[key] = key === 'market' ? marketDeck(d) : d;
  }
  _fluid(cls, prop) { return /fall/.test(cls) ? 'fall' : /water/.test(cls) ? (prop ? 'clear' : 'pool') : 'kit'; }
  async load() {
    const [index, props, place, solid, farm] = await Promise.all([json(new URL('packs.json', this.models)), json(new URL('props.json', this.data)), json(new URL('place.json', this.data)), json(new URL('solid.json', this.data)), json(new URL('livestock.json', this.data))]); this.farm = farm; this.index = index; this.props = props; this.place = place;
    this.lib = new KitLibrary(await loadPacks(index.props.map((f) => new URL(f, this.models).href))); const out = [], N = place.names; for (const n in props) if (!props[n].c) { const c = autoSolid(n, this.lib); if (c) props[n].c = c; }
    this.beds = [];
    this.shellVersion = 0;
    this.marked = new Map();
    solid.at = solid.at.filter(e => !oldQuaySolid(index.scenes.market.at,e));
    // solid.json：貼著實際模型補上的障礙（props 為道具局部座標，at 為世界座標）
    this.tones=new WeakMap();
    for(const [name,prop] of Object.entries(props)) {
      const tone=propTone(name);
      if(tone) this.tones.set(prop,tone);
    }
    for (const n in solid.props) if (props[n]) props[n].c = [...(props[n].c || []), ...solid.props[n].map(thin)];
    this._solid({ c: solid.at.filter(e => !isPlazaRiser(index.scenes.plaza.at, e)).map(thin) }, IDENT);
    seatPans(place, fieldHeight);
    const basin = panBase();
    for (const [k, x, y, z, ry, s] of place.inst) {
      if (LIVE.has(N[k])) continue;
      matOf(x, y, z, ry, s, M);
      if (N[k] !== 'pan_low') {
        const G = Object.values(this.lib.models.get(N[k]) || {})[0];
        seat(N[k], M.elements, G ? Math.max(G.ext[0], G.ext[2]) / 2 : 0.6);
      }
      this._expand(N[k], M, 1, 0, out);
      this._solid(props[N[k]], M);
      if (N[k] === 'pan_low') this._solid(basin, M);
    }
    for (const [n, x, z, ry, s] of farm.props) { matOf(x, fieldHeight(x, z), z, ry, s, M); const G = Object.values(this.lib.models.get(n) || {})[0]; seat(n, M.elements, G ? Math.max(G.ext[0], G.ext[2]) / 2 : 0.6); this._expand(n, M, 1, 0, out); this._solid(props[n], M); }
    for (const [n, a, ao, lamp] of southQuay.inst) { m12(a, M); this._expand(n, M, ao, lamp, out); this._solid(props[n], M); }
    this._solid({ c: [...southQuay.solid, ...rockWalls(castCliff, fieldHeight)], w: southQuay.walk }, IDENT);
    this._batch(this.lib, out, true, 'disc-world'); this.npcs = place.npc.map(([role, x, y, z, ry, site]) => ({ role, x, y, z, ry, site })); this._dynamics(); return this;
  }
  /** 巢狀道具展開；人物與船的停靠點一併收集 */
  _expand(name, m, ao, lamp, out, depth = 0, dye = 0) {
    if (!depth) {
      // Inherit the final pose, including terrain alignment, for every accessory.
      const x=m.elements[12], z=m.elements[14];
      const site=onSouthQuay(x,z) ? 'market' : siteAt(x,z);
      dye=dyes[site] || 0;
      const count=this.marked.get(site) || 0;
      const a=site!=='market' && mountFor(site,name,count);
      if (a) {
        const mount=new THREE.Matrix4().makeTranslation(a.x,a.y,0);
        mount.scale(new THREE.Vector3(a.size,a.size,a.size));
        out.push({n:'standard_'+markOf[site],cls:'standard',dye,ao:1,m:mount.premultiply(m).toArray()});
        this.marked.set(site,count+1);
      }
    }
    // Non-blocking scenery still needs bare ground. Record actual world
    // transforms, including rails nested inside the mine and moved pans.
    if (name==='rail' || name==='pan_low' || name==='salt_pile_big') {
      const e=m.elements, scale=m.getMaxScaleOnAxis();
      const [length, radius]=name==='rail' ? [1.5,.83] : name==='pan_low' ? [1.35,4.05] : [0,1.48];
      const i=name==='rail'?8:0, dx=e[i]*length, dz=e[i+2]*length;
      this.beds.push({ x:e[12]-dx, z:e[14]-dz, x2:e[12]+dx, z2:e[14]+dz,
        y0:e[13]-2.2*scale, y1:e[13]+.52*scale, r:radius*scale });
    }
    const G = this.lib.models.get(name), P = this.props[name]; if (G) for (const cls in G) out.push({ n: name, cls, m: m.toArray(), ao, lamp, dye });
    if (!P || depth > 4) return; for (const e of P.e || []) this.lights.push([...v.set(e[0], e[1], e[2]).applyMatrix4(m).toArray(), e[3]]);
    for (const [c, a] of P.i || []) this._expand(c, new THREE.Matrix4().multiplyMatrices(m, m12(a, T)), ao, lamp, out, depth + 1, dye);
    for (const s of P.s || []) { v.fromArray(s.p).applyMatrix4(m); const ry = Math.atan2(m.elements[8], m.elements[10]) + (s.ry || 0); if (s.kind === 'npc') this.npcs.push({ role: s.role, x: v.x, y: v.y, z: v.z, ry, site: name }); else this.spots.push({ ...s, x: v.x, y: v.y, z: v.z, ry, sc: m.getMaxScaleOnAxis() }); }
  }
  /** 碰撞與平台（含巢狀） */
  _solid(P, m, depth = 0) {
    if (!P) return; const s = m.getMaxScaleOnAxis(), y = m.elements[13];
    const tone=this.tones?.get(P);
    for (const c of P.c || []) { if (c.k === 'cyl') { v.set(c.c[0], 0, c.c[1]).applyMatrix4(m); addCollider({ tone, x: v.x, z: v.z, r: c.r * s, y0: y + c.y[0] * s, y1: y + c.y[1] * s }); } else { v.set(c.a[0], 0, c.a[1]).applyMatrix4(m); const x = v.x, z = v.z; v.set(c.b[0], 0, c.b[1]).applyMatrix4(m); addCollider({ tone, x, z, x2: v.x, z2: v.z, r: c.t * s, y0: y + c.y[0] * s, y1: y + c.y[1] * s }); } }
    for (const w of P.w || []) addWalkTriangle(...w.map((p) => v.fromArray(p).applyMatrix4(m).toArray()));
    if (depth < 4) for (const [c, a] of P.i || []) this._solid(this.props[c], new THREE.Matrix4().multiplyMatrices(m, m12(a, T)), depth + 1);
  }
  _batch(lib, items, prop, name, opt = {}) {
    const by = { kit: [], pool: [], clear: [], fall: [] }; for (const i of items) by[this._fluid(i.cls, prop)].push(i); const made = [];
    for (const k in by) if (by[k].length) { const crowns = k === 'kit' && lib.crowns.size ? this.onCrowns?.(lib.crowns, by[k]) : null; const b = new KitBatch(lib, k === 'kit' ? (prop ? this.thin : this.material) : this.mats[k], by[k], { cast: k === 'kit', name: `${name}-${k}`, ...opt }); if (crowns) b.addEventListener('dispose', crowns); if (k !== 'kit') b.renderOrder = 3; this.batches.push(b); this.group.add(b); made.push(b); if (prop) { this.breakables?.collect(by[k], b); this.fixtures?.collect(by[k]); } } return made;
  }
  async loadScene(key) {
    if (this.scenes[key]) return this.scenes[key].ready; const S = this.scenes[key] = { key }; S.ready = (async () => {
      const o = this.index.scenes[key], d = await this._sceneJson(key), lib = new KitLibrary(await loadPacks(o.files.map((f) => new URL(f, this.models).href)));
      if (S.disposed || this.scenes[key] !== S) { lib.dispose(); return null; }
      S.lib = lib; const [x, , z, ry] = o.at; matOf(x, 0, z, ry, 1, M); const base = M.clone(), items = [], far = [], props = [];
      S.cliffs = sceneCliffs(lib, o.at);
      S.poolAt = poolSampler(lib,key,o.at);
      if (key==='saltworks') {
        this.mats.pool.userData.chart(lib.outlets,o.at);
        S.spray=outletSpray(lib.outlets,this.kitU.uTime);
        if (S.spray) {
          S.spray.position.set(x,0,z); S.spray.rotation.y=ry;
          this.group.add(S.spray);
        }
      }
      this.shellVersion++;
      for (const [label, G] of lib.models) for (const cls in G) (cls.startsWith('far-') ? far : items).push({ n: label, cls, m: base.toArray(), dye: dyes[key], ao: 1, lamp: 0 });
      for (const [n, a, ao, lp] of d.i) { T.fromArray(a); const w = new THREE.Matrix4().multiplyMatrices(base, T), G = this.lib.models.get(n); if (G) for (const cls in G) props.push({ n, cls, m: w.toArray(), dye: dyes[key], ao: ao / 255, lamp: lp / 255 }); }
      let hung = 0;
      for (const [n,a] of d.i) if (n==='lamp_post' && hung++<4) {
        const mast = new THREE.Matrix4().multiplyMatrices(base,T.fromArray(a));
        const bracket = new THREE.Matrix4().makeTranslation(0,2.92,0).scale(new THREE.Vector3(.88,.88,.88));
        props.push({n:'standard_'+markOf[key], cls:'standard', dye:dyes[key],m:mast.multiply(bracket).toArray()});
      }
      S.at = [x, z]; S.far = this._batch(lib, far, false, `disc-${key}-far`, { cast: false }); S.near = this._batch(lib, items, false, `disc-${key}`); S.batches = [...S.far, ...S.near, ...this._batch(this.lib, props, true, `disc-${key}-props`)]; return S;
    })(); return S.ready;
  }
  /** 釋放遠離相機的主場景幾何、批次與 DataTexture，避免 VRAM 單調成長 */
  disposeScene(key) {
    const S = this.scenes[key]; if (!S) return false;
    S.disposed = true; delete this.scenes[key];
    if (S.cliffs) this.shellVersion++;
    if (S.batches) {
      for (const b of S.batches) {
        b.removeFromParent();
        const idx = this.batches.indexOf(b); if (idx !== -1) this.batches.splice(idx, 1);
        b.dispose();
      }
      S.batches = null;
    }
    if(S.spray) {
      S.spray.removeFromParent();
      S.spray.geometry.dispose();
      S.spray.material.dispose();
    }
    S.lib?.dispose(); S.lib = null;
    return true;
  }
  /** 場景的碰撞、平台與人物在一開始就登記，模型則靠近時才載入 */
  async registerScenes() {
    const [px, , pz, yaw] = this.index.scenes.plaza.at;
    this._solid({ c: abutments }, matOf(px, 0, pz, yaw));
    for (const key of SCENE_KEYS) { const d = await this._sceneJson(key), [x, , z, ry] = this.index.scenes[key].at; matOf(x, 0, z, ry, 1, M); const base = M.clone(); this._solid({ c: d.c, w: d.w }, base);
      // Register permanent emitters before CoreSwap snapshots the fixed light count.
      // Streaming a mesh in or out must neither duplicate nor erase its lamp.
      for (const [n, a] of d.i) {
        const world = new THREE.Matrix4().multiplyMatrices(base, T.fromArray(a));
        const prop = this.props[n];
        this._solid(prop, world, 4);
        for (const [x, y, z, strength] of prop?.e || []) {
          this.lights.push([...v.set(x, y, z).applyMatrix4(world).toArray(), strength]);
        }
      }
      d.s.forEach((s, i) => { v.fromArray(s.p).applyMatrix4(base); const q = { ...s, x: v.x, y: v.y, z: v.z, ry: ry + (s.ry || 0), scene: key, id: `${key}-${i}` }; if (s.kind === 'npc') this.npcs.push({ role: s.role, x: q.x, y: q.y, z: q.z, ry: q.ry, site: key, id: q.id }); else this.spots.push(q); }); }
    this.npcs.push(...southQuay.people.map((p) => ({ ...p })));
    this.npcs.push(...this.farm.folk.map(([role, x, y, z, ry, site]) => ({ role, x, y, z, ry, site })));
    this.npcs.push(...this.farm.milkers.map(([look, x, z, ry, site]) => ({ role: 'farmer', look, milk: true, x, y: fieldHeight(x, z), z, ry, site }))); // 放最後，前面的居民編號不變
  }
  _dynamics() {
    const it = [], add = (n, o) => { const G = this.lib.models.get(n); if (!G) return; const ids = []; for (const cls in G) { if (this._fluid(cls, true) !== 'kit') continue; ids.push(it.length); it.push({ n, cls, m: IDENT.toArray(), dye: o.x==null ? 0 : dyes[siteAt(o.x,o.z)] }); } const kids = (this.props[n].i || []).flatMap(([c, a]) => { const g = this.lib.models.get(c); return g ? Object.keys(g).filter((cls) => this._fluid(cls, true) === 'kit').map((cls) => { const id = it.length; it.push({ n: c, cls, m: IDENT.toArray() }); return { id, m: m12(a) }; }) : []; }); return { ...o, n, ids, kids, m: new THREE.Matrix4() }; };
    this.boats = this.place.boats.map(([n, x, z, ry]) => add(n, { x, z, ry, ground: fieldHeight(x, z), ph: (x * 0.37 + z * 0.61) % 6.28 })).filter(Boolean); for (const s of this.spots) if (s.kind === 'boat') { const b = add(s.prefab, { x: s.x, z: s.z, ry: s.ry, ground: fieldHeight(s.x, s.z), ph: (s.x + s.z) % 6.28 }); if (b) this.boats.push(b); }
    this.gondolas = []; for (const [[a, b], n] of this.place.cables) for (let i = 0; i < n; i++) { const g = add('gondola', { a, b, t: i / n, len: Math.hypot(a[0] - b[0], a[2] - b[2]) }); if (g) this.gondolas.push(g); }
    this.sails = this.spots.filter((q) => q.kind === 'sails').map((q) => add(q.prefab || 'windmill_sails', { x: q.x, y: q.y, z: q.z, ry: q.ry, s: q.sc || 1, spd: q.spd ?? 0.42, ph: q.x % 6 })).filter(Boolean);
    this.dyn = new KitBatch(this.lib, this.material, it, { dynamic: true, name: 'disc-dynamic', cell: 1e5 }); this.batches.push(this.dyn); this.group.add(this.dyn); this.tick(0, 0.25);
  }
  _setDyn(o, m) { for (const i of o.ids) this.dyn.setMatrixAt(i, m); for (const k of o.kids) this.dyn.setMatrixAt(k.id, T.multiplyMatrices(m, k.m)); }
  /** 船隨潮汐升降或擱淺、吊籠往返、風車轉動（距離相機 >600 m 跳過逐幀矩陣更新） */
  tick(t, tide, camPos = null) {
    const E = this._e ||= new THREE.Euler(0, 0, 0, 'YXZ'), Q = this._qt ||= new THREE.Quaternion(), S = this._s ||= new THREE.Vector3(1, 1, 1), maxD2 = 600 * 600;
    for (const b of this.boats) { if (camPos) { const dx = b.x - camPos.x, dz = b.z - camPos.z; if (dx * dx + dz * dz > maxD2) continue; } const afloat = tide > b.ground + 0.5, y = afloat ? tide - 0.05 + Math.sin(t * 0.9 + b.ph) * 0.07 : b.ground + 0.15; E.set(afloat ? Math.sin(t * 0.7 + b.ph) * 0.022 : 0.02, b.ry, afloat ? Math.sin(t * 0.83 + b.ph * 1.7) * 0.035 : 0.12 * Math.sign(Math.sin(b.ph * 5))); this._setDyn(b, M.compose(v.set(b.x, y, b.z), Q.setFromEuler(E), S)); }
    for (const g of this.gondolas) { const a = g.a, b = g.b; if (camPos) { const mx = (a[0] + b[0]) * 0.5 - camPos.x, mz = (a[2] + b[2]) * 0.5 - camPos.z, lim = 600 + g.len * 0.5; if (mx * mx + mz * mz > lim * lim) continue; } const w = (t * 2.6 / g.len + g.t) % 1, k = w < 0.5 ? w * 2 : 2 - w * 2, u = k * k * (3 - 2 * k), sag = Math.sin(u * Math.PI) * g.len * 0.035, h = u * (1 - 0); g.x = a[0] + (b[0] - a[0]) * h; g.y = a[1] + (b[1] - a[1]) * h - sag; g.z = a[2] + (b[2] - a[2]) * h; E.set(0, Math.atan2(b[0] - a[0], b[2] - a[2]), Math.sin(t * 0.8 + g.t * 9) * 0.03); this._setDyn(g, M.compose(v.set(g.x, g.y, g.z), Q.setFromEuler(E), S)); }
    for (const w of this.sails) { if (camPos) { const dx = w.x - camPos.x, dz = w.z - camPos.z; if (dx * dx + dz * dz > maxD2) continue; } matOf(w.x, w.y, w.z, w.ry, w.s, M); this._setDyn(w, M.multiply(T.makeRotationZ(t * w.spd + w.ph))); }
  }
  cameraLimit(origin, direction, far) {
    for (const key of SCENE_KEYS) {
      const shell = this.scenes[key]?.cliffs;
      if (shell) far = Math.min(far, castSceneCliffs(shell, origin, direction, far));
    }
    return far;
  }
  update(camera, h, shadowDirty) {
    for (const k in this.scenes) { const S = this.scenes[k]; if (!S.batches) continue; const d = Math.hypot(camera.position.x - S.at[0], camera.position.z - S.at[1]), near = d < (S.isNear ? 280 : 240); S.isNear = near; for (const b of S.near) { if (b.off && near) b._dirty = true; b.off = !near; } for (const b of S.far) { if (b.off && !near) b._dirty = true; b.off = near; } }
    const spray=this.scenes.saltworks?.spray;
    if (spray) {
      spray.visible=camera.position.distanceToSquared(spray.position)<150**2;
      spray.material.uniforms.screen.value=h;
    }
    for (const b of this.batches) if (b.off) { b.visible = false; b.stats.draws = b.stats.tris = 0; } else b.update(camera, h, shadowDirty);
  }
  get stats() { return this.batches.reduce((s, b) => { s.draws += b.stats.draws; s.tris += b.stats.tris; s.calls += b.stats.draws ? 1 : 0; return s; }, { draws: 0, tris: 0, calls: 0 }); }
}
