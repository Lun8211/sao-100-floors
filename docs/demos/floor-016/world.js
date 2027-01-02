// 第 16 層場景的組裝：材質、地形磚、水面、空氣、燈光與每幀更新。
// 主城在 town.js，樹林與樹根橋在 wild.js，水閘、哨站、王沼與迷宮塔在 relics.js，地形與碰撞在 terrain.js。
// 靜物全部進 batch.js 的收集器：同材質只送一次繪製，遠處換低面數，陰影另有代身。
// ai_assisted: true，human_reviewed: false。
import * as THREE from 'three';
import { ARENA, SALT, WATCH, TOWN } from './data.js';
import { heightMap, createGrass, portalMesh } from './detail.js';
import { Batch, statics, tileGeo, empty } from './batch.js';
import { groundMaterial, tiled, rockMaterial, strata, foliageMaterial, plainMaterial, relief, windowMaterial, farMaterial, hazeRing, clothMaterial } from './surface.js';
import { lampLit, bakeGlow, useGlow, glowLevel } from './glow.js';
import { dice, ART, Leaves, createFlora } from './flora.js';
import { createKit, mat4, HUE, C8, C12 } from './kit.js';
import { addQuestProps } from './questprops.js';
import { createSigns } from './signs.js';
import { createWater } from './water.js';
import { createAir } from './air.js';
import { buildTown } from './town.js';
import { buildWild, pathDist } from './wild.js';
import { buildRelics } from './relics.js';
import { buildRootmaze } from './rootmaze.js';
import { maze } from './mazeplan.js';
import { height, floorAt, createDecks, createBody, clamp, smooth } from './terrain.js';

export { height, floorAt, overhead, DEEP, LOGS, ARCHES } from './terrain.js';

const SIGNS = { inn: ['集露旅店', 'DEWFALL INN'], water: ['配水所', 'WATER OFFICE'], salt: ['鹽秤商行', 'SALTSCALE TRADERS'], still: ['巴魯蒸餾棚', 'STILLMAKER SHED'], boats: ['渡船小棧', 'BOAT LANDING'], hall: ['共灶長屋', 'COMMON HEARTH'], cook: ['一鍋鮮', 'FISH POT'], weigh: ['秤魚臺', 'WEIGH-IN'], watch: ['濕木哨站', 'WETWOOD WATCH'] };

export function buildWorld(scene, renderer) {
  const R = dice(1600), solids = [], decks = createDecks(), lamps = [], steam = [], flames = [], roofs = [], movers = [], spots = { perch: [], rest: [] }, later = [], leaves = [], fringe = new Map(), gloom = { v: 0, target: 0 }, camP = new THREE.Vector3();
  // 玻璃、黃銅、水面、布告併進素面材質，用頂點 alpha 區分質地；鹽晶同樣走素面，只是更亮
  const ALIAS = { gloss: ['plain', .45], pool: ['plain', .38], brass: ['plain', .2], crystal: ['plain', .45] };
  const B = statics({ grain: ['wood'], route: k => ALIAS[k] || null, uvs: { wood: .83, deck: .5, thatch: .556, weave: .833, bark: .5, stone: .3125 }, soft: { stone: .7, rock: .4, deck: .8, thatch: .85, weave: .8 } });
  const mats = {
    ground: groundMaterial(), wood: tiled('grain', { gain: 1.75, dust: .34, foot: .8, grime: .3, run: .3 }), deck: tiled('deck', { gain: 1.22, dust: .13, foot: 0, grime: .32, run: 0 }), thatch: tiled('thatch', { gain: 1.05, dust: .5, foot: 0, grime: .34, run: .12 }), weave: tiled('weave', { gain: 1.05, dust: .1, foot: 0, grime: .3, run: .34 }),
    bark: tiled('bark', { gain: 1.25, dust: .78, foot: 1, grime: .3, run: .2 }), stone: tiled('stone', { gain: 1.1, dust: .72, foot: 1.4, grime: .34, run: .4 }), rock: rockMaterial({ dust: .3 }), bone: strata({ band: 0, bump: .5, rough: .7, freq: 2, tone: .55 }), iron: relief('rust', { metalness: .32, roughness: .72, bump: 1.6, gain: 1.35 }),
    plain: plainMaterial(), cloth: clothMaterial(), window: windowMaterial(), ember: new THREE.MeshBasicMaterial({ vertexColors: true }), lamp: new THREE.MeshBasicMaterial({ vertexColors: true }), far: farMaterial(), spore: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5, emissive: 0x5fe0a4, emissiveIntensity: .1 }), glowcap: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5, emissive: 0x3fd8a0, emissiveIntensity: 1.25 }),
  };
  const signs = createSigns(SIGNS), leafM = foliageMaterial(); mats.sign = new THREE.MeshStandardMaterial({ map: signs.tex, roughness: .9 });

  // ── 地形磚：露出水面的地方 1.3 公尺一格，深水底下很粗就夠 ──
  const wob = (x, z) => Math.sin(x * .7 + Math.sin(z * .43) * 1.7) * .5 + Math.sin(z * .9 + x * .31) * .5;
  const paint = (o, x, z, y) => {
    const n = wob(x, z), path = y > -.3 ? (1 - smooth(.8, 2 + n * .5, pathDist(x, z))) * smooth(-.25, .1, y) : 0, sd = Math.hypot(x - SALT.x, z - SALT.z), salt = smooth(SALT.r * 1.05, SALT.r * .7, sd) * smooth(-1.1, .1, y), ad = Math.hypot(x - ARENA.x, z - ARENA.z), ring = ad < ARENA.r + 4 ? smooth(ARENA.r - 12, ARENA.r - 1, ad) * .4 : 0, wd = Math.hypot(x - WATCH.x, z - WATCH.z);
    const leaf = clamp((y > .02 ? .72 + n * .3 : .22 * smooth(-1.2, 0, y)) * (1 - path * .92)) * (wd < 8 ? .4 : 1), moss = clamp((smooth(-.35, .08, y) * (1 - smooth(.25, .5, y)) * .95 + smooth(-.1, .3, Math.sin(x * .19 + 1.3) * Math.sin(z * .23)) * .7 * smooth(0, .3, y)) * (1 - path));
    o.u = leaf * (1 - salt); o.v = clamp(Math.max(salt, ring * .5)); o.a = 1 - moss * (1 - salt) * (ad < ARENA.r ? .35 : 1); const k = path * .1; o.r = .98 - k * .6; o.g = .95 - k; o.b = .9 - k * 1.4; };
  for (let z = -320; z < 320; z += 40) for (let x = -320; x < 320; x += 40) { if (Math.hypot(x + 20, z + 20) > 335) continue; let top = -9; for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) top = Math.max(top, height(x + i * 5, z + j * 5)); const lo = tileGeo(x, z, 40, 6, height, paint, 2.4); B.tile('ground', tileGeo(x, z, 40, top < -1.2 ? 10 : 30, height, paint), lo, 62); }

  // ── 樹與植物：樹皮進 B，葉片記在 leaves，最後做成一個 Batch ──
  const flora = createFlora(), leaf = o => { leaves.push(o); }, tree = (k, v, x, y, z, ry = 0, s = 1, solid = true) => { const l = flora.trees[k], t = l[v % l.length], m = mat4(x, y, z, ry, s); B.place(t.bark, m, { far: 26 }); leaf({ ...t.leaf, near: 26, matrix: m }); if (solid) solids.push({ x, z, r: t.r * s * (y < -.4 ? .84 : 1) }); };
  const grow = (k, x, y, z, ry = 0, s = 1, v = 0) => { if (k === 'palm') { tree('palm', v, x, y, z, ry, s, false); return; } leaf({ ...(k.startsWith('pads') ? flora.plants.pads[+k[4]] : flora.plants[k]), near: 13, max: 66, matrix: mat4(x, y, z, ry, s) }); };
  const cellOf = (x, z) => { const key = `${Math.floor(x / 17)},${Math.floor(z / 17)}`; let c = fringe.get(key); if (!c) fringe.set(key, c = [new Leaves(), new Leaves()]); return c; };
  /** 沿 a→b 掛一排卡片（茅簷、垂苔、漁網），依位置收進方格 */
  const hang = (art, a, b, h, { step = 1, tone = 1, sway = 1 } = {}) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, n = Math.max(1, Math.round(l / step)), w = l / n * (art === 'net' ? 1 : 1.14), ux = dx / l, uz = dz / l; const c = cellOf((a[0] + b[0]) / 2, (a[2] + b[2]) / 2);
    for (let i = 0; i < n; i++) { const t = (i + .5) / n, X = a[0] + dx * t, Y = a[1] + dy * t, Z = a[2] + dz * t, H = h * (art === 'net' ? 1 : .8 + R() * .4), fl = R() > .5, k = tone * (.88 + R() * .24), kick = (R() - .5) * .16; c.forEach((L, q) => L.sheet(ART[art], q ? 1 : 2, q ? 1 : 3, (s, u) => { const e = (s - .5) * w, d = 1 - u; return [X + ux * e - uz * (Math.sin(d * 2) * .06 + kick * d), Y - d * H, Z + uz * e + ux * (Math.sin(d * 2) * .06 + kick * d)]; }, { flip: fl, color: [k, k * 1.01, k * .92], nor: [-uz * .5, .75, ux * .5], tint: (s, u) => .74 + .3 * (1 - u), free: (s, u) => (1 - u) * H * .4 * sway })); }
  };
  /** 一條藤：at(d) 是離根部 d 公尺處的位置，[ux, uz] 是葉面的橫向；hold 公尺以內貼著樹皮，不隨風擺 */
  const vines = dice(1677), vine = (at, len, ux, uz, { tone = .7, hold = 0, sway = 1 } = {}) => {
    const art = ART.vines[Math.floor(vines() * ART.vines.length)], w = len * (art[2] - art[0]) / (art[3] - art[1]) * 1.25, k = tone * (.86 + vines() * .28), flip = vines() > .5, p = at(0);
    cellOf(p[0], p[2]).forEach((L, q) => L.sheet(art, 1, q ? 3 : 7, (s, t) => { const o = at((1 - t) * len), e = (s - .5) * w; return [o[0] + ux * e, o[1], o[2] + uz * e]; }, { flip, color: [k, k * 1.01, k * .9], nor: [-uz * .5, .7, ux * .5], tint: (s, t) => .7 + .34 * (1 - t), free: (s, t) => Math.max(0, (1 - t) * len - hold) * .4 * sway })); };
  const moving = (parts, node, o) => { later.push([parts, node, o]); };
  const ctx = { scene, B, R, kit: null, flora, signs: signs.geo, solids, decks, lamps, steam, flames, roofs, movers, spots, leaf, tree, grow, hang, vine, moving };
  ctx.kit = createKit(B); addQuestProps(B, ctx.kit); const T = buildTown(ctx), { gates, door } = buildRelics(ctx, T), wild = buildWild(ctx, T), kit = ctx.kit, lair = buildRootmaze(ctx);

  // 汲水塔的水輪：接在塔腳，跟著水流慢慢轉
  { const w = B.prefab(b => { const A = (k, g, p, o = {}) => b.add(k, g, p, o); for (const x of [-.26, .26]) { A('wood', new THREE.TorusGeometry(1.15, .055, 6, 26).rotateY(Math.PI / 2), [x, 0, 0], { color: 0x8a7252, wrap: 0 }); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI; A('wood', C8, [x, 0, 0], { scale: [.035, 2.2, .035], rot: [a, 0, 0], color: HUE.beam }); } } for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; A('wood', new THREE.BoxGeometry(.6, .05, .34), [0, Math.cos(a) * 1.12, Math.sin(a) * 1.12], { rot: [a, 0, 0], color: 0x7a6549, wrap: 0 }); } A('iron', C12, [0, 0, 0], { scale: [.09, .9, .09], rot: [0, 0, Math.PI / 2], color: 0x7c857f }); }); scene.add(spots.wheel); const spin = new THREE.Object3D(); spots.wheel.add(spin); moving(w, spin, { max: 120 }); movers.push(dt => { spin.rotation.x += dt * .55; }); }

  for (const [L, l] of fringe.values()) { const hi = L.geometry(); leaf({ hi, lo: l.geometry(), far: empty(hi), shade: null, near: 24, max: 100 }); }
  for (const m of Object.values(mats)) lampLit(m); lampLit(leafM, 'leaf');
  const out = B.flush(scene, mats, { max: { sign: 80, window: 150, spore: 44 }, receive: { ember: false, lamp: false, far: false, glowcap: false }, order: { ground: 2, far: 3 } }); // 地面後畫，被房子與樹遮住的部分就不必算
  const F = new Batch(leafM, leaves.flatMap(l => [l.hi, l.lo, l.far, l.shade].filter(Boolean)), leaves.length + 64); F.name = 'leaf'; leafM.shadowSide = THREE.DoubleSide; for (const l of leaves) F.put(l); scene.add(F); mats.leaf = leafM;
  /** 把零件組掛到節點上：之後節點怎麼動，零件就怎麼動。回傳卸下用的函式 */
  const attach = (pf, node, { near = 30, max = 1e9, shadow = true } = {}) => { const got = pf.parts.filter(p => out[p.key]).map(p => [out[p.key], out[p.key].put({ hi: p.hi, mid: p.mid, lo: p.lo, far: p.far, shade: null, near, max, node })]); if (shadow && pf.shade && out.shade) { const g = pf.shadeGeo ||= pf.shade.geometry ? pf.shade.geometry() : null; if (g && g.index.count) got.push([out.shade, out.shade.put({ hi: g, near: 1e9, max, node })]); } return () => got.forEach(([b, it]) => b.drop(it)); };
  for (const [pf, node, o] of later) attach(pf, node, o);
  decks.ready(); const body = createBody(solids, () => door.k > .4, roofs); body.ready();

  // ── 高度圖、水面、岸草、空氣、轉移門 ──
  const at2 = i => [(i % 291) * 2 - 290, Math.floor(i / 291) * 2 - 290], grid = { attributes: { position: { getX: i => at2(i)[0], getZ: i => at2(i)[1], getY: i => height(...at2(i)) } } };
  const land = heightMap(grid, 290, 580, (x, z) => (Math.hypot(x - ARENA.x, z - ARENA.z) < ARENA.r + 4 || Math.hypot(x - SALT.x, z - SALT.z) < SALT.r * .8 || Math.hypot(x - WATCH.x, z - WATCH.z) < 8 || pathDist(x, z) < 1.3 ? 0 : 1));
  // 迷根林的高度圖：中心離這裡剛好是整數張，貼圖重複鋪就會對上
  const at3 = i => [(i % 291) * 2 - 290 + maze.x, Math.floor(i / 291) * 2 - 290 + maze.z], land2 = heightMap({ attributes: { position: { getX: i => at3(i)[0], getZ: i => at3(i)[1], getY: i => { const [x, z] = at3(i); return Math.hypot(x - maze.x, z - maze.z) > 170 ? 1 : height(x, z); } } } }, 290, 580, (x, z) => (maze.dist(x, z) > -1 && maze.dist(x, z) < 6 ? 1 : .12)); land2.t.wrapS = land2.t.wrapT = THREE.RepeatWrapping;
  const water = renderer ? createWater(renderer, scene, land) : null, air = createAir(scene, { land, steam, flames }), haze = hazeRing(); scene.add(haze);
  const sedge = createGrass(scene, land, { size: 46, count: { high: 4600, medium: 3000, low: 900 }, color: [0x26371a, 0x86994a], dry: 0x9a8c4a, height: [.26, .74], range: [.05, 9], clump: [.36, .58], width: .034 });
  const veil = portalMesh(1.5); veil.position.set(...spots.gate); scene.add(veil); movers.push((dt, t) => veil.userData.tick(t));
  if (water) { for (const o of [...air.skip, sedge.mesh, haze]) water.skip(o); }

  // ── 夜燈：鹽磚燈與窗光烘成一張俯視光圖；爐火另有四盞會閃的點光源 ──
  let glow1, glow2, region = 0;
  { const g = out.window.geometry, V = g.attributes.position, C = g.attributes.color, W = g.attributes.normal, spill = []; for (let i = 0; i < V.count; i++) if (C.getY(i) > .5 && V.getY(i) < 9 && (W.getX(i) || W.getZ(i))) spill.push([V.getX(i) + W.getX(i) * 1.2, V.getY(i), V.getZ(i) + W.getZ(i) * 1.2, 'spill', .09]);
    const L = lamps.map(l => [l[0], l[1], l[2], l[3], (l[4] || 1) * (l[3] === 'fire' ? .7 : 1.05)]); glow2 = bakeGlow(L, { x0: maze.x - 100, z0: maze.z - 100, x1: maze.x + 100, z1: maze.z + 100 }); glow1 = bakeGlow([...L, ...spill], { x0: -178, z0: -240, x1: 90, z1: 140, walls: solids.filter(s => s.hx > .9 && s.top > 5) }); }
  const lights = Array.from({ length: 4 }, () => { const l = new THREE.PointLight(0xffb070, 0, 17, 1.2); l.userData = { at: null, k: 0 }; scene.add(l); return l; }); let lampT = 0, key = null; const setKey = (p, k = 1) => { key = p ? [p.x, p.y, p.z, 'key', k] : null; lampT = 0; }; // key：比賽時替主角補的一盞燈
  function lampUpdate(dt, t, cam) {
    if ((lampT -= dt) <= 0 || dt > .5) { lampT = .3; const want = lamps.filter(l => l[3] === 'fire').map(l => [Math.hypot(l[0] - cam.x, l[2] - cam.z), l]).filter(q => q[0] < 44).sort((p, q) => p[0] - q[0]).slice(0, key ? 3 : 4).map(q => q[1]); if (key) want.unshift(key); for (const l of lights) if (l.userData.at && !want.includes(l.userData.at)) l.userData.drop = true; for (const w of want) { if (lights.some(l => l.userData.at === w && !l.userData.drop)) continue; const f = lights.find(l => !l.userData.at); if (f) { f.userData.at = w; f.userData.drop = false; f.position.set(w[0], w[1], w[2]); } } }
    for (const l of lights) { const u = l.userData, w = u.at; u.k += ((w && !u.drop ? 1 : 0) - u.k) * Math.min(1, dt * 7); if (u.drop && u.k < .03) { u.at = null; u.drop = false; u.k = 0; } const kind = w?.[3], g = (w?.[4] || 1) * (kind === 'key' ? 3 : kind === 'fire' ? 3.1 + .9 * Math.sin(t * 11 + l.position.x) * Math.sin(t * 7.3) : 0); l.intensity = u.k * g; l.color.setHex(kind === 'fire' ? 0xff8a3c : 0xffc890); }
  }

  let deep = 0, total = 0; for (let x = -245; x <= 245; x += 5) for (let z = -245; z <= 245; z += 5) if (Math.hypot(x, z) < 245) { total++; if (height(x, z) < -1.7) deep++; }
  const sky = new THREE.Color(), shade = new THREE.Color(), rain = { v: 0 }, mist = { v: .2, target: .2 };
  return {
    solids, roofs, decks, gates, door, gloom, rain, mist, mats, spots, lamps, lights, kit, signs, water, air, sedge, batches: out, leaves: F, flora, trees: wild.trees, deepRatio: deep / total, setKey, attach, floorAt, height, collide: body.collide, blocks: body.blocks, sight: body.sight, land,
    lair, get region() { return region; },
    /** 換一塊地：0 是濕木林，1 是迷根林。水面、草與空氣改讀那邊的高度圖，夜燈也換一張 */
    setRegion(k) { region = k; const t = (k ? land2 : land).t; if (water) { water.u.uLand.value = t; water.mesh.position.z = k ? maze.z : 0; } sedge.land(t); air.u.uLand.value = t; useGlow(k ? glow2 : glow1); },
    setQuality(q) { sedge.setQuality(q); water?.setQuality(q); air.setQuality(q); },
    /** light 為 { sun, hemi, fog }：遠景、水面與空氣都跟著同一組光 */
    update(dt, t, cam, night, player, light) {
      camP.copy(cam); gloom.v += (gloom.target - gloom.v) * Math.min(1, dt * .45); rain.v = clamp((gloom.v - .45) / .4); mist.v += (mist.target - mist.v) * Math.min(1, dt * .3); const wind = .22 + gloom.v * .7; for (const f of movers) f(dt, t);
      mats.cloth.userData.tick(t, .2 + gloom.v * .8); leafM.userData.tick(t, wind); sedge.update(t, cam, player, .2 + gloom.v * .5);
      if (light) { sky.copy(light.fog.color).multiplyScalar(1.12); shade.copy(light.fog.color).multiplyScalar(.13); mats.far.userData.light(light.sun, light.hemi, light.fog); haze.material.color.copy(light.fog.color); haze.position.set(cam.x, 0, cam.z); }
      air.update(t, cam, { night, wet: rain.v, gloom: gloom.v, mist: mist.v, player, ...(light || {}) }); water?.update(dt, t, player, { rain: rain.v, lighting: { sky, tree: shade }, night });
      const lit = Math.max(night, gloom.v * .4); mats.window.userData.u.uNight.value = lit; mats.lamp.color.setScalar(.42 + lit * 1.5); mats.spore.emissiveIntensity = .06 + lit * 1.7; glowLevel(lit, t); lampUpdate(dt, t, cam);
    },
    dispose() { water?.dispose(); air.dispose(); },
  };
}
void TOWN;
