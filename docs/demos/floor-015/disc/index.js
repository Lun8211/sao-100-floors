// 外圈圓盤（核心峽谷 338 m 以外到半徑 4300 m）：載入、逐幀更新、行走與碰撞、地點與避潮。
// 引擎只透過這個類別接觸外圈；載入失敗時引擎維持原本的遠景。
// ai_assisted: true
import * as THREE from 'three';
import { KIT_LAYER_NAMES } from './kit-layers.js';
import { createKitMaterial, createKitUniforms } from './kit-material.js';
import { loadTextureArray } from './tex-array.js';
import { loadField, field, fieldHeight, fieldControl, fieldSlope, walkHeight, deckAt, blocked, pushOut, siteAt, DISC_R, CORE_R } from './field.js';
import { DiscTerrain, buildFieldTextures } from './terrain.js';
import { DiscWater } from './water.js';
import { DiscFlora, loadLeaves, treeBlocks } from './flora.js';
import { DiscPlacer, SCENE_KEYS } from './placer.js';
import { CoreSwap } from './core-swap.js';
import { DiscCrowd } from './crowd.js';
import { DiscStory } from './quests.js';
import { airUniforms } from './air.js';
import { PLACE_TEXT, SCENE_PLACES, HERO, FRONT, DECKED } from './places.js';
import { LANDMARKS } from '../world-data.js';

const DATA = new URL('./data/', import.meta.url), MODELS = new URL('../models/disc/', import.meta.url), TEX = new URL('../textures/disc/', import.meta.url);
const NICHE_Y = 20.6, WADE = 1.5, LAMP = { afternoon: 0.35, dawn: 0.75, dusk: 1.5, warning: 1.7 };
const STONE = new Set(['plaza', 'cave', 'fort', 'ruins', 'stones', 'lighthouse', 'tower', 'shrine', 'chapel', 'graves', 'barrow', 'quarry']);
const _p = new Float64Array(2);
/** 可走的最外緣 */
export const WALK_R = DISC_R - 30;

export class DiscWorld {
  constructor(engine) {
    this.engine = engine; this.ready = false; this.failed = null; this.progress = 0; this.places = new Map(); this.quality = 1; this.group = new THREE.Group(); this.group.name = 'disc';
  }

  load() {
    return (this._loading ??= this._load().catch((err) => { this.failed = err; console.warn('[Floor015] outer disc unavailable, keeping the painted vista:', err); return null; }));
  }

  async _load() {
    const e = this.engine, r = e.renderer, U = this.U = createKitUniforms();
    const step = (v, label) => { this.progress = v; performance.mark(`disc:${label}`); e.cb.onDiscProgress?.(v, label); };
    step(0, '開始');
    const [, tx, leaves] = await Promise.all([loadField(DATA), loadTextureArray({ renderer: r, base: TEX.href, names: KIT_LAYER_NAMES, size: 512, onProgress: (k) => { this.progress = 0.45 * k; } }), loadLeaves(TEX.href, r)]);
    if (e._disposed) return null;
    U.uKitA.value = tx.albedo; U.uKitN.value = tx.normal; this.textures = [tx.albedo, tx.normal, ...leaves];
    step(0.45, '紋理');
    const maps = buildFieldTextures(r);
    this.terrain = new DiscTerrain(r, U, maps); this.water = new DiscWater(U, maps); this.flora = new DiscFlora(r, U, maps, leaves);
    step(0.6, '地形');
    this.placer = await new DiscPlacer({ data: DATA, models: MODELS, kitU: U, material: createKitMaterial(U) }).load();
    await this.placer.registerScenes(); this.core = new CoreSwap(this.placer, e); step(0.9, '聚落');
    if (e._disposed) return null;
    this.group.add(this.terrain.mesh, this.water.group, this.flora.group, this.placer.group);
    this.setQuality(e.qualityMode); this._sync(0);
    for (const cinema of new Set([!!e.useCinemaPipeline, !!e.cinemaWanted])) await e.buildShaders(cinema, this.group); // 依目前畫質的繪製目標先編好著色器
    if (e._disposed) return null;
    this.core.tick(true); field.ready = true; // 從這裡開始接管外圈的高度與碰撞
    { const c = field.meta.scenes.cave; U.uCaveP.value.set(c[0], c[1] + 6, c[2], 52); SCENE_KEYS.forEach((k, i) => { const p = field.meta.scenes[k]; airUniforms.uCloudS.value[i].set(p[0], p[2]); }); } this._registerPlaces(); this._takeOver(); this.ready = true; step(1, '完成'); this._people().then(() => this._sharpen()).then(() => (this._sharp && this.ready ? this.crowd?.sharpen() : null)).catch((err) => console.warn('[Floor015] disc detail pass stopped:', err)); return this;
  }

  /** 居民在地形就緒後才載入，失敗只是沒有路人 */
  async _people() {
    const e = this.engine; this.story = new DiscStory(this); this.story.assign(this.placer.npcs); this.group.add(this.story.group); this.marks = () => this.story.marks();
    const c = new DiscCrowd(e, this.placer.npcs, DATA, TEX.href);
    try { await c.load(); if (e._disposed || !this.ready) { c.dispose(); return; } c.setQuality(e.qualityMode); this.group.add(c.group); this.crowd = c; performance.mark('disc:居民'); } catch (err) { c.dispose(); console.warn('[Floor015] disc crowd unavailable:', err); }
  }

  /** 先用 512² 紋理進場，閒下來再換成 1024² */
  async _sharpen() {
    const e = this.engine; if (this._sharp || e._disposed || e.qualityMode === 'fast') return; this._sharp = true;
    try {
      const tx = await loadTextureArray({ renderer: e.renderer, base: TEX.href, names: KIT_LAYER_NAMES, size: 1024, threads: 3 }); if (e._disposed || !this.ready) { tx.albedo.dispose(); tx.normal.dispose(); return; }
      const old = [this.U.uKitA.value, this.U.uKitN.value]; e.renderer.initTexture(tx.albedo); e.renderer.initTexture(tx.normal); this.U.uKitA.value = tx.albedo; this.U.uKitN.value = tx.normal; this.textures.splice(0, 2, tx.albedo, tx.normal); for (const t of old) t.dispose(); performance.mark('disc:高解析'); e.menuDirty = true;
    } catch (err) { console.warn('[Floor015] keeping 512 px disc textures:', err); }
  }

  /** 由外圈取代舊的遠景環、假海面與剪影；雲海與天際霧牆保留 */
  _takeOver() {
    const e = this.engine, v = e.vista; e.scene.add(this.group);
    if (v?.root) { const keep = new Set([v.cloudSea, v.wallMesh].filter(Boolean)); for (const o of v.root.children) { const g = o.geometry?.type, p = o.geometry?.parameters; if (keep.has(o) || (g === 'CircleGeometry' && p.radius > 5000) || (g === 'CylinderGeometry' && p.radiusTop > 4000)) continue; o.visible = false; } }
    e.reflectedDetails.push(this.water.group, this.flora.group, this.placer.group); e._shadowDirty = true; e.menuDirty = true;
    if (e.orbit) e.orbit.maxDistance = 5200;
  }

  _registerPlaces() {
    const add = (id, o) => this.places.set(id, { id, zone: `disc_${id}`, elev: Math.round(o.y), ...o });
    for (const [id, s] of Object.entries(field.meta.sites)) { const [safe, note] = PLACE_TEXT[id] || [0, '']; add(id, { name: s.name, type: s.type, safe: !!safe, note, cx: s.x, cz: s.z, r: s.r, ...this._arrival(s, id) }); }
    for (const [id, s] of Object.entries(SCENE_PLACES)) {
      const [x, , z] = field.meta.scenes[id], [px, py, pz, lx, lz] = s.arrive, st = this._standing(px, pz, py + 0.6);
      add(id, { name: s.name, type: s.type, safe: s.safe, note: s.note, r: s.r, cx: x, cz: z, ...st, yaw: Math.atan2(st.x - lx, st.z - lz), scene: true });
    }
    for (const p of this.places.values()) LANDMARKS[`disc_${p.id}`] = { id: `disc_${p.id}`, disc: true, name: p.name, zone: p.zone, x: p.x, y: p.y + 0.4, z: p.z, yaw: p.yaw, pitch: p.pitch ?? 0.2, elev: p.elev, safe: p.safe, note: p.note };
  }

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
    if (trees && this.crowd?.ready && this.crowd.push(x, z, y, r, _p)) { x = _p[0]; z = _p[1]; any = true; }
    if (any) { out.x = x; out.z = z; out.hit = true; } return any;
  }

  /** 漲潮淹過頭時送往最近的石龕或岸上地點 */
  refuge(x, z) {
    let best = null, bd = 1e12; const near = (p, n) => { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; best = { x: p.x, y: p.y, z: p.z, name: n }; } };
    for (const s of this.placer.place.spots) if (s[0] === 'niche') near({ x: s[1], y: NICHE_Y, z: s[3] }, '避潮石龕'); for (const p of this.places.values()) if (p.y > 19.5) near(p, p.name); return best;
  }

  siteAt(x, z) { for (const k of SCENE_KEYS) { const p = this.places.get(k); if (p && (x - p.cx) ** 2 + (z - p.cz) ** 2 < p.r * p.r) return p; } const k = siteAt(x, z); return k ? this.places.get(k) : null; }

  /** 地表、摩擦與所在區域，格式與 getFloor15Surface 相同 */
  surface(x, z, y, waterY, out) {
    const p = this.siteAt(x, z), g = fieldHeight(x, z), deck = deckAt(x, z, y + 0.3), on = deck > g + 0.05 && deck > y - 0.6; let k = 'basalt', zh = '草地', f = 0.7;
    if (on) { const wood = !STONE.has(p?.type); k = wood ? 'wood' : 'basalt'; zh = wood ? '木棧板' : '石板'; f = wood ? 0.64 : 0.76; }
    else if (waterY > y + 0.1) { k = 'salt_mud'; zh = '淺灘'; f = 0.42; }
    else if (g < 19) { const wet = fieldSlope(x, z, 2) < 0.12; k = wet ? 'salt_mud' : 'basalt'; zh = wet ? '退潮泥灘' : '潮痕岩坡'; f = wet ? 0.46 : 0.6; }
    else if (fieldControl(x, z, 0) > 0.35) { zh = '夯土路'; f = 0.76; } else if (fieldControl(x, z, 1) > 0.3) { zh = '田地'; f = 0.66; } else if (fieldControl(x, z, 2) > 0.4) { k = 'wood'; zh = '林地松針'; f = 0.7; } else if (fieldSlope(x, z, 2) > 0.6) { zh = '岩坡'; f = 0.62; }
    const o = out || {}; o.zone = p ? p.zone : g < 19 ? 'disc_gorge' : x < 0 ? 'disc_west' : 'disc_east'; o.zoneZh = p ? `${p.name}（海拔 ${p.elev} m${p.safe ? '・安全圈' : ''}）` : g < 19 ? '白殼峽谷・退潮灘地' : x < 0 ? '西岸高地' : '東岸高地';
    o.safe = !!p?.safe; o.surface = k; o.surfaceZh = zh; o.friction = o.effFriction = f; return o;
  }

  // ---- 每幀 ----
  setQuality(mode) { const f = this.flora, q = mode === 'cinema' ? 1 : mode === 'fast' ? 0.45 : 0.8; if (!f) return; f.setQuality(q); for (const b of this.placer.batches) { b.lodBias = mode === 'fast' ? 0.55 : 1; b.minPx = mode === 'fast' ? 5 : 2.6; } this.terrain.lod = mode === 'fast' ? 4.6 : 6.5; this.crowd?.setQuality(mode); }

  _sync() {
    const e = this.engine, U = this.U; U.uTide.value = e.waterY; U.uTime.value = e.elapsed; U.uWet.value = e._rainWetness || 0; const pp = e.playerPos, cv = field.meta.scenes.cave, inCave = Math.hypot(pp.x - cv[0], pp.z - cv[2]) < 48 && pp.y < 70; const L = Math.max(LAMP[e.lightingMood] ?? 0.35, inCave ? 1.5 : 0); this._lamps(pp); U.uLampPower.value += (L - U.uLampPower.value) * 0.08; U.uWindowGlow.value = 0.25 + (U.uLampPower.value - 0.35) * 0.9;
    airUniforms.uAirSun.value.copy(e.sun.position).sub(e.sun.target.position).normalize(); airUniforms.uCloudT.value = e.elapsed * 0.0052; airUniforms.uCloudK.value = e.lightingMood === 'afternoon' ? 1 : 0.5;
  }

  /** 最近的六盞燈火以逐像素光照亮牆面與地板 */
  _lamps(p) {
    const e = this.engine, A = this.placer.lights, U = this.U.uLampP.value; if (this._lt && e.elapsed - this._lt < 0.3 && e.elapsed >= this._lt) return; this._lt = e.elapsed || 0.001; const best = this._lb ??= new Float64Array(12);
    for (let i = 0; i < 6; i++) { best[i * 2] = 60 * 60; best[i * 2 + 1] = -1; }
    for (let k = 0; k < A.length; k++) { const a = A[k], d = (a[0] - p.x) ** 2 + (a[1] - p.y) ** 2 * 2 + (a[2] - p.z) ** 2; if (d >= best[10]) continue; let i = 5; while (i && best[i * 2 - 2] > d) { best[i * 2] = best[i * 2 - 2]; best[i * 2 + 1] = best[i * 2 - 1]; i--; } best[i * 2] = d; best[i * 2 + 1] = k; }
    for (let i = 0; i < 6; i++) { const a = A[best[i * 2 + 1]]; if (a) U[i].set(a[0], a[1], a[2], Math.min(2.2, a[3] || 1) * (1 - (best[i * 2] / 3600) ** 2)); else U[i].w = 0; }
  }

  update() {
    if (!this.ready) return; const e = this.engine, cam = e.camera; cam.updateMatrixWorld(); this._sync();
    const p = cam.position, d2 = p.x * p.x + p.z * p.z, h = e.renderer.domElement.height;
    this.terrain.update(cam); this.water.update(cam); this.flora.group.visible = true; this.flora.update(cam);
    for (const m of this.flora.rings) m.visible = d2 > (CORE_R - 130) ** 2 && p.y < 420; // 腳邊草環只在外圈附近出現
    this.placer.tick(e.elapsed, e.waterY); this.core.tick(); this.placer.update(cam, h);
    for (const k of SCENE_KEYS) if (!this.placer.scenes[k]) { const s = field.meta.scenes[k]; if ((s[0] - p.x) ** 2 + (s[2] - p.z) ** 2 < 900 ** 2) { this.placer.loadScene(k).then(() => { this.setQuality(e.qualityMode); e._shadowDirty = true; }).catch((err) => console.warn('[Floor015] scene', k, err)); break; } }
    if (this.crowd) { const dt = Math.min(0.1, Math.max(0, e.elapsed - (this._ce ?? e.elapsed))); this._ce = e.elapsed; this.crowd.update(dt, cam); this.story.update(dt, cam); }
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

  /** 走遠後收起核心區的小物件，只留地形與大建築的輪廓 */
  _core(d2) {
    const far = d2 > (this._far ? 560 : 640) ** 2; if (far === this._far) return; this._far = far; const e = this.engine;
    for (const o of [e.ecology?.root, e.mapFill?.root, e.expansion?.detailLayer, e.trainingDummies?.root]) if (o) o.visible = !far;
  }

  get stats() { return { ...this.placer.stats, nodes: this.terrain.count }; }
  dispose() { this.story?.dispose(); this.crowd?.dispose(); this.group.removeFromParent(); field.ready = false; for (const t of this.textures || []) t.dispose(); for (const b of this.placer?.batches || []) b.dispose(); this.placer?.lib?.dispose(); this.ready = false; }
}
