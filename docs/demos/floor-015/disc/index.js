// human_reviewed: true
// 外圈圓盤（核心峽谷 338 m 以外到半徑 4300 m）：載入、逐幀更新、行走與碰撞、地點與避潮。
// 引擎只透過這個類別接觸外圈；載入失敗時引擎維持原本的遠景。
// ai_assisted: true
import * as THREE from 'three';
import { KIT_LAYER_NAMES } from './kit-layers.js';
import { finishPerimeter } from './perimeter.js';
import { createKitMaterial, createKitUniforms } from './kit-material.js';
import { loadTextureArray, clearLayerCache } from './tex-array.js';
import { loadField, field, fieldHeight, fieldControl, fieldSlope, walkHeight, deckAt, blocked, pushOut, siteAt, DISC_R, CORE_R } from './field.js';
import { DiscTerrain, buildFieldTextures } from './terrain.js';
import { DiscWater } from './water.js';
import { DiscFlora, loadLeaves, treeBlocks, rockPush } from './flora.js';
import { DiscHerd } from './herd.js';
import { Breakables } from './breakables.js';
import { DiscPlacer, SCENE_KEYS } from './placer.js';
import { CoreSwap } from './core-swap.js';
import { DiscCrowd } from './crowd.js';
import { DiscStory } from './quests.js';
import { airUniforms } from './air.js'; import { lampLevel } from './lamp-hours.js'; import { skylight } from '../world-skylight.js';
import { listShelters, nearestShelter, roofed, aimShelter, keepRainOut } from './shelter.js';
import { sight } from '../sight.js';
import { LITE, createCrashGuard } from '../phone-lite.js';
import { onSouthQuay } from './south-quay.js';
import { PLACE_TEXT, SCENE_PLACES, HERO, FRONT, DECKED } from './places.js';
import { LANDMARKS } from '../world-data.js';
import { isEn, say, OUTER_PLACE_NAMES_EN, OUTER_PLACE_NOTES_EN, trFrozen } from '../i18n-en.js';

const DATA = new URL('./data/', import.meta.url), MODELS = new URL('../models/disc/', import.meta.url), TEX = new URL('../textures/disc/', import.meta.url);
const NICHE_Y = 20.6, WADE = 1.5;
const STONE = new Set(['plaza', 'cave', 'fort', 'ruins', 'stones', 'lighthouse', 'tower', 'shrine', 'chapel', 'graves', 'barrow', 'quarry']);
const _p = new Float64Array(2);
/** 可走的最外緣 */
export const WALK_R = DISC_R - 30;

export class DiscWorld {
  constructor(engine) {
    this.engine = engine; this.ready = false; this.failed = null; this.progress = 0; this.places = new Map(); this.quality = 1; this.group = new THREE.Group(); this.group.name = 'disc';
  }

  load(progress = () => {}) {
    if (this._loading) return this._loading;
    const guard = createCrashGuard();
    if (guard.skip) {
      this.failed = new Error('skipped: this tab ran out of memory last time');
      const e = this.engine, tell = () => { if (e._disposed) return; if (!e.started) { setTimeout(tell, 1000); return; } e.cb.onToast?.(say('⚠ 這支手機的記憶體不足以載入整座圓盤，這次只開放峽灣核心區。', '⚠ This phone ran out of memory loading the full disc. Only the core gorge is open this time.'), 'warn'); }; tell(); // 進場後才顯示，標題畫面會蓋住
      return (this._loading = Promise.resolve(null));
    }
    guard.begin(); // 載入完再觀察 20 秒，居民與主場景也在這段時間進場
    return (this._loading = this._load(progress).finally(() => { setTimeout(guard.end, 20000); }).catch((err) => { this.failed = err; console.warn('[Floor015] outer disc unavailable, keeping the painted vista:', err); return null; }));
  }

  async _load(progress) {
    const e = this.engine, r = e.renderer, U = this.U = createKitUniforms();
    const step = (v, label) => { this.progress = v; progress(v); performance.mark(`disc:${label}`); e.cb.onDiscProgress?.(v, label); };
    step(0, '開始');
    const [, tx, leaves] = await Promise.all([loadField(DATA), loadTextureArray({ renderer: r, base: TEX.href, names: KIT_LAYER_NAMES, size: 512, anisotropy: 4, onProgress: (k) => { this.progress = 0.45 * k; progress(this.progress); } }), loadLeaves(TEX.href, r)]);
    if (e._disposed) return null;
    U.uKitA.value = tx.albedo; U.uKitN.value = tx.normal; this.textures = [tx.albedo, tx.normal, ...leaves]; this._sharp = LITE || !tx.compressed; // 沒有壓縮格式時，換上的會是同樣大小的另一份
    clearLayerCache();
    step(0.45, '紋理');
    const maps = buildFieldTextures(r);
    this.terrain = new DiscTerrain(r, U, maps); this.textures.push(this.terrain.contact); this.water = new DiscWater(U, maps); this.flora = new DiscFlora(r, U, maps, leaves);
    step(0.6, '地形');
    this.placer = await new DiscPlacer({ data: DATA, models: MODELS, kitU: U, material: createKitMaterial(U), thin: sight.patch(LITE ? createKitMaterial(U) : Object.assign(createKitMaterial(U, { side: THREE.DoubleSide }), { shadowSide: THREE.BackSide }), true), breakables: this.breakables = new Breakables(e), onCrowns: (crowns, items) => this.flora.crowns(crowns, items) }).load();
    await this.placer.registerScenes(); this.core = new CoreSwap(this.placer, e); step(0.9, '聚落');
    if (e._disposed) return null;
    this.group.add(this.terrain.mesh, this.water.group, this.flora.group, this.placer.group, this.breakables.mesh);
    this.setQuality(e.qualityMode); this._sync(0);
    await e.buildShaders(!!(e.cinemaWanted ?? e.useCinemaPipeline), this.group); // 依目前目標畫質的繪製目標先編好著色器
    if (e._disposed) return null;
    this.core.tick(true); field.ready = true; // 從這裡開始接管外圈的高度與碰撞
    { const c = field.meta.scenes.cave; U.uCaveP.value.set(c[0], c[1] + 6, c[2], 52); SCENE_KEYS.forEach((k, i) => { const p = field.meta.scenes[k]; airUniforms.uCloudS.value[i].set(p[0], p[2]); }); } this._registerPlaces(); this._takeOver(); this.ready = true; step(1, '完成');
    this.peopleReady = this._people().catch((err) => console.warn('[Floor015] disc people stopped:', err));
    this.peopleReady.then(() => this._sharpen()).then(() => (this._sharp && this.ready ? this.crowd?.sharpen() : null)).catch((err) => console.warn('[Floor015] disc detail pass stopped:', err));
    return this;
  }

  // Match the streaming radius. Preload both the title view and the
  // actual arrival (including a saved refuge), not the entire 8.6 km disc.
  async arrivalScenes() {
    const e = this.engine;
    const arrivals = [e.camera.position, e.playerPos, LANDMARKS[e.state.safePoint]].filter(Boolean);
    this.arrivalKeys = new Set(SCENE_KEYS.filter(k => {
      const [x, , z] = field.meta.scenes[k];
      return arrivals.some(p => (x-p.x)**2 + (z-p.z)**2 < 900**2);
    }));
    for (const key of this.arrivalKeys) {
      if (e._disposed) return;
      if (!await this.placer.loadScene(key)) throw new Error('Missing scene: ' + key);
    }
    this.setQuality(e.qualityMode);
  }

  /** 居民在地形就緒後才載入，失敗只是沒有路人 */
  async _people() {
    const e = this.engine; this.story = new DiscStory(this); this.story.assign(this.placer.npcs); this.group.add(this.story.group); this.marks = () => this.story.marks();
    const h = new DiscHerd(e, DATA); const herd = h.load(this.placer.place, this.placer.farm).then(() => { if (e._disposed || !this.ready) { h.dispose(); return; } h.setQuality(e.qualityMode); this.group.add(h.group); this.herd = h; }).catch((err) => { h.dispose(); console.warn('[Floor015] livestock unavailable:', err); });
    const c = new DiscCrowd(e, this.placer.npcs, DATA, TEX.href);
    try { await c.load(); if (e._disposed || !this.ready) { c.dispose(); return; } c.setQuality(e.qualityMode); this.group.add(c.group); this.crowd = c; performance.mark('disc:居民'); } catch (err) { c.dispose(); console.warn('[Floor015] disc crowd unavailable:', err); }
    await herd;
  }

  /** 先用 512² 紋理進場，僅在 cinema 畫質下才換成 1024²（避免 balanced 預設重複下載與純 JS BC3/BC5 壓縮） */
  _sharpen() {
    if (this.sharpening) return this.sharpening;
    this.sharpening = this._loadSharp().finally(() => { this.sharpening = null; });
    return this.sharpening;
  }

  async _loadSharp() {
    const e = this.engine; if (this._sharp || e._disposed || e.qualityMode !== 'cinema') return; this._sharp = true;
    try {
      const tx = await loadTextureArray({ renderer: e.renderer, base: TEX.href, names: KIT_LAYER_NAMES, size: 1024, anisotropy: 8, threads: 3 }); if (e._disposed || !this.ready) { tx.albedo.dispose(); tx.normal.dispose(); return; }
      const old = [this.U.uKitA.value, this.U.uKitN.value]; e.renderer.initTexture(tx.albedo); e.renderer.initTexture(tx.normal); this.U.uKitA.value = tx.albedo; this.U.uKitN.value = tx.normal; this.textures.splice(0, 2, tx.albedo, tx.normal); for (const t of old) t.dispose(); performance.mark('disc:高解析'); e.menuDirty = true;
    } catch (err) { console.warn('[Floor015] keeping 512 px disc textures:', err); }
  }

  /** 由外圈取代舊的遠景環、假海面與剪影；雲海與天際霧牆保留 */
  _takeOver() {
    const e = this.engine, v = e.vista; e.scene.add(this.group);
    if (v?.wallMesh) finishPerimeter(v.wallMesh.material, this.U);
    if (v?.root) { const keep = new Set([v.cloudSea, v.wallMesh].filter(Boolean)); for (const o of v.root.children) { const g = o.geometry?.type, p = o.geometry?.parameters; if (keep.has(o) || (g === 'CircleGeometry' && p.radius > 5000) || (g === 'CylinderGeometry' && p.radiusTop > 4000)) continue; o.visible = false; } }
    e.reflectedDetails.push(this.water.group, this.flora.group, this.placer.group); e._shadowDirty = true; e.menuDirty = true;
    if (e.orbit) e.orbit.maxDistance = 5200;
  }

  _registerPlaces() {
    const add = (id, o) => this.places.set(id, { id, zone: `disc_${id}`, elev: Math.round(o.y), noteEn: OUTER_PLACE_NOTES_EN[id] || o.note, ...o });
    const pendingSites = [];
    for (const [id, s] of Object.entries(field.meta.sites)) {
      const [safe, note] = PLACE_TEXT[id] || [0, ''];
      const y = fieldHeight(s.x, s.z);
      add(id, { name: s.name, type: s.type, safe: !!safe, note, cx: s.x, cz: s.z, r: s.r, x: s.x, z: s.z, y, yaw: 0, pitch: 0.2, _arrivalPending: true });
      pendingSites.push([id, s]);
    }
    for (const [id, s] of Object.entries(SCENE_PLACES)) {
      const [x, , z] = field.meta.scenes[id], [px, py, pz, lx, lz] = s.arrive, st = this._standing(px, pz, py + 0.6);
      add(id, { name: s.name, type: s.type, safe: s.safe, note: s.note, r: s.r, cx: x, cz: z, ...st, yaw: Math.atan2(st.x - lx, st.z - lz), scene: true });
    }
    for (const p of this.places.values()) LANDMARKS[`disc_${p.id}`] = { id: `disc_${p.id}`, disc: true, name: p.name, zone: p.zone, x: p.x, y: p.y + 0.4, z: p.z, yaw: p.yaw, pitch: p.pitch ?? 0.2, elev: p.elev, safe: p.safe, note: p.note };
    this._arrivalQueue = pendingSites;
    this._scheduleArrivals();
  }

  _applyArrival(id, s) {
    const p = this.places.get(id);
    if (!p || !p._arrivalPending) return p;
    const arr = this._arrival(s, id);
    Object.assign(p, arr, { elev: Math.round(arr.y), _arrivalPending: false });
    const lm = LANDMARKS[`disc_${id}`];
    if (lm) { lm.x = p.x; lm.y = p.y + 0.4; lm.z = p.z; lm.yaw = p.yaw; lm.pitch = p.pitch ?? 0.2; lm.elev = p.elev; }
    return p;
  }

  /** Lazily resolve a specific site's arrival point on demand if idle slicing has not reached it yet. */
  ensureArrival(id) {
    const s = field.meta?.sites?.[id];
    return s ? this._applyArrival(id, s) : this.places.get(id);
  }

  _scheduleArrivals() {
    if (this._arrivalTimer || !this._arrivalQueue?.length || this.engine._disposed) return;
    const run = () => {
      this._arrivalTimer = null;
      if (this.engine._disposed || !this.ready) return;
      const t0 = performance.now();
      while (this._arrivalQueue.length && (performance.now() - t0) < 6) {
        const [id, s] = this._arrivalQueue.shift();
        this._applyArrival(id, s);
      }
      if (this._arrivalQueue.length) this._scheduleArrivals();
    };
    this._arrivalTimer = setTimeout(run, 16);
  }

  /** 玩家是不是在墓室、礦坑或鹽窟的屋頂下 */
  inHollow(p) { return this.ready && this._shelters().some((h) => roofed(h, p)); }
  /** 給長雨絲用：附近有遮蔽處時，回傳判斷某點是否在屋頂下的函式 */
  dryTest(p) { const h = nearestShelter(this._shelters(), p), q = {}; return h && ((x, y, z) => { q.x = x; q.y = y; q.z = z; return roofed(h, q); }); }
  _shelters() { return this._roofs ??= listShelters(this.placer.place, this.placer.props); }

  /** 四周至少有兩個方向能走出 11 公尺，才算在屋外 */
  outdoors(x, z) { const y = walkHeight(x, z, 200); let n = 0; for (let a = 0; a < 16; a++) { let ok = true; for (let t = 1.6; t < 11 && ok; t += 0.55) ok = !pushOut(x + Math.sin(a * 0.3927) * t, z + Math.cos(a * 0.3927) * t, y, 0.12, _p); if (ok && ++n > 1) return true; } return false; }

  /** 由指定點向外找一塊站得住的平台：高於潮線、四周平整、沒有障礙 */
  _standing(px, pz, top = 200) {
    let spare = null;
    for (let r = 0; r < 26; r += 1.2) for (let a = 0, n = r ? Math.ceil(r * 3) : 1; a < n; a++) {
      const x = px + Math.cos(a / n * 6.2832) * r, z = pz + Math.sin(a / n * 6.2832) * r, y = walkHeight(x, z, top); if (y < 19.2 || Math.abs(y - top) > 2 && top < 200 || pushOut(x, z, y, 0.9, _p)) continue; let flat = true; for (let t = 1.1; t < r - 0.3; t += 0.45) if (pushOut(px + (x - px) * t / r, pz + (z - pz) * t / r, y, 0.12, _p)) { flat = false; break; } /* 中間隔著牆就先留作備案（避免站到屋裡） */ if (!flat && spare) continue; const thru = !flat; flat = true;
      for (const [i, j] of [[1.4, 0], [-1.4, 0], [0, 1.4], [0, -1.4]]) if (Math.abs(walkHeight(x + i, z + j, y + 0.6) - y) > 0.45) { flat = false; break; } if (flat && thru) spare = { x, y, z }; else if (flat) return { x, y, z };
    }
    return spare || { x: px, y: walkHeight(px, pz, top), z: pz };
  }

  /** 地點的主角建築：該聚落內最大的專屬模型（s_ 開頭） */
  _hero(id, s) {
    const N = this.placer.place.names, L = this.placer.lib.models, want = HERO[id]; let best = null, bv = 0;
    for (const [k, x, y, z, ry, sc] of this.placer.place.inst) {
      const n = N[k]; if (!n.startsWith('s_') || (x - s.x) ** 2 + (z - s.z) ** 2 > (s.r * 1.35 + 12) ** 2 || (want && n !== want)) continue; const G = L.get(n)?.kit || Object.values(L.get(n) || {})[0]; if (!G) continue;
      const w = Math.hypot(G.ext[0], G.ext[2]) / 2 * sc, h = (G.off[1] + G.ext[1]) * sc, v = Math.min(w, 26) * h * (1 - 0.4 * Math.hypot(x - s.x, z - s.z) / s.r); if (v > bv) { bv = v; const c = Math.cos(ry), q = Math.sin(ry); best = { n, x: x + (G.c[0] * c + G.c[2] * q) * sc, z: z + (G.c[2] * c - G.c[0] * q) * sc, y, w, h, fx: q, fz: c }; }
    }
    return best;
  }

  /** 抵達點：站在平坦的路邊，鏡頭能完整看見主角建築；沒有主角時面向聚落中心 */
  _arrival(s, id) {
    const H = this._hero(id, s) || { x: s.x, z: s.z, y: fieldHeight(s.x, s.z), w: 6, h: 6, fx: 0, fz: 0 }, near = Math.max(15, H.w + 9, Math.min(H.h * 1.15, 36)), want = Math.min(52, near * 1.25 + 4), front = FRONT[id] || 0.55; let best = null, bs = 1e9;
    for (let k = 0; k < 11; k++) for (let a = 0; a < 40; a++) {
      const r = near + k * near * 0.12, t = a / 40 * Math.PI * 2, ux = Math.cos(t), uz = Math.sin(t), x = H.x + ux * r, z = H.z + uz * r, deck = DECKED.has(id), y = deck ? walkHeight(x, z, H.y + 0.8) : fieldHeight(x, z); if (y < 19.4 || (!deck && (fieldSlope(x, z, 2) > 0.42 || deckAt(x, z) > y + 0.4)) || (deck && r < H.w + 14) || pushOut(x, z, y, 1.6, _p) || treeBlocks(x, z, 2.2)) continue;
      const cx = x + ux * 9.4, cz = z + uz * 9.4, cy = Math.max(y + 2.6, fieldHeight(cx, cz) + 1.2); let c = Math.abs(r - want) / want - fieldControl(x, z, 0) * 0.9 + (deck ? 0 : fieldSlope(x, z, 4) * 2) - (ux * H.fx + uz * H.fz) * front + Math.max(0, Math.hypot(x - s.x, z - s.z) - s.r) * 0.03;
      if (cy > y + 4.4) c += 1.5; if (c > bs) continue;
      for (let q = -2; q <= 10 && c < bs; q += 0.8) { const mx = x + ux * q, mz = z + uz * q; if (pushOut(mx, mz, y + 0.2, q > 1 ? 0.9 : 0.6, _p)) c += 2.5; if (q > 0 && treeBlocks(mx, mz, 4.4)) c += 1.6; } // 鏡頭與角色之間要淨空，樹冠也不能遮住畫面
      for (let q = 1.6; q <= 5 && c < bs; q += 0.85) if (pushOut(x - ux * q, z - uz * q, y + 0.2, 1.1, _p)) c += 0.45; // 眼前幾步不要立刻撞上雜物
      for (let d = 3; d <= 13 && c < bs; d += 2.5) for (const l of [-0.95, -0.6, -0.3, 0.3, 0.6, 0.95]) { const px = cx - ux * d - uz * d * l, pz = cz - uz * d + ux * d * l; if (treeBlocks(px, pz, 3.0)) c += 0.5; else if (d < 9 && pushOut(px, pz, y + 0.3, 1.0, _p)) c += 0.3; } // 近景兩側的大樹、房角會搶走主角建築
      for (const [side, up, wt] of [[0, 0.62, 1], [-0.55, 0.45, 0.6], [0.55, 0.45, 0.6]]) { // 由鏡頭往建築中央與兩翼看過去，被擋住就扣分
        if (c > bs) break; const tx = H.x - uz * H.w * side, tz = H.z + ux * H.w * side, ty = H.y + H.h * up, d = Math.hypot(tx - cx, tz - cz), end = Math.max(0.2, 1 - (H.w + 1.5) / d), n = Math.min(24, Math.ceil(d * end / 1.8));
        for (let q = 1; q <= n; q++) { const f = q / n * end, mx = cx + (tx - cx) * f, mz = cz + (tz - cz) * f, my = cy + (ty - cy) * f; if (fieldHeight(mx, mz) > my) { c += 1.4 * wt; break; } if (pushOut(mx, mz, my - 0.8, 0.35, _p)) c += 0.5 * wt; else if (my - fieldHeight(mx, mz) < 9 && treeBlocks(mx, mz, 3.4)) c += 0.35 * wt; }
      }
      if (c < bs) { bs = c; best = { x, z, y, yaw: Math.atan2(ux, uz), pitch: Math.min(0.42, Math.max(0.08, 0.15 - Math.atan2(H.y + H.h * 0.45 - cy, r + 9.4))), hero: H.n, score: +c.toFixed(2) }; }
    }
    return best || { x: s.x, z: s.z, y: walkHeight(s.x, s.z, 1e9), yaw: 0 };
  }

  // ---- 行走 ----
  blocked(fx, fz, tx, tz, y, airborne) {
    if (blocked(fx, fz, tx, tz, y, airborne)) return true;
    const w = this.engine.waterY, g = walkHeight(tx, tz, y); return w - g > WADE && g < walkHeight(fx, fz, y) - 1e-4; // 水深過胸就走不下去
  }
  /** 把角色推出外圈建物與樹幹；結果寫回 out.x / out.z */
  collide(x, z, y, r, out, trees) {
    let any = pushOut(x, z, y, r, _p); if (any) { x = _p[0]; z = _p[1]; }
    if (trees && y - fieldHeight(x, z) < 1.5 && treeBlocks(x, z, r)) { const p = this.engine.playerPos; if (!treeBlocks(p.x, p.z, r)) { x = p.x; z = p.z; } any = true; }
    if (trees && y - fieldHeight(x, z) < 1.2 && rockPush(x, z, y, r, _p)) { x = _p[0]; z = _p[1]; any = true; } // 野外石塊沿邊滑過，不穿進去
    if (trees && this.herd?.ready && this.herd.push(x, z, y, r, _p)) { x = _p[0]; z = _p[1]; any = true; }
    if (trees && this.crowd?.ready && this.crowd.push(x, z, y, r, _p)) { x = _p[0]; z = _p[1]; any = true; }
    if (any) { out.x = x; out.z = z; out.hit = true; } return any;
  }

  /** 漲潮淹過頭時送往最近的石龕或岸上地點 */
  refuge(x, z) {
    let best = null, bd = 1e12; const near = (p, n) => { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; best = { x: p.x, y: p.y, z: p.z, name: n }; } };
    for (const s of this.placer.place.spots) if (s[0] === 'niche') near({ x: s[1], y: NICHE_Y, z: s[3] }, say('避潮石龕', 'Shelter Niche')); for (const p of this.places.values()) if (p.y > 19.5) near(p, isEn() ? (OUTER_PLACE_NAMES_EN[p.id] || p.name) : p.name); return best;
  }

  siteAt(x, z) { if (onSouthQuay(x, z)) return this.places.get('market'); for (const k of SCENE_KEYS) { const p = this.places.get(k); if (p && (x - p.cx) ** 2 + (z - p.cz) ** 2 < p.r * p.r) return p; } const k = siteAt(x, z); return k ? this.places.get(k) : null; }

  /** 地表、摩擦與所在區域，格式與 getFloor15Surface 相同 */
  surface(x, z, y, waterY, out) {
    const p = this.siteAt(x, z), g = fieldHeight(x, z), deck = deckAt(x, z, y + 0.3), on = deck > g + 0.05 && deck > y - 0.6; let k = 'basalt', zh = '草地', f = 0.7;
    if (on) { const wood = !STONE.has(p?.type); k = wood ? 'wood' : 'basalt'; zh = wood ? '木棧板' : '石板'; f = wood ? 0.64 : 0.76; }
    else if (waterY > y + 0.1) { k = 'salt_mud'; zh = '淺灘'; f = 0.42; }
    else if (g < 19) { const wet = fieldSlope(x, z, 2) < 0.12; k = wet ? 'salt_mud' : 'basalt'; zh = wet ? '退潮泥灘' : '潮痕岩坡'; f = wet ? 0.46 : 0.6; }
    else if (fieldControl(x, z, 0) > 0.35) { zh = '夯土路'; f = 0.76; } else if (fieldControl(x, z, 1) > 0.3) { zh = '田地'; f = 0.66; } else if (fieldControl(x, z, 2) > 0.4) { k = 'wood'; zh = '林地松針'; f = 0.7; } else if (fieldSlope(x, z, 2) > 0.6) { zh = '岩坡'; f = 0.62; }
    // Choose the sound before translating the HUD surface name.
    const footing = zh==='草地' || zh==='林地松針' || zh==='田地' ? 'grass' : zh==='夯土路' ? 'soil' : k;
    const o = out || {}; o.footing = footing; o.zone = p ? p.zone : g < 19 ? 'disc_gorge' : x < 0 ? 'disc_west' : 'disc_east';
    const pName = p ? (isEn() ? (OUTER_PLACE_NAMES_EN[p.id] || p.name) : p.name) : '';
    o.zoneZh = p
      ? say(`${p.name}（海拔 ${p.elev} m${p.safe ? '・安全圈' : ''}）`, `${pName} (Elev. ${p.elev}m${p.safe ? ' · Safe Zone' : ''})`)
      : g < 19 ? say('白殼峽谷・退潮灘地', 'Crustflat Gorge · Tidal Flats') : x < 0 ? say('西岸高地', 'West Highlands') : say('東岸高地', 'East Highlands');
    o.safe = !!p?.safe; o.surface = k; o.surfaceZh = isEn() ? trFrozen(zh) : zh; o.friction = o.effFriction = f; return o;
  }

  // ---- 每幀 ----
  setQuality(mode) { const f = this.flora, q = mode === 'cinema' ? 1 : mode === 'fast' ? 0.45 : 0.8; if (!f) return; f.setQuality(q); for (const b of this.placer.batches) { b.lodBias = mode === 'cinema' ? 1 : mode === 'fast' ? 0.20 : 0.20; b.minPx = mode === 'fast' ? 5 : 3.2; } this.terrain.lod = mode === 'fast' ? 4.6 : 6.5; this.crowd?.setQuality(mode); this.herd?.setQuality(mode); this.U.uRelief.value = LITE || mode !== 'cinema' ? 0 : 1; if (mode === 'cinema' && this.ready && !this._sharp && !this.sharpening) this._sharpen().then(() => (this._sharp && this.ready ? this.crowd?.sharpen() : null)).catch(() => {}); }

  _sync() {
    const e = this.engine, U = this.U, pp = e.playerPos;
    U.uTide.value = e.waterY; U.uTime.value = e.elapsed; U.uWet.value = e._rainWetness || 0;
    aimShelter(nearestShelter(this._shelters(), e.camera.position));
    keepRainOut(e.nearWeather?.group);
    const cv = field.meta.scenes.cave;
    const cave = (1 - THREE.MathUtils.smoothstep(Math.hypot(pp.x - cv[0], pp.z - cv[2]), 36, 56))
      * (1 - THREE.MathUtils.smoothstep(pp.y, 60, 72));
    const sky = e.aincradSky?.lighting, warning = e.lightingMood === 'warning';
    const dark = warning ? 0 : sky?.night ?? 0;
    const level = warning ? 1.7 : lampLevel(sky?.sunDir.y ?? 0.5, e.aincradClock?.time?.hours ?? 13);
    this._lamps(e.camera.position);
    const target = Math.max(level, 1.5 * cave);
    const dt = this._lampTime == null ? Infinity : Math.max(0, e.elapsed - this._lampTime);
    this._lampTime = e.elapsed;
    U.uLampPower.value = target + (U.uLampPower.value - target) * Math.pow(0.92, 60 * dt);
    const power = U.uLampPower.value;
    U.uWindowGlow.value = Math.max(0, 0.25 + (power - 0.35) * 1.3);
    skylight.uTownLamp.value = 10 * U.uPool.value * power * THREE.MathUtils.smoothstep(power, 0.3, 1.2);
    e.postPipeline?.setLamps?.(U.uLampP.value, (0.008 + 0.014 * dark) * Math.max(0, power - 0.5) / 1.5, dark);
    airUniforms.uAirSun.value.copy(e.sun.position).sub(e.sun.target.position).normalize(); airUniforms.uCloudT.value = e.elapsed * 0.0052; airUniforms.uCloudK.value = e.lightingMood === 'afternoon' ? 1 : 0.5;
  }

  /** 最近的六盞燈火以逐像素光照亮牆面與地板 */
  _lamps(p) {
    const e = this.engine, A = this.placer.lights, U = this.U.uLampP.value;
    if (this._lt && e.elapsed-this._lt<.3 && e.elapsed>=this._lt &&
        (p.x-this._lx)**2+(p.z-this._lz)**2<4 && A.length===this._nl) return;
    this._lt = e.elapsed || .001;
    this._lx = p.x; this._lz = p.z; this._nl = A.length;
    const best = this._lb ??= new Float64Array(12);
    for (let i = 0; i < 6; i++) { best[i * 2] = 60 * 60; best[i * 2 + 1] = -1; }
    for (let k = 0; k < A.length; k++) { const a = A[k], d = (a[0] - p.x) ** 2 + (a[1] - p.y) ** 2 * 2 + (a[2] - p.z) ** 2; if (d >= best[10]) continue; let i = 5; while (i && best[i * 2 - 2] > d) { best[i * 2] = best[i * 2 - 2]; best[i * 2 + 1] = best[i * 2 - 1]; i--; } best[i * 2] = d; best[i * 2 + 1] = k; }
    for (let i = 0; i < 6; i++) { const a = A[best[i * 2 + 1]]; if (a) U[i].set(a[0], a[1], a[2], Math.min(2.2, a[3] || 1) * (1 - (best[i * 2] / 3600) ** 2)); else U[i].w = 0; }
  }

  update(shadowDirtyOverride) {
    if (!this.ready) return; const e = this.engine, cam = e.camera; cam.updateMatrixWorld(); this._sync();
    const p = cam.position, d2 = p.x * p.x + p.z * p.z, h = e.renderer.domElement.height;
    const isOrbit = e.camMode === 'orbit' || p.y > 160;
    this.terrain.updateContact(p, this.placer.beds); this.terrain.update(cam); this.water.update(cam); this.flora.group.visible = true; this.flora.update(cam,this.terrain);
    for (const m of this.flora.rings) m.visible = d2 > (CORE_R - 130) ** 2 && p.y < 420; // 腳邊草環只在外圈附近出現
    if (this.flora.imp) { const showImp = isOrbit || d2 >= 320 * 320; for (const m of this.flora.imp) m.visible = showImp; }
    const shadowDirty = shadowDirtyOverride !== undefined ? Boolean(shadowDirtyOverride) : (e._shadowPass !== false && (Boolean(e._shadowDirty) || Boolean(e.renderer?.shadowMap?.needsUpdate) || (e.playerPos && Number.isFinite(e._lastShadowX) ? Math.hypot(e.playerPos.x - e._lastShadowX, e.playerPos.z - e._lastShadowZ) > 5.5 : true)));
    this.placer.tick(e.elapsed, e.waterY, p); this.core.tick(); this.placer.update(cam, h, shadowDirty);
    if (e.started && this.arrivalKeys && !e.travel?.moving) {
      this.releaseAt ??= e.elapsed + 3;
      if (e.elapsed >= this.releaseAt) this.arrivalKeys = null;
    }
    for (const k of SCENE_KEYS) {
      const s = field.meta.scenes[k], sd2 = (s[0] - p.x) ** 2 + (s[2] - p.z) ** 2;
      if (!this.placer.scenes[k]) {
        if (sd2 < 900 ** 2) { this.placer.loadScene(k).then((sc) => { if (!sc || e._disposed) return; this.setQuality(e.qualityMode); e._shadowDirty = true; }).catch((err) => console.warn('[Floor015] scene', k, err)); break; }
      } else if (sd2 > 1100 ** 2 && !this.arrivalKeys?.has(k)) {
        if (this.placer.disposeScene(k)) e._shadowDirty = true;
      }
    }
    const pp = e.playerPos, pd2 = pp ? pp.x * pp.x + pp.z * pp.z : d2;
    const inDeepCore = d2 < 260 * 260 && pd2 < 260 * 260;
    if (inDeepCore) {
      this._ce = e.elapsed; this._he = e.elapsed;
      this.placer.fixtures.tick();
    } else {
      if (this.crowd) { const dt = Math.min(0.1, Math.max(0, e.elapsed - (this._ce ?? e.elapsed))); this._ce = e.elapsed; this.crowd.update(dt, cam); this.story.update(dt, cam); }
      { const dt = Math.min(0.1, Math.max(0, e.elapsed - (this._he ?? e.elapsed))); this._he = e.elapsed; this.herd?.update(dt, e.elapsed, cam, e.playerPos); this.breakables.update(dt, e.elapsed, e.playerPos); this.placer.fixtures.tick(); }
    }
    this._core(d2); this._veil();
  }

  /** 鹽沼濃霧時把天空一起蒙上霧色；只畫在沒有任何幾何的像素，霧散就不佔繪製 */
  _veil() {
    const e = this.engine, k = e._fenFactor || 0; if (k < 0.02) { if (this.veil) this.veil.visible = false; return; }
    if (!this.veil) {
      const m = new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, fog: false, uniforms: { c: { value: e.scene.fog.color }, k: { value: 0 } },
        vertexShader: 'varying vec3 d; void main() { d = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = vec4(p.xy, p.w * 0.999999, p.w); }',
        fragmentShader: 'uniform vec3 c; uniform float k; varying vec3 d; void main() { float y = max(normalize(d).y, 0.0); gl_FragColor = vec4(c, k * mix(0.98, 0.62, smoothstep(0.02, 0.85, y)));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
      this.veil = new THREE.Mesh(new THREE.SphereGeometry(10, 24, 12), m); this.veil.name = 'disc-fen-veil'; this.veil.frustumCulled = false; this.veil.renderOrder = -50; this.group.add(this.veil);
    }
    this.veil.visible = true; this.veil.material.uniforms.k.value = Math.min(1, k * 1.15);
  }

  /** 走遠後收起核心區的小物件；離核心超過 400 m 且非高空俯瞰時一併收起核心地形與水面 */
  _core(d2) {
    const e = this.engine;
    const hideCoreBase = d2 > 400 * 400 && e.camMode !== 'orbit' && e.camera.position.y < 160;
    if (hideCoreBase !== this._farCore) {
      this._farCore = hideCoreBase;
      if (e.terrainMesh) e.terrainMesh.visible = !hideCoreBase;
      if (e.waterMesh) e.waterMesh.visible = !hideCoreBase;
    }
    const far = d2 > (this._far ? 560 : 640) ** 2; if (far === this._far) return; this._far = far;
    for (const o of [e.ecology?.root, e.mapFill?.root, e.expansion?.detailLayer, e.trainingDummies?.root]) if (o) o.visible = !far;
  }

  get stats() { return { ...this.placer.stats, nodes: this.terrain.count }; }
  dispose() { clearLayerCache(); if (this._arrivalTimer) { clearTimeout(this._arrivalTimer); this._arrivalTimer = null; } this._arrivalQueue = null; this.story?.dispose(); this.crowd?.dispose(); this.herd?.dispose(); this.breakables?.dispose(); this.placer?.fixtures.dispose(); this.placer?.disposeScene('saltworks'); for (const mat of Object.values(this.placer?.mats || {})) mat.dispose(); this.group.removeFromParent(); field.ready = false; for (const t of this.textures || []) t.dispose(); for (const b of this.placer?.batches || []) b.dispose(); this.placer?.lib?.dispose(); this.ready = false; }
}
