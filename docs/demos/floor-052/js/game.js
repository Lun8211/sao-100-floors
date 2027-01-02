import {arrival,arrivalDuration} from './view.js';
import {seas as SEAS} from './routes.js';
import {Expanse,outside,edgeOf} from './expanse.js';
import {fence,groundY,standY,slopeAt,deckY,gully as GULLY,hamlets} from './land.js';
import { Crossing } from './crossing.js';
import { fresh, routes } from './routes.js';
import { pools } from './lumen.js';
import { vista } from './vista.js';
import { ledger,goal,actions } from './ledger.js';
import { mean,readiness } from './temper.js';
// 遊戲主體：任務、糧袋與秤、互動、鏡頭、場景切換、存檔。不直接碰 DOM，介面都透過 ui 物件
import * as THREE from 'three';
import { clamp, lerp, damp, dampA, wrapA, smooth, TAU } from './util.js';
import { createCine } from './cine.js';
import { paneLit } from './dust.js';
import { buildWild } from './wild.js';
import { World, TOWN, FIELD, BRIDGE, LOOK, HOIST, GAL, TOWER, CABLE, SILO, OLD, EDGE, gorge } from './world.js';
import { buildCity, cage, makeMats } from './city.js';
import { buildUnder, buildGallery, buildKing } from './halls.js';
import { Sacks } from './scale.js';
import { Smash } from './smash.js';
import { SOLID } from './solid.js';
import { Ropeway, DOCK } from './ropeway.js';
import { Birds } from './birds.js';
import { Crowd } from './crowd.js';
import { Throng } from './throng.js';
import { Folk } from './folk.js';
import { Tales } from './tales.js';
import { meals } from './shops.js';
import { describe } from './gazetteer.js';
import { plan } from './wayfind.js';
import { Kit, mat4, heapGeo, LOD } from './build.js';
import { Player, Foe, Ally, yawTo } from './actors.js';
import { Boss } from './boss.js';
import { FX } from './fx.js';
import { Human, hammerMesh, ladleMesh } from './rig.js';
import { Avatar } from './avatar.js';
import { createFeel, browserVibrate, hitStop } from '../../../shared/feel/feel.js';
import { createSeeThrough } from '../../../shared/camera/see-through.js';
import * as D from './data.js';
import { report, fromStairs } from './link5x.js';
import { packStill, Patch } from '../../floor-029/vendor/smooth/still.js';
import { rehearse } from '../../floor-029/vendor/smooth/warm.js';
import { addFront } from './front.js';
import { GI } from '../vendor/render/gi.js';
import { LayeredShadow, LIVE } from '../../floor-029/vendor/smooth/shadow.js';
const FR = new THREE.Frustum(), PM = new THREE.Matrix4(), SP = new THREE.Sphere();
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), A0 = V(), B0 = V(); const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const NESTS = [['rat', -108, 74, 2], ['rat', -244, 118, 3], ['weevil', -232, 74, 2], ['weevil', -168, -66, 2], ['weevil', -112, -34, 1], ['rat', -130, -118, 3], ['rat', 62, -110, 3], ['weevil', 58, -40, 2], ['weevilX', 120, -86, 1], ['weevil', 160, -60, 2], ['rat', 188, 118, 3], ['weevil', 128, 78, 2], ['rat', 92, 176, 2], ['rat', -70, -168, 3], ['weevil', -236, -70, 2]];
const RATS = [[-150, 97], [-146, 101], [-154, 99]], YAN = [-157.4, 92.4, .9];
export class Game {
  constructor({ renderer, ui, snd, input, low = false, tier = null, sync = false }) { this.r = renderer; this.ui = ui; this.snd = snd; snd.lite = low; this.I = input; tier = tier || (low ? 'low' : 'mid'); this.q = { low, high: tier === 'high', sync }; LOD.low = low; this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(58, 1, .12, low ? 1500 : 4200); this.cine = null; if (tier !== 'off') try { this.cine = createCine(renderer, this.camera, { tier }); renderer.debug.onShaderError = (gl, prog, vs, fs) => { console.error('shader', gl.getProgramInfoLog(prog), gl.getShaderInfoLog(vs), gl.getShaderInfoLog(fs)); this.bad = true; }; } catch (e) { console.error(e); } this.cam = { yaw: Math.PI, pitch: .16, d: 4.6, auto: 0 }; this.mode = 'load'; this.place = 'field'; this.foes = []; this.tok = new Set(); this.Q = { i: 0, n: 0 }; this.diff = 1; this.hs = 0; this.hsK = 1; this.sh = 0; this.time = 0; this.deaths = 0; this.pages = []; this.pageN = 0; this.bellQ = 0; this.bellL = []; this.bellC = null; this.chests = []; this.flag = null; this.done = {}; this.tut = {}; this.quakes = 1; this.playT = 0; this.book=ledger(); this.crossing=new Crossing(this); this.stats = { parry: 0, fall: 0, pin: 0 }; this.tw = []; this.riding = false; }
  expNext(l) { return D.expNext(l); }
  *build(A) {
    this.A = A; const W = this.W = new World(this.scene, this.r, this.q, this.camera), low = this.q.low; W.tex = A.tex; W.cine = this.cine; W.mats = makeMats(A.tex, W.noise); for (const s of W.build()) yield s; yield '懸穀城'; buildCity(W); yield '枯草與柵欄'; buildWild(W); yield '河谷與農莊'; vista(W); pools(W); yield '城底吊倉與糧廊'; this.halls = { under: buildUnder(W, low), gallery: buildGallery(W, low), king: buildKing(W, low) }; yield '人物'; W.setTime(); W.bakeEnv(this.r);
    this.fx = new FX(this.scene, low); this.fx.cam = this.camera; const onB = (x, z) => Math.abs(x - BRIDGE.x) < 2.35 && Math.abs(z - BRIDGE.zc) < W.bridge.L, solid = (x, z) => gorge(x, z) > 1.6 || !!W.onDeck(x, z);
    const G = this, out = (x, z) => edgeOf(x, z) > EDGE - 4; // 城界以外換成整層的地
    this.envs = { field: { get col() { const q = G.p?.p; return G.wild?.on && q && out(q.x, q.z) ? G.wild.col : W.col; }, get net() { const q = G.p?.p; return q && out(q.x, q.z) ? -99 : -9; }, floorY: (x, z) => out(x, z) ? standY(x, z) : W.floorY(x, z), ok: (x, z) => out(x, z) || gorge(x, z) > 2.4 || !!W.onDeck(x, z) && !onB(x, z), safe: (x, z) => out(x, z) ? GULLY(x, z) > 2 && slopeAt(x, z) < .8 : solid(x, z) && !onB(x, z) && (!!W.onDeck(x, z) || gorge(x, z) > 3 && (gorge(x, z) > 7 || W.slope(x, z) < .8)),
      slip: (p, dt) => { if (out(p.x, p.z) || gorge(p.x, p.z) > 7 || W.onDeck(p.x, p.z)) return; const e = .6, gx = (W.ground(p.x + e, p.z) - W.ground(p.x - e, p.z)) / (2 * e), gz = (W.ground(p.x, p.z + e) - W.ground(p.x, p.z - e)) / (2 * e), s = Math.hypot(gx, gz); if (s < 1.3) return; const v = 6.5 * clamp((s - 1.3) / .5) * dt / s; p.x -= gx * v; p.z -= gz * v; }, // 崖面站不住，會往下滑進糧網
      bound: (p, ox, oz) => { if (out(p.x, p.z)) { fence(p); // 太陡就沿坡面滑開
        if (ox != null && slopeAt(p.x, p.z) > 1.15 && standY(p.x, p.z) > standY(ox, oz) + .002) { const e = .9, gx = standY(ox + e, oz) - standY(ox - e, oz), gz = standY(ox, oz + e) - standY(ox, oz - e), n = gx * gx + gz * gz || 1, k = Math.max(0, ((p.x - ox) * gx + (p.z - oz) * gz) / n); p.x -= gx * k; p.z -= gz * k; if (standY(p.x, p.z) > standY(ox, oz) + .05) { p.x = ox; p.z = oz; } } return; } if (ox != null && W.slope(p.x, p.z) > 1.15 && !W.onDeck(p.x, p.z) && !(gorge(p.x, p.z) < 4 && W.ground(p.x, p.z) > 1.5) && W.ground(p.x, p.z) > W.ground(ox, oz) + .002) { const e = .5, gx = W.ground(ox + e, oz) - W.ground(ox - e, oz), gz = W.ground(ox, oz + e) - W.ground(ox, oz - e), n = gx * gx + gz * gz || 1, k = Math.max(0, ((p.x - ox) * gx + (p.z - oz) * gz) / n); p.x -= gx * k; p.z -= gz * k; if (W.ground(p.x, p.z) > W.ground(ox, oz) + .05) { p.x = ox; p.z = oz; } } }, // 太陡就沿坡面滑開，不會卡死
      wind: (x, z) => { if (out(x, z)) return .45; if (W.sheltered(x, z) || Math.hypot(x - TOWN.x, z - TOWN.z) < 62 || Math.hypot(x - TOWER.x, z - TOWER.z) < 40) return 0; return onB(x, z) ? .85 : Math.hypot(x - FIELD.x, z - FIELD.z) < 74 ? 1 : .5; },
      surf: (x, z) => { if (out(x, z)) return deckY(x, z) != null ? 'wood' : W.ryeAt && G.wild?.rye(x, z) ? 'rye' : 'soil'; if (onB(x, z)) return 'wood'; if (W.onDeck(x, z) || Math.hypot(x - TOWN.x, z - TOWN.z) < 48 || Math.hypot(x - TOWER.x, z - TOWER.z) < 40) return 'stone'; return W.ryeAt(x, z) > .5 ? 'rye' : 'soil'; } } };
    for (const n in this.halls) { const H = this.halls[n]; this.envs[n] = { col: H.col, net: -99, floorY: (x, z) => H.floorY(x, z), ok: () => true, safe: () => true, bound: p => H.bound(p), surf: (x, z) => H.surf(x, z) }; } this.env = this.envs.field;
    this.sacks = new Sacks(this); this.birds = new Birds(W.g, (x, z) => W.floorY(x, z), low ? 11 : 16); Avatar.low = low; this.p = new Player(this); this.p.h.y.avatar?.wear('coat'); this.ally = new Ally(this); this.npc = {}; for (const n of ['osla', 'sig', 'marta', 'nilo']) { const h = new Human(A.glb[n], { style: n, prop: n === 'sig' ? hammerMesh() : n === 'marta' ? ladleMesh() : null }); const [x, z, ry] = W.npc[n]; h.root.position.set(x, W.floorY(x, z), z); h.root.rotation.y = ry; h.yaw = ry; this.scene.add(h.root); W.col.circle(x, z, .42); this.npc[n] = h; }
    this.crowd = new Crowd(this); this.props(); for (let i = 0; i < SOLID.length; i += 2) W.col.circle(SOLID[i] / 2, SOLID[i + 1] / 2, .2, 1.3).thin = true; this.smash = new Smash(this, A.tex); this.quest(0, true); this.stage(); this.p.place(0, 145.2, Math.PI);
    // 不動的建築依材質合成一次畫完；影子分成不動和會動兩層（vendor/smooth/）
    { const kind = new Map(), put = (L, R) => { for (const c of L || []) { const k = c.m.geometry.uuid; if (!kind.has(k)) kind.set(k, { L: [], R: c.r || R }); kind.get(k).L.push(c); } }; for (const c of W.treeC) c.m.castShadow = true; put(W.ryeC, low ? 95 : 140); put(W.wildC); put(W.treeC, low ? 190 : 270); W.patches = [...kind.values()].map(k => new Patch(W.g, k.L, k.R)); }
    // 柱子、布旗和麥稈擋在鏡頭和主角中間時化開（索引 S21）。逐像素判斷，合成一次畫的建築不會整片消失；要在合併之前接好
    this.sight = createSeeThrough(); for (const m of new Set([W.mats.iron, W.mats.cloth, ...W.patches.map(p => p.m.material)])) if (m.isMeshStandardMaterial) { this.sight.patch(m); const f = m.onBeforeCompile, k = m.customProgramCacheKey; m.onBeforeCompile = (s, r) => { f.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('vThin > .5', 'vThin > .5 && vSight.y > sightHero.y-.9'); }; m.customProgramCacheKey = () => 'feet ' + k.call(m); } // 腳底高度以下是地板，不化開
    // 預先烘好的間接光（第 61 層的做法）：巷子、簷下會暗，太陽從石板和牆面彈回來，夜裡的牆被街燈照出顏色。手機檔只接建築和地面
    if (A.light?.field) { const gi = W.gi = new GI(); gi.add('field', A.light.field, { x0: -320, z0: -330, span: 640 }); for (const [n, s] of [['under', 64], ['gallery', 112], ['king', 64]]) gi.add(n, A.light[n], { x0: -s / 2, z0: -s / 2, span: s, push: .5 }); gi.use('field'); gi.U.uGiLamp.value.setRGB(1, .60, .29); if (low) W.g.traverse(o => { if (o.name === 'Human' || o.name === 'patch') o.traverse(q => q.userData.noGI = true); }); for (const r of low ? [W.g, ...Object.values(this.halls).map(h => h.g)] : [this.scene]) gi.attach(r); }
    for (const g of [W.g, ...Object.values(this.halls).map(h => h.g)]) { const L = packStill(g); if (!this.q.low) addFront(g, L, new Set([W.mats.iron, W.mats.cloth])); } // 鐵件和布旗會局部化開，不先佔深度。手機的顯示卡自己會略過被擋住的像素
    yield '黑麥高原'; this.wild = new Expanse(this); this.wild.rehearse(); yield '城裡和村子的人'; this.kills = {}; this.tales = new Tales(this); this.folk = new Folk(this); this.throng = new Throng(this); this.throng.people('town'); this.shade = new LayeredShadow(this.r, W.sun); this.shade.collect(W.g, ...Object.values(this.halls).map(h => h.g)); this.scene.matrixWorldAutoUpdate = false; this.titleCam(0); yield '完成';
  }
  // 按 LINK START 之前先彩排：每個房間、每種怪物、Boss 和同伴都真的畫過一次，玩到一半就不用臨時準備
  *prepare() {
    const W = this.W, K = this.halls.king, keep = this.spare = ['rat', 'weevil', 'weevilX', 'guard'].map(t => new Foe(this, t, 0, 0, { noexp: true })), B = new Boss(this, K), ar = this.ally.h.root, was = ar.visible, C = this.camera, P = this.p.p.clone(), yaw = this.p.yaw; keep.push(B); // 留一份不丟掉，著色器才不會被釋放
    const dim = [], sky = this.W.skyO.group, inSky = o => { for (; o; o = o.parent) if (o === sky) return true; return false; }; this.scene.traverse(o => { if ((o.isMesh || o.isPoints) && !o.visible && o.material.isShaderMaterial && !inSky(o)) dim.push(o); }); /* 天空自己決定什麼時候換上完整版；彩排完把它藏回去，白天就會是黑的 */ yield 'compile';
    for (const pl of ['field', 'rye', 'under', 'gallery', 'king']) {
      const out = pl === 'field' || pl === 'rye', at = out ? (pl === 'rye' ? { x: -130, z: 112 } : P) : this.halls[pl].spawn, y = out ? W.floorY(at.x, at.z) : this.halls[pl].floorY(at.x, at.z) || 0; if (!out) this.room(pl); ar.visible = true; for (const o of dim) o.visible = true; keep.forEach((f, i) => { if (f !== B) { this.scene.add(f.root); f.root.visible = true; f.root.position.set(at.x + i * 1.6 - 2.4, y, at.z - 4); } }); this.p.p.set(at.x, y, at.z); W.sunT.set(at.x, y, at.z); W.sunP.set(at.x + 30, y + 120, at.z + 40);
      C.position.set(at.x, y + 2, at.z + .5); if (out) for (const q of W.patches) q.update(C.position); yield* this.shots(pl);
    }
    for (const f of keep) (f === B ? K.g : this.scene).remove(f.root); B.gear.detach(); this.fx.clear(); ar.visible = was; for (const o of dim) o.visible = false; this.p.p.copy(P); this.p.yaw = yaw; this.leave(); this.titleCam(0); this.shadowTime = -9;
  }
  // 一次把這個場景的東西全部畫過（不管在不在鏡頭裡），畫在很小的一塊
  *shots() { const c = this.cine, k = c?.scale ?? 1; this.camera.lookAt(this.p.p.x, this.p.p.y + 1, this.p.p.z - 9); if (c) c.scale = .08; try { rehearse(this.scene, () => this.draw()); } finally { if (c) c.scale = k; } yield; }
  // 帳頁、糧箱、指引光柱、練習沙袋、纜車
  props() {
    const W = this.W, mk = f => { const k = new Kit(); f(k); return k.build(W.mats); }; const beacon = new THREE.Mesh(new THREE.CylinderGeometry(.5, .5, 60, 12, 1, true).translate(0, 30, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uC: { value: new THREE.Color('#ffb45a') }, uT: W.su.uT }, vertexShader: 'varying vec2 v; varying float f; void main(){ v=uv; vec4 q=modelViewMatrix*vec4(position,1.); vec3 n=normalize(normalMatrix*vec3(position.x,0.,position.z)); vec3 e=normalize(vec3(q.x,0.,q.z)); f=smoothstep(4.,16.,-q.z)*pow(abs(dot(n,e)),1.8); gl_Position=projectionMatrix*q; }', fragmentShader: 'varying vec2 v; varying float f; uniform vec3 uC; uniform float uT; void main(){ float a=pow(1.-v.y,2.6)*(.17+.05*sin(uT*2.5-v.y*30.)); gl_FragColor=vec4(uC*a*f,1.); }' })); beacon.frustumCulled = false; this.beacon = beacon; this.scene.add(beacon);
    this.pageM = D.PAGES.map(([x, z], i) => { const g = mk(k => { k.box('plain', .44, .02, .60, mat4(0, 0, 0, .06, 0, .05), '#e9dfc6'); for (let j = 0; j < 6; j++) k.box('plain', .30, .024, .018, mat4(-.02, .004, -.2 + j * .075, .06, 0, .05), '#5b4a3c'); k.box('plain', .09, .03, .09, mat4(.13, .006, .21, .06, .4, .05), '#a5382c'); k.add('stone', new THREE.IcosahedronGeometry(.10, 0), mat4(-.12, .07, -.14, i, i, 0), '#8f877c'); }); g.position.set(x, W.floorY(x, z) + .05, z); g.rotation.y = i * 1.3; W.g.add(g); return g; });
    this.chestM = D.CHESTS.map(([x, z]) => { const y = W.floorY(x, z), g = new THREE.Group(), b = mk(k => { k.box('wood', 1.0, .5, .62, mat4(0, .25, 0), '#8d7354'); for (const s of [-.36, .36]) k.box('iron', .09, .54, .66, mat4(s, .25, 0), '#8d929d'); }), l = mk(k => { k.box('wood', 1.02, .12, .64, mat4(0, .05, .31), '#a3886a'); for (const s of [-.36, .36]) k.box('iron', .09, .15, .68, mat4(s, .05, .31), '#8d929d'); k.box('iron', .16, .18, .06, mat4(0, .02, .64), '#c0a86e'); }); l.position.set(0, .5, -.31); g.add(b, l); g.position.set(x, y, z); g.rotation.y = (x * 7) % 6; g.lid = l; W.g.add(g); W.col.circle(x, z, .5, .8); return g; });
    for (const [x, z] of D.BIRDS) { const g = mk(k => { k.add('grain', heapGeo(1.3, .16, x), null, '#c3964c'); }); g.position.set(x, W.ground(x, z), z); W.g.add(g); }
    this.bellM = D.BELLS.map(([x, z], i) => { const g = mk(k => { k.cyl('stone', .55, .42, .4, mat4(0, .12, 0), '#8f877c', 9); for (const s of [-1, 1]) k.box('iron', .14, 3.3, .14, mat4(s * .72, 1.65, 0), '#6a6d75'); k.box('iron', 1.9, .14, .18, mat4(0, 3.32, 0), '#777a82'); k.box('stone', 2.0, .24, .7, mat4(0, .1, 0), '#8c857b'); k.box('iron', .06, .9, .06, mat4(0, 3.8, 0), '#6a6d75'); k.box('plain', .9, .26, .03, mat4(.3, 4.15, 0), '#a5382c'); }), b = mk(k => { k.cyl('brass', .36, .13, .56, mat4(0, -.44, 0), '#c9a24e', 14); k.cyl('brass', .38, .38, .07, mat4(0, -.72, 0), '#b08c40', 14); k.box('iron', .05, .22, .05, mat4(0, -.07, 0), '#777'); k.add('iron', new THREE.SphereGeometry(.08, 8, 6), mat4(0, -.78, 0), '#555'); }); g.add(b); g.bell = b; g.name = 'bell52'; g.position.set(x, W.floorY(x, z) - .05, z); g.rotation.y = i * .8 - .5; W.g.add(g); for (const s of [-.72, .72]) W.col.circle(x + Math.cos(g.rotation.y) * s, z - Math.sin(g.rotation.y) * s, .22, 3.2); return g; }); this.bellPose(0);
    this.cableM = new Ropeway(W);
    const S = this.sacks; W.trainPile.forEach(([x, z]) => S.add(x, z, 'field', { tag: 'train' })); this.plazaIn = []; for (let i = 0; i < 2; i++) { const s = S.add(0, 0, 'field', { tag: 'fix' }); S.into(s, W.plaza.rig.br, i, -W.plaza.rig.drop - .50, 1.15); } this.grain = [[-158, 90.8], [-178, 97], [-187, 69], [-150, 103]].map(([x, z]) => S.add(x, z, 'field', { tag: 'grain' })); for (const [n, H] of [['under', this.halls.under], ['gallery', this.halls.gallery]]) for (const [x, z] of H.sacks) S.add(x, z, n, { tag: n }); this.last = S.add(W.cityHoist.x + 2.6, W.cityHoist.z + 1.2, 'field', { tag: 'last' }); this.last.m.visible = false; this.last.st = 'gone';
  }
  // 支線「風鈴的銷子」：0 還沒接、1 裝銷子、2 完成。bellC：all 夜裡也響、day 入夜綁起來
  bellPose(dt) { const W = this.W; this.bellM.forEach((g, i) => { const b = g.bell; if (this.bellL.includes(i)) { const k = Math.max(W.gust || 0, (W.warn || 0) * .5), t = W.su.uT.value; b.position.set(0, 3.24, 0); b.rotation.set(Math.sin(t * 5.2 + i) * .42 * k, 0, Math.sin(t * 3.7 + i * 2) * .16 * k); } else { b.position.set(.34, .74, .62); b.rotation.set(1.25, .4, .3); } }); }
  bells() { // 每一格：預警有沒有提早、夜裡響不響
    const W = this.W, on = this.bellL.length >= 3 && this.place === 'field', night = W.night > .5; W.early = on && (!night || this.bellC !== 'day'); this.loud = on && night && this.bellC === 'all' && this.bellQ >= 2; const w = W.warn > 0; if (w && !this.warned && W.early && this.mode === 'play') { let b = null, d = 1e9; for (const [x, z] of D.BELLS) { const e = Math.hypot(x - this.p.p.x, z - this.p.p.z); if (e < d) { d = e; b = [x, z]; } } this.snd.play('chime', d < 60 ? { x: b[0], y: 3, z: b[1] } : { x: this.p.p.x + (b[0] - this.p.p.x) / d * 24, y: 3, z: this.p.p.z + (b[1] - this.p.p.z) / d * 24 }); } this.warned = w; this.bellPose();
  }
  mend(i) {
    const P = this.p, W = this.W, [x, z] = D.BELLS[i]; if (W.gust > .2) return this.ui.toast('風太大，銷子對不準孔。等風過去', 3); P.yaw = yawTo(P.p, { x, z }); this.snd.play('pawl', P.p);
    P.busy('pull', 1.6, () => { if (this.bellL.includes(i)) return; this.bellL.push(i); this.snd.play('clack', P.p); this.snd.play('chime', { x, y: 3, z }); P.gain(6000, 0); this.ui.toast(this.bellL.length >= 3 ? '三座風鈴都掛回去了。回去找希格' : `「${D.BELL_TX[i]}」的風鈴掛回去了　${this.bellL.length}／3`, 4); this.save(); });
  }
  sig() {
    const who = this.npc.sig, P = this.p, forge = () => this.ui.forge(this), done = c => { this.bellC = c; this.bellQ = 2; P.gain(45000, 1000); P.pot += 2; this.snd.play('quest'); this.ui.toast('支線完成：風鈴的銷子　回復藥水 ×2', 4); this.save(); if (this.Q.i >= 15) this.tell(); this.say(c === 'all' ? 'bellAll' : 'bellDay', null, who); };
    const ask = () => this.ui.choice('用三顆倉鼠鐵齒磨銷子？', [[P.mat.tooth >= 3 ? '交出三顆鐵齒' : `鐵齒不夠（${P.mat.tooth}／3）`, P.mat.tooth >= 3 ? '希格磨成三支銷子，地圖會標出風鈴的位置' : '麥田附近的鐵齒倉鼠會掉', () => { if (P.mat.tooth < 3) return this.ui.toast('先去麥田找鐵齒倉鼠', 3); P.mat.tooth -= 3; this.bellQ = 1; this.snd.play('hammer'); this.snd.play('quest'); this.ui.toast('支線：風鈴的銷子', 3.4); this.save(); }], ['先磨劍', '風鈴之後再說', forge]]);
    if (this.bellQ === 1 && this.bellL.length >= 3) return this.say('bell2', () => this.ui.choice('夜裡要不要讓風鈴響？', [['讓它響一整夜', '夜裡也有提早的預警，但夜裡的怪物會從遠兩成五的地方發現你', () => done('all')], ['入夜綁起來', '夜裡很安靜，陣風的預警也變回原來的長度', () => done('day')]]), who);
    if (this.bellQ === 1) return this.say('bell1', forge, who); if (this.bellQ === 0 && this.Q.i >= 4) { if (this.bellAsk) return ask(); return this.say('bell0', () => { this.bellAsk = true; ask(); }, who); } this.say('sig', forge, who);
  }
  // 依任務進度擺好場景（讀檔、任務推進時都會跑）
  stage() {
    const i = this.Q.i, n = this.Q.n, W = this.W, S = this.sacks, br = W.bridge, U = this.halls.under, G = this.halls.gallery; if (i > 1 && !this.plazaIn.length) for (const s of S.L.filter(s => s.tag === 'train').slice(0, 2)) this.panIn(s); if (i === 2 && !this.birds.on) this.birds.place(...D.BIRDS[Math.min(n, 2)]); if (i !== 2 && this.birds.on && i > 3) this.birds.hide();
    if (i >= 4 && !this.ally.h.root.visible) { this.ally.show(YAN[0], YAN[1], YAN[2]); if (i > 4) this.ally.on = true; } const want = i > 5 ? 3 : i === 5 ? n : 0; while (br.load < want) { const s = this.grain.find(s => s.st === 'ground'); if (!s) { br.load = want; break; } this.hopIn(s); }
    U.mech.forEach((m, k) => { m.done = i > 9 || (i === 9 && k < n); m.up = m.done ? 1 : 0; }); if (this.flag === 'stove') { W.stoveOn(2.2); W.stoveFire.i = 26; this.p.warm = i >= 12 && i < 15; } if (this.flag === 'cable') this.cableM.ready = true; W.greatN = i > 13 ? 0 : .52; if (i === 11 && this.last.st === 'gone') { this.last.m.visible = true; this.last.st = 'ground'; S.home(this.last); } if (i > 11 && this.last.st === 'ground') { this.last.st = 'gone'; this.last.m.visible = false; } if (i > 14) { W.stoveOn(2.2); W.stoveFire.i = 26; this.halls.king.gate.position.y = 9; }
  }
  dropMesh() { if (!this._dm) { const k = new Kit(); k.cyl('iron', .95, .86, 1.0, mat4(0, .5, 0), '#7d8088', 14); k.cyl('iron', 1.0, 1.0, .16, mat4(0, .14, 0), '#696c74', 14); k.add('iron', new THREE.TorusGeometry(.32, .09, 6, 14), mat4(0, 1.25, 0), '#8d929d'); for (let i = 0; i < 3; i++) k.box('plain', .08, .34, .02, mat4((i - 1) * .2, .56, .93), '#d8c9a4'); this._dm = k.build(this.W.mats); } return this._dm.clone(); }
  // ── 常用 ──
  cue(p, red = false) { this.cueN = (this.cueN || 0) + 1; this.cueR = red; this.fx.glint(p, red); this.snd.play(red ? 'glintr' : 'glint', p); }
  draw() {
    this.fx.footprints(this.p, this.env, this.place);
    const folk = this.feetL ??= []; folk.length = 0;
    if (this.ally.on || this.ally.h.root.visible) folk.push(this.ally.h);
    if (this.place === 'field') { for (const n in this.npc) folk.push(this.npc[n]); if (this.crowd) for (const w of this.crowd.L) folk.push(w.h); for (const h of this.folk.humans()) if (h.root.visible) folk.push(h); } for (const h of this.throng.humans()) folk.push(h);
    if(this.place==='reach')for(const h of this.crossing.people)if(h.root.visible)folk.push(h);
    this.fx.others(folk, this.p.p, this.env, this.place);
    // 建築的影子走幾步才重算，人物的影子每一格都算；光的方向跟著存起來的那一層走
    this.shade.aim(this.W.sunT, this.W.sunP, this.time - (this.drawT ?? this.time), this.place); this.drawT = this.time;
    this.camera.updateMatrixWorld(); this.scene.updateMatrixWorld(); this.crop(); const C = this.camera.position; this.sacks.swarm.update(this.scene, (x, z) => (x - C.x) ** 2 + (z - C.z) ** 2 < 14400); this.smash.swarm.update(this.scene, (x, z) => (x - C.x) ** 2 + (z - C.z) ** 2 < 4900);
    if (this.cine) { this.cine.u.time.value = this.W.su.uT.value; try { this.cine.render(this.scene); if (!this.bad) return; } catch (e) { console.error(e); } this.bad = false; this.plain(); } this.r.render(this.scene, this.camera); }
  // 鏡頭外的人不畫身體，影子照樣有
  crop() {
    const c = this.camera; FR.setFromProjectionMatrix(PM.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse));
    const one = (root, skins, y, r) => { const m = root.matrixWorld.elements; SP.center.set(m[12], m[13] + y, m[14]); SP.radius = r; const on = FR.intersectsSphere(SP); for (const s of skins) if (s) { s.layers.enable(LIVE); on ? s.layers.enable(0) : s.layers.disable(0); } };
    const man = h => { if (h.root.visible) one(h.root, h.y.skins, .95, 1.7); }; man(this.p.h); man(this.ally.h); for (const n in this.npc) man(this.npc[n]); for (const w of this.crowd.L) man(w.h); for (const h of this.folk.humans()) man(h); for (const h of this.throng.humans()) man(h);
    for (const f of this.foes) { if (!f.skins) { f.skins = []; f.m.traverse(o => { if (o.isSkinnedMesh) f.skins.push(o); }); } if (f.root.visible) one(f.root, f.skins, f.hy, f.big ? 6.5 : 2.6); }
  }
  // 機器太慢：關掉電影光影，回到一般算圖
  plain() { this.cine?.dispose?.(); this.cine = this.W.cine = null; ['field','reach'].includes(this.place) ? this.W.setTime() : this.W.indoor(this.Hsun); }
  stop(t, k = .05) { this.hs = Math.max(this.hs, t); this.hsK = k; }
  // 頓幀、震動、鏡頭收縮用計畫共用的打擊手感（索引 S32）
  get feel() { return this._feel ??= createFeel({ vibrate: browserVibrate(), reducedMotion: !this.quakes }); }
  shake(a) { this.feel.shake.add(Math.min(.95, .16 + a * .6) * this.quakes); }
  landed(o) { this.stop(hitStop(o) / 60, .05); this.feel.setOptions({ motion: !!this.quakes }); this.feel.landed(o); }
  take(f, max) { if (this.tok.has(f)) return true; if (this.tok.size >= max) return false; this.tok.add(f); return true; }
  release(f) { this.tok.delete(f); }
  fight() { let b = null, d = 24; if (this.boss && this.boss.alive && !['sleep'].includes(this.boss.st)) return this.boss; for (const f of this.foes) if (f.alive && f.aware) { const e = dist(f.p, this.p.p); if (e < d && Math.abs(f.p.y - this.p.p.y) < 3.2) { d = e; b = f; } } return b; }
  did(k) { this.done[k] = (this.done[k] || 0) + 1; if (k in this.stats) this.stats[k]++; }
  spawn(type, x, z, o) { const f = new Foe(this, type, x, z, o); this.foes.push(f); return f; }
  clearFoes() { this.foes.forEach(f => f.dispose && f.dispose()); this.foes = []; this.tok.clear(); this.nest = null; }
  onKill(f) { const P = this.p; this.kills[f.type] = (this.kills[f.type] || 0) + 1; if (f.type === 'weevilX' && !f.noexp) { this.weevilX = true; this.after(1, () => { this.save(); if (this.Q.i >= 15) this.tell(); }); } if (!f.noexp) P.gain(f.D.exp, f.D.col); const n = f.D.dn || 1; if (Math.random() < .75 || f.big) { P.mat[f.D.drop] += n; this.ui.gain2(D.MAT[f.D.drop], n); } if(f.route)this.crossing.kill(f); if (f.grp) f.grp.left--, f.grp.T = 0; const Q = this.Q; if (f.quest === 'rats' && Q.i === 3) { Q.n++; this.ui.quest(this); if (Q.n >= 3) this.after(1.2, () => { this.ally.show(YAN[0], YAN[1], YAN[2]); this.quest(4); }); } this.stop(.08, .15); }
  onDeath() { this.deaths++; if (this.p.sack) this.p.dropSack(); this.snd.play('dead'); this.slow = 1; this.tok.clear(); this.after(1.7, () => { this.mode = 'dead'; this.ui.dead(this, () => this.revive()); }); }
  after(t, f) { (this.q2 ||= []).push({ t, f }); }
  tween(d, f, end) { this.tw.push({ t: 0, d, f, end }); }
  revive() { const P = this.p; P.dead = false; P.hp = P.max; P.st = 100; P.pot = Math.max(P.pot, 3); P.h.stop(); P.lock = null; this.slow = 0; if(this.place==='reach')this.crossing.enter({...routes[this.crossing.i],resume:true}); else if (this.place === 'king') this.startBoss(true); else if (this.place !== 'field') this.enter(this.place); else { const c = this.check(); this.clearFoes(); P.place(c[0], c[1], c[2]); this.cam.yaw = c[2]; } if (this.ally.on) this.ally.warp(); this.mode = 'play'; P.inv = 3; P.busy('getup', 1.2, null); this.ui.hud(true); }
  check() { const P = this.p.p; if (outside(P.x, P.z)) return this.wild.back(P.x, P.z); const L = this.points().filter(q => q.ok && gorge(q.x, q.z) > 0 && (q.z > 24) === (P.z > 24)); if (!L.length) L.push(this.points()[0]); L.sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z)); const q = L[0]; return [q.x, q.z, q.a]; }
  points() { const i = this.Q.i; return [{ n: '懸穀城 轉移門', x: 0, z: 145.2, a: Math.PI, ok: true }, { n: '斷橋 南端', x: BRIDGE.x, z: 53, a: Math.PI, ok: i >= 5 }, { n: '北崖 瞭望台', x: LOOK.x, z: LOOK.z - 3, a: 0, ok: i >= 7 }, { n: '司秤塔 塔門前', x: TOWER.x, z: TOWER.z + 38, a: Math.PI, ok: i >= 13 }]; }
  travel(q) { if(q.sea!=null)return this.crossing.go(q);this.fade(() => { if (this.p.sack) this.p.dropSack(); if (this.place !== 'field') this.leave(); this.clearFoes(); this.goto(q.x, q.z, q.a);this.save(); }); }
  goto(x, z, a) { this.p.place(x, z, a); this.cam.yaw = a; this.cam.pitch = .16; this.camSnap = true; if (this.ally.on) { this.ally.drop(); this.ally.warp(); } this.zone = null; }
  fade(f) { this.mode = 'cut'; this.ui.fade(true); this.after(.45, () => { f(); this.after(.15, () => { this.ui.fade(false); if (this.mode === 'cut' && !this.cut) this.mode = 'play'; }); }); }
  // ── 場景切換 ──
  // 只換畫面：燈、天空、哪一間看得到
  room(pl) {
    const H = this.halls[pl], W = this.W; W.gi?.use(pl); this.place = W.room = pl; this.env = this.envs[pl]; W.g.visible = false; W.snow.visible = pl === 'under'; for (const n in this.halls) this.halls[n].g.visible = n === pl; for (const n in this.npc) this.npc[n].root.visible = false; this.beacon.visible = false; const S = this.Hsun = H.sun; W.sun.color.set(S.c); W.sun.intensity = S.i; W.hemi.color.set(S.hc); W.hemi.groundColor.set(S.gc); W.hemi.intensity = S.hemi; W.indoor(S); W.hallLights(H.lights); W.expo = S.expo;
  }
  enter(pl) {
    const H = this.halls[pl]; if (this.p.sack) this.p.dropSack(); this.ally.drop(); this.clearFoes(); this.fx.clear(); this.room(pl); this.p.place(H.spawn.x, H.spawn.z, H.spawn.a); this.cam.yaw = H.spawn.a; this.cam.pitch = .16; this.camSnap = true; if (this.ally.on) this.ally.show(1.6, H.spawn.z + .8, Math.PI); this.zone = null;
    for (const s of this.sacks.L) if (s.place === pl && s.st !== 'gone') this.sacks.home(s);
    if (pl === 'under') { H.mech.forEach((m, k) => { m.sacks = []; m.beam.R = 0; m.beam.L = m.done ? 0 : m.need; m.beam.n = m.beam.want; m.up = m.done ? 1 : 0; }); if (this.Q.i <= 9) for (const [t, x, z] of [['rat', -4, 6], ['rat', 5, 2]]) this.spawn(t, x, z, { quest: 'u' }); if (this.Q.i === 9 && this.Q.n === 1) this.spawn('guard', 0, -14, { quest: 'u' }); }
    if (pl === 'gallery') { for (const l of H.lift) { l.sacks = []; l.beam.R = 0; l.st = 'low'; l.set(0); l.beam.n = l.beam.want; } this.spawn('rat', -3, 26, { quest: 'g' }); this.spawn('rat', 3, 22, { quest: 'g' }); this.spawn('guard', 0, 29, { quest: 'g' }); this.spawn('weevil', 2, -1, { quest: 'g' }); this.spawn('weevil', -2, -6, { quest: 'g' }); this.spawn('weevilX', 0, -31, { quest: 'g' }); }
  }
  leave() { if(this.place==='reach'){this.clearFoes();this.fx.clear();this.p.lock=null;return this.crossing.leave()} const W = this.W; this.clearFoes(); this.fx.clear(); if (this.boss) { this.boss.dispose(); this.boss = null; } this.place = 'field'; this.env = this.envs.field; this.Hsun = null; W.g.visible = true; W.snow.visible = true; for (const n in this.halls) this.halls[n].g.visible = false; for (const n in this.npc) this.npc[n].root.visible = true; W.outdoor(); this.zone = null; W.setTime(); }
  startBoss(quick) { this.snd.score?.load(); const H = this.halls.king; if (this.boss) { this.boss.dispose(); this.boss = null; } this.enter('king'); H.gate.position.y = 0; H.chainM.visible = true; H.dust.visible = false; H.rig.bl.rotation.x = H.rig.br.rotation.x = 0; this.boss = new Boss(this, H); this.foes = [this.boss]; if (this.ally.on) this.ally.show(2.2, 22, Math.PI); this.ui.boss(null); this.camSnap = true; this.bossT = 0; if (quick) { this.boss.set('intro'); this.boss.t = 1.9; this.ui.boss(this.boss); this.cut = null; } else this.intro(); }
  intro() {
    const B=this.boss,C=this.camera,eye=C.position.clone(),angle=C.quaternion.clone();
    this.mode='cut';this.ui.hud(false);
    this.after(.2,()=>this.ui.sub('雁荻','整個房間就是一座秤。站到輕的那一側，牠衝過來，鏈子就會不夠長。',5.8));
    this.cut={t:0,d:arrivalDuration,f:t=>{
      if(t>.7&&B.st==='sleep')B.set('intro');
      arrival(this,B,t);
      // 最後一秒直接取碰撞修正後的實戰鏡位，避免交還操作時跳鏡。
      if(t>=5.2){
        const k=this.ui.set.calm||this.ui.set.brief||!this.ui.set.shake?1:smooth(5.2,arrivalDuration,t);
        eye.copy(C.position);angle.copy(C.quaternion);
        const lens=C.fov;
        this.I.lx=this.I.ly=0;
        this.p.lock=B;this.camSnap=true;
        this.fovB=C.aspect<1?66:56;
        this.camera3(0);
        C.position.lerp(eye,1-k);C.quaternion.slerp(angle,1-k);
        C.fov=lerp(lens,C.fov,k);C.updateProjectionMatrix()
      }
      if(t>2.8&&!this.cut.n){this.cut.n=1;this.ui.bossName(D.BOSS)}
    },end:()=>{
      this.mode='play';this.ui.hud(true);this.ui.boss(B);this.p.lock=B
    }}
  }
  onBossDown() { this.p.gain(420000, 12000); for (const k in D.SPOILS) this.p.mat[k] += D.SPOILS[k]; this.p.lock = null; this.p.inv = 99; this.slow = 0; const H = this.halls.king; this.after(3.0, () => { this.snd.play('win'); this.ui.boss(null); this.W.sun.intensity = H.sun.i * 1.2; this.stats.time = this.bossT; this.p.crown = true; this.tween(4, k => { H.gate.position.y = 9 * smooth(0, 1, k); }); this.snd.play('gate'); this.after(1.8, () => { this.mode = 'menu'; this.ui.clear(this, () => { this.p.inv = 0; this.quest(14); this.mode = 'play'; this.ally.st = 'follow'; }); }); }); }
  // 銜接第 51、53 層
  flags() { return { ...D.flags({ q: this.Q.i, fl: this.flag, pn: this.pageN || 0, wx: this.weevilX, bl: this.bellQ, bc: this.bellC }), ...(this.tales ? this.tales.flags() : {}), ...(this.wild ? this.wild.flags() : {}) }; }
  tell() { return this.told = report(this.flags()); }
  finish() { this.quest(15); this.tell(); this.p.warm = false; this.fade(() => { this.leave(); this.stage(); this.W.tod = .772; this.goto(-13, 118, -1.1); this.ally.show(-15.2, 119.4, -.9); this.after(1.2, () => this.ui.ending(this)); }); }
  // 沒人找的時候，尼洛在帳桌後踱步
  pace(n, h, dt, near) {
    if (n !== 'nilo' && n !== 'osla') return 0; const W = this.W, p = h.root.position, c = h.pc || (h.pc = { t: 4 + Math.random() * 4, x: p.x, z: p.z, v: 0, home: true }); if (!c.pts) { c.pts = []; for (let k = 0; k < 16; k++) { const a = k / 16 * TAU, R = n === 'osla' ? 2.4 : 1.3; let ok = true; for (let r = .3; r <= R; r += .3) { const q = { x: c.x + Math.sin(a) * r, z: c.z + Math.cos(a) * r }, x0 = q.x, z0 = q.z; if (r > .85) W.col.resolve(q, .4, p.y); if (Math.hypot(q.x - x0, q.z - z0) > .02 || Math.abs(W.floorY(x0, z0) - p.y) > .06) { ok = false; break; } } if (ok) c.pts.push([c.x + Math.sin(a) * R, c.z + Math.cos(a) * R]); } }
    c.t -= dt; const stop = near && dist(p, this.p.p) < 5.5 || h.talk || h.act; let v = 0; if (!c.go && c.t < 0 && !stop && c.pts.length) { const q = c.home ? c.pts[(Math.random() * c.pts.length) | 0] : [c.x, c.z]; c.go = q; c.home = !c.home; }
    if (c.go) { const dx = c.go[0] - p.x, dz = c.go[1] - p.z, d = Math.hypot(dx, dz); c.a = Math.atan2(dx, dz); if (stop || d < .12) { if (d < .12 || h.talk) { c.go = null; c.t = 5 + Math.random() * 7; } } else if (Math.abs(wrapA(c.a - h.root.rotation.y)) < .7) v = Math.min(.95, d * 2.2 + .2); }
    c.v = damp(c.v, v, 6, dt); const a = h.root.rotation.y; p.x += Math.sin(a) * c.v * dt; p.z += Math.cos(a) * c.v * dt; return c.v;
  }
  // ── 任務 ──
  quest(i, init) { const Q = this.Q; Q.i = i; Q.n = 0; if (!init) { this.snd.play('quest'); this.stage(); this.ui.quest(this, true); this.save(); if (i === 12 && mean(this) < 10) this.after(5, () => this.ui.toast('鐵頷披著銅甲。' + readiness(this) + '。糧路簿有備料委託', 6)); } }
  // 同時只追一個目標：選了新的，其他三種就放下
  solo(k) { if (k !== 'tale' && this.tales) this.tales.track = ''; if (k !== 'walk' && this.wild?.goal) { this.wild.goal = this.wild.route = null; } if (k !== 'reach') this.crossing.s.track = ''; if (k !== 'book' && this.book) this.book.track = ''; }
  // 人在城外、要去的地方在城裡：沿著路一段一段帶回去，不直接指向幾公里外
  target() {
    const t = this.aim(), P = this.p.p; if (!t || this.place !== 'field' || t.kind === 'tale' || !this.wild || this.wild.goal || edgeOf(P.x, P.z) < 420 || edgeOf(t.x, t.z) > 384) return t;
    const H = this.homing ??= { road: plan({ x: 0, z: 172 }), t: 0, s: null }; if (!H.s || this.time > H.t || Math.hypot(H.s.x - P.x, H.s.z - P.z) < 14) { H.s = H.road.lead(P.x, P.z); H.t = this.time + .6; } return H.s ? { x: H.s.x, z: H.s.z, name: '回懸穀城', kind: 'home' } : t;
  }
  aim() {
    { const t = this.tales.target(); if (t) return t; }
    if(this.place==='reach')return this.crossing.guide();
    if(this.place==='field'){const way=this.wild?.target();if(way)return way}
    const guided=goal(this); if(guided)return guided;
    const i = this.Q.i, W = this.W, H = this.halls, P = this.p, south = P.p.z > 24; if (this.place === 'under') { if (i === 9) { const m = H.under.mech.find(m => !m.done); if (!m) return null; if (m.beam.even) return m.lever; if (P.sack) return m.bin; const s = this.nearSack('under'); return s || m.bin; } return i === 10 ? H.under.exit : null; }
    if (this.place === 'gallery') { const l = H.gallery.lift.find(l => P.p.y < l.y1 - 1); if (!l) return H.gallery.door; if (l.st === 'high') return l.hook; /* 人在下層、台在上層：指向叫得動它的吊鉤 */ if (l.st !== 'low') return l.ride; if (l.beam.even) return l.ride; if (P.sack) return l.hook; return this.nearSack('gallery', l.y0) || l.hook; } if (this.place === 'king') return i === 14 ? this.ally.p : null;
    switch (D.QUEST[i]?.m) {
      case 'osla': { const p = this.npc.osla.root.position; return { x: p.x, z: p.z }; } case 'plaza': return P.sack ? { x: -4.4, z: 96 } : this.nearSack('field', null, 'train') || { x: -4.4, z: 96 }; case 'birds': return this.birds.at; case 'rats': { const f = this.foes.find(f => f.quest === 'rats' && f.alive); return f ? f.p : { x: RATS[0][0], z: RATS[0][1] }; } case 'yandi': return this.ally.p;
      case 'bridge': return P.sack ? W.bridge.at : this.nearSack('field', null, 'grain') || W.bridge.at; case 'look': return P.p.z > 47 || south && Math.abs(P.p.x - BRIDGE.x) > 5 ? { x: BRIDGE.x, z: 46 } : P.p.z > -26 && P.p.x < BRIDGE.x + 5 ? { x: BRIDGE.x, z: -29 } : W.look; case 'hoist': return south ? W.cityHoist : W.hoist; case 'exit': return W.hoist;
      case 'last': return P.sack ? (dist(P.p, W.stove) < dist(P.p, W.cableL) ? W.stove : W.cableL) : this.last; case 'king': return this.flag === 'cable' ? (south ? W.cable : W.towerGate) : south ? W.cityHoist : W.galDoor; } return i === 13 ? W.towerGate : null;
  }
  nearSack(pl, y = null, tag = null) { let b = null, d = 1e9; for (const s of this.sacks.L) if (s.st === 'ground' && s.place === pl && (y == null || Math.abs(s.y - y) < 2) && (!tag || s.tag === tag) && this.ally.want !== s) { const e = dist(s, this.p.p); if (e < d) { d = e; b = s; } } return b; }
  // ── 秤與糧袋 ──
  panIn(s) { const Z = this.W.plaza; this.plazaIn.push(s); this.sacks.into(s, Z.rig.bl, this.plazaIn.length - 1, -Z.rig.drop - .50, 1.15); Z.beam.L = this.plazaIn.length; this.snd.play('hopper', { x: -4.4, z: 96 }, .5); if (this.Q.i === 1) { this.Q.n = Math.min(2, Z.beam.L); this.ui.quest(this); } }
  hopIn(s) { const br = this.W.bridge; this.sacks.into(s, br.hop, br.load, -.42, 1); br.load++; if (this.mode !== 'load') this.snd.play('hopper', br.at, .6); }
  grab(s, x, y, z) { s.x = x; s.y = y; s.z = z; s.m.removeFromParent(); this.p.lift(s); } // 從斗裡搬出來
  *scales() { // 走到秤旁邊能做的事
    const P = this.p, W = this.W, Q = this.Q, H = this.halls; if (this.place === 'field') {
      const Z = W.plaza, L = this.plazaIn; if (P.sack && P.sack.tag === 'train' && L.length < 3) yield { x: -4.4, z: 97.4, r: 2.4, l: '放進左斗', f: () => { P.yaw = yawTo(P.p, { x: -4.4, z: 96 }); P.lay(s => this.panIn(s), null, true); } }; else if (!P.sack && L.length && Q.i <= 1 && !Z.beam.even) yield { x: -4.4, z: 97.4, r: 1.9, l: '拿回一袋', f: () => { const s = L.pop(); Z.beam.L = L.length; if (Q.i === 1) { Q.n = Math.min(2, L.length); this.ui.quest(this); } P.yaw = yawTo(P.p, { x: -4.4, z: 96 }); this.grab(s, P.p.x + Math.sin(P.yaw) * .52, P.p.y + .75, P.p.z + Math.cos(P.yaw) * .52); } };
      const br = W.bridge; if (P.sack && P.sack.tag === 'grain' && br.load < 3 && Q.i >= 5) yield { x: br.at.x, z: br.at.z, r: 2.6, l: '倒進橋頭的懸斗', f: () => { P.yaw = Math.PI / 2 + .9; P.lay(s => this.bridgeIn(s), null, true); } };
      if (P.sack && P.sack.tag === 'last') { yield { x: W.stove.x, z: W.stove.z, r: 4.2, l: '把最後一袋送進公灶', f: () => this.choose('stove') }; yield { x: W.cableL.x, z: W.cableL.z, r: 3, l: '把最後一袋當纜車的配重', f: () => this.choose('cable') }; }
    } else if (this.place === 'under') for (const m of H.under.mech) { if (m.done) continue; const b = m.bin, n = m.sacks.length; if (P.sack && n < 3) yield { x: b.x, z: b.z + 1.5, r: 2.4, l: '放進配重斗', f: () => { P.yaw = yawTo(P.p, b); P.lay(s => { this.sacks.into(s, m.rig.br, m.sacks.length, -m.rig.drop - .55, 1.3); m.sacks.push(s); m.beam.R = m.sacks.length; this.snd.play('hopper', b, .6); }, null, true); } }; else if (!P.sack && n && !m.beam.even) yield { x: b.x, z: b.z + 1.5, r: 1.9, l: '拿回一袋', f: () => { const s = m.sacks.pop(); m.beam.R = m.sacks.length; P.yaw = yawTo(P.p, b); this.grab(s, P.p.x + Math.sin(P.yaw) * .52, P.p.y + .75, P.p.z + Math.cos(P.yaw) * .52); } }; if (m.beam.even && !P.sack) yield { x: 0, z: m.z + 1.7, r: 2.4, l: '拉開棘爪', f: () => this.free(m) }; }
    else if (this.place === 'gallery') for (const l of H.gallery.lift) { const n = l.sacks.length, h = l.hook, at = P.p.y < l.y0 + 1.5 && P.p.y > l.y0 - 1.5; if (at && l.st === 'low') { if (P.sack && n < 3) yield { x: h.x, z: h.z, r: 2.3, l: '掛上吊鉤，送進配重斗', f: () => { P.yaw = Math.PI / 2; P.lay(s => this.hookUp(l, s), null, true); } }; else if (!P.sack && n && !l.beam.even) yield { x: h.x, z: h.z, r: 1.8, l: '降回一袋', f: () => { const s = l.sacks.pop(); l.beam.R = l.sacks.length; P.yaw = Math.PI / 2; this.grab(s, P.p.x + .52, P.p.y + .75, P.p.z); } }; } if (at && l.st === 'high') yield { x: h.x, z: h.z, r: 2.3, l: '叫升降台下來', f: () => this.lift(l, false) }; if (dist(P.p, l.ride) < 2 && Math.abs(P.p.y - l.y) < .6 && !P.sack && l.st !== 'move') yield { x: l.ride.x, z: l.ride.z, r: 2, l: l.st === 'high' ? '放棘爪，降下去' : '拉棘爪，升上去', f: () => { if (l.st === 'low' && !l.beam.even) return this.ui.toast(l.sacks.length < l.need ? `配重不夠，還差 ${l.need - l.sacks.length} 袋` : '配重太重了，降回一袋', 3); P.busy('pull', 1.55, () => this.lift(l, l.st === 'low')); } }; }
  }
  bridgeIn(s) { const br = this.W.bridge; this.hopIn(s); if (this.Q.i !== 5) return; this.Q.n = br.load; this.ui.quest(this); this.save(); this.shake(.2); if (br.load === 1) this.after(1.6, () => { if (this.place !== 'field') return; this.ui.toast('麥香把穀象引來了。先放下糧袋再打', 3); for (const [x, z] of [[-192, 62], [-214, 66]]) { const f = this.spawn('weevil', x, z, { quest: 'amb' }); this.fx.dust(f.p, 14, 3, .9); f.wake(); } }); if (br.load >= 3) this.after(2.4, () => { this.snd.play('clack', br.at); this.shake(.3); this.ui.toast('斷橋平了，可以過去了', 3); this.quest(6); }); }
  hookUp(l, s) { const o = s.m, H = this.halls.gallery; H.g.add(o); s.st = 'in'; const x = 4.6, y0 = l.y0 + 1.5, y1 = l.b.position.y + .2; o.scale.setScalar(1); this.snd.play('winch', l.hook, .7); this.tween(1.5, k => { const e = smooth(0, 1, k), a = smooth(.7, 1, k); o.position.set(lerp(x, 2.65, a), lerp(y0, y1 + .8, Math.min(1, e * 1.25)), l.z + lerp(3.0, 0, a)); o.rotation.set(0, k * 2, 0); }, () => { this.sacks.into(s, l.b, l.sacks.length, -.62, 1.5); l.sacks.push(s); l.beam.R = l.sacks.length; this.snd.play('hopper', l.hook, .7); }); }
  lift(l, up) { l.st = 'move'; this.riding = true; const P = this.p, al = this.ally, on = Math.abs(P.p.x - l.ride.x) < 2.05 && P.p.z > l.z - 2.25 && P.p.z < l.z + 1.95 && Math.abs(P.p.y - l.y) < 1; this.snd.play('winch', l.ride); this.snd.play('gate', l.ride, .6); if (al.on && on) { al.st = 'ride'; al.show(l.ride.x - 1.1, l.z - .9, Math.PI); } this.tween(4.6, k => { l.set(up ? smooth(0, 1, k) : 1 - smooth(0, 1, k)); if (on) { P.y = P.p.y = l.y; if (al.st === 'ride') al.p.y = l.y; const X = l.ride.x, Z = l.z; P.p.x = clamp(P.p.x, X - 1.5, X + 1.5); P.p.z = clamp(P.p.z, Z - 1.4, Z + 1.4); } if (((k * 14) | 0) !== l.tk) { l.tk = (k * 14) | 0; this.snd.play('pawl', l.ride, .8); } }, () => { l.st = up ? 'high' : 'low'; this.riding = false; if (al.st === 'ride') al.st = 'follow'; this.snd.play('clack', l.ride); this.shake(.2); }); }
  free(m) { const P = this.p, H = this.halls.under; P.yaw = Math.PI; P.busy('pull', 1.6, () => { m.done = true; m.beam.L = 0; this.snd.play('clack', m); this.snd.play('gate', m); this.shake(.4); this.tween(5, k => { m.up = smooth(0, 1, k); }); this.Q.n++; this.ui.quest(this); if (this.Q.n >= 2) { this.ui.toast('第二座也上去了。城裡在敲鐘', 4); this.after(1.5, () => this.snd.play('bell')); this.after(2, () => this.quest(10)); } else { this.save(); this.ui.toast('冬糧升上去了。還有一座', 3); this.after(2.2, () => { if (this.place !== 'under') return; this.ui.toast('棘爪的聲音吵醒了鏽秤衛', 3); const f = this.spawn('guard', 0, -14, { quest: 'u' }); this.fx.dust(f.p, 12, 3, .8); f.wake(); }); } }, { x: 0, z: m.z + 1.62 }); for (const t of [.55, .8, 1.05]) this.after(t, () => this.snd.play('pawl', m, 1)); }
  choose(k) { const st = k === 'stove', P = this.p, W = this.W; this.ui.choice(st ? '把最後一袋麥送進公灶？' : '把最後一袋麥當成纜車的配重？', [[st ? '倒進鍋裡' : '放進配重斗', st ? '全城今晚喝得到稠粥，你也能喝一碗（體力上限 +12%）。王房要走雙斗糧廊' : '纜車直接越過峽谷到塔門前，少走一段路。城裡今晚還是稀湯', () => { P.yaw = yawTo(P.p, st ? W.stove : W.cableL); P.lay(s => { this.sacks.into(s, W.g, 0, -99); s.st = 'gone'; s.m.visible = false; this.flag = k; if (st) { this.snd.play('hopper', P.p); this.after(.8, () => this.say('marta2', () => { P.warm = true; P.max = P.full(); P.hp = P.max; P.pot += 2; this.snd.play('heal'); this.quest(12); }, this.npc.marta)); } else { this.snd.play('hopper', P.p); this.snd.play('winch', P.p); this.cableM.ready = true; this.after(1.2, () => { this.ui.toast('配重落定，纜車可以動了', 3); this.quest(12); }); } }, null, true); }], ['再想想', '袋子還在你肩上', () => { }]]); }
  // ── 互動 ──
  trace() { const P = this.p.p, o = this.wild.o; return this.wild.marks.inters(P.x + o.x, P.z + o.z); }
  *inters() {
    if(this.place==='reach'){yield* this.tales.inters(this.crossing.i);yield* this.crossing.inters();yield* this.throng.inters();yield* this.trace();return}
    if(this.place==='field'&&outside(this.p.p.x,this.p.p.z)){yield* this.tales.inters(-1);yield* this.folk.inters();yield* this.chat();yield* this.wild.inters();yield* this.throng.inters();yield* this.trace();return}
    if(this.place==='field'&&!this.p.sack){yield* this.tales.inters(-1);yield* this.folk.inters();yield* this.chat();yield* this.throng.inters();yield* this.trace()}
    if(this.place==='field'&&!this.p.sack)yield* actions(this);
    const W = this.W, Q = this.Q, P = this.p; yield* this.scales(); const pos = n => this.npc[n].root.position; if (this.place === 'field') {
      if (!P.sack) {
        yield { x: pos('osla').x, z: pos('osla').z, r: 3, l: '和烏絲菈說話', f: () => Q.i > 1 && this.tales.aside('osla') || this.say(Q.i === 0 ? (this.viaStairs ? 'oslaS' : 'osla0') : Q.i === 1 ? 'osla1' : Q.i < 6 ? 'oslaN' : Q.i < 14 ? 'oslaU' : 'oslaW', () => { if (Q.i === 0) this.quest(1); }, this.npc.osla) }; yield { x: pos('sig').x, z: pos('sig').z, r: 3, l: '找希格強化武器', f: () => this.tales.aside('sig') || this.sig() }; if (this.bellQ === 1) for (let i = 0; i < 3; i++) if (!this.bellL.includes(i)) yield { x: D.BELLS[i][0], z: D.BELLS[i][1], r: 3, l: `裝上${D.BELL_TX[i]}風鈴的銷子`, f: () => this.mend(i) }; yield { x: pos('nilo').x, z: pos('nilo').z, r: 3.2, l: '看看尼洛的貨', f: () => this.tales.hail('nilo', -1) || this.tales.aside('nilo') || this.say('nilo', () => this.ui.shop(this), this.npc.nilo) }; yield { x: pos('marta').x, z: pos('marta').z, r: 2.8, l: '和瑪塔說話', f: () => this.tales.hail('marta', -1) || this.tales.aside('marta') || this.say(Q.i < 11 ? 'marta0' : Q.i === 11 ? 'marta1' : Q.i < 14 ? (this.flag === 'stove' ? 'marta2' : 'marta3') : 'martaW', null, this.npc.marta) };
        yield { x: W.stairs.x, z: W.stairs.z, r: 3.4, l: '往第 51 層的樓梯', f: () => this.say('stair') };
        yield { x: W.gate.x, z: W.gate.z + .4, r: 2.6, l: '使用轉移門', f: () => this.ui.travel(this) }; if (this.pages.length > this.pageN) yield { x: pos('nilo').x, z: pos('nilo').z + .1, r: 3.3, l: '把帳頁還給尼洛', f: () => { const n = this.pages.length - this.pageN; this.pageN = this.pages.length; this.snd.play('get'); P.gain(6000 * n, 220 * n); this.ui.toast(this.pageN >= 8 ? '八頁帳都對上了。尼洛塞給你三瓶藥水' : `已歸還 ${this.pageN}／8 張帳頁`, 3); if (this.pageN >= 8) P.pot += 3; this.save(); } };
        if (Q.i === 4 && this.ally.h.root.visible && !this.ally.on) yield { x: this.ally.p.x, z: this.ally.p.z, r: 3.2, l: '和雁荻談談', f: () => this.say('yandi0', () => { this.ally.on = true; this.quest(5); this.ui.ally(true); this.ui.toast('雁荻加入隊伍，會幫你扛一袋', 3); }, this.ally.h) };
        for (let i = 0; i < 8; i++) if (!this.pages.includes(i)) { const [x, z] = D.PAGES[i]; yield { x, z, r: 2.2, l: '撿起帳頁', f: () => { this.pages.push(i); this.pageM[i].visible = false; this.snd.play('get'); this.ui.toast(`帳頁「${D.PAGE_TX[i]}」　${this.pages.length}／8`, 3); P.gain(4000, 80); this.save(); } }; }
        for (let i = 0; i < D.CHESTS.length; i++) if (!this.chests.includes(i)) { const [x, z, k] = D.CHESTS[i]; yield { x, z, r: 2.4, l: '打開糧箱', f: () => { this.chests.push(i); this.snd.play('get'); this.chestM[i].lid.rotation.x = -1.7; if (k === 'potion') { P.pot += 2; this.ui.toast('拿到回復藥水 ×2', 3); } else if (k === 'col') { P.col += 900; this.ui.toast('拿到 900 珂爾', 3); } else { P.mat.tooth += 2; P.mat.shell += 2; this.ui.toast('拿到強化素材', 3); } this.save(); } }; }
        if (Q.i >= 7) yield { x: W.look.x, z: W.look.z, r: 2.4, l: '用望遠鏡看城底', f: () => this.scope() };
      }
      const S = P.sack; if (Q.i >= 8) { const go = f => () => { if (S) return this.ui.toast('先放下糧袋', 2); f(); }; yield { x: W.hoist.x, z: W.hoist.z, r: 2.6, l: '搭吊籠下去城底', f: go(() => { this.snd.play('winch'); this.fade(() => { if (Q.i === 8) this.quest(9); this.enter('under'); }); }) }; if (Q.i >= 11) yield { x: W.cityHoist.x, z: W.cityHoist.z, r: 2.4, l: Q.i === 11 ? '吊籠正在卸糧' : '搭吊籠到北崖', f: go(() => { if (Q.i === 11) return this.ui.toast('先決定最後一袋麥要去哪裡', 3); this.snd.play('winch'); this.fade(() => { this.clearFoes(); this.goto(W.hoist.x, W.hoist.z + 1.4, -1.2); }); }) }; }
      if (!S) { yield { x: W.galDoor.x, z: W.galDoor.z, r: 3.4, l: Q.i < 12 ? '糧廊的門鎖著' : '走進雙斗糧廊', f: () => { if (Q.i < 12) return this.ui.toast('門後的升降機沒有人看，現在進不去', 3); this.snd.play('gate'); this.fade(() => this.enter('gallery')); } }; if (this.flag === 'cable') { yield { x: W.cable.x, z: W.cable.z, r: 3, l: '坐上纜車', f: () => this.cable(true) }; yield { x: CABLE.x, z: CABLE.z1 - 1, r: 3.4, l: '坐纜車回城', f: () => this.cable(false) }; }
        yield { x: W.towerGate.x, z: W.towerGate.z + 1, r: 4.2, l: Q.i < 12 ? '塔門鎖著' : '推開司秤塔的門', f: () => { if (Q.i < 12) return this.ui.toast('塔門從裡面拴著，門縫後面有鏈子拖地的聲音', 3); if (Q.i > 13) return this.ui.toast('司秤塔已經攻略完成。樓上通往第 53 層', 3); if (this.flag === 'stove' && Q.i === 12) return this.ui.toast('正門拴著。從西邊的雙斗糧廊可以繞進王房', 3.5); this.toKing(); } }; }
    } else if (this.place === 'under') { const H = this.halls.under; yield { x: H.exit.x, z: H.exit.z, r: 2.4, l: Q.i < 10 ? '搭吊籠離開' : '搭吊籠回城', f: () => { if (P.sack) return this.ui.toast('先放下糧袋', 2); this.snd.play('winch'); const home = Q.i >= 10; this.fade(() => { this.leave(); if (home) this.goto(W.cityHoist.x, W.cityHoist.z + 1.2, .3); else this.goto(W.hoist.x, W.hoist.z + 1.4, 0); if (Q.i === 10) { this.after(.35, () => this.say('last0', () => this.quest(11), this.ally.h)); } }); } }; }
    else if (this.place === 'gallery') { const H = this.halls.gallery; yield { x: 0, z: 45, r: 2.4, l: '離開糧廊', f: () => this.fade(() => { this.leave(); this.goto(W.galDoor.x, W.galDoor.z + 2, W.galDoor.a ?? 0); }) }; if (P.p.y > 13) yield { x: H.door.x, z: H.door.z, r: 3, l: Q.i > 13 ? '王房已經空了' : '推開王房的門', f: () => { if (Q.i > 13) return this.ui.toast('大秤停在中間，沒有聲音', 3); this.toKing(); } }; }
    else if (this.place === 'king' && Q.i === 14) yield { x: this.ally.p.x, z: this.ally.p.z, r: 4, l: '和雁荻談談', f: () => this.say('yandiE', () => this.finish(), this.ally.h) };
    // 糧袋：附近有就扛，肩上有就能放
    if (P.sack) { if (!P.h.act) yield { x: P.p.x, z: P.p.z, r: 9, d: 7, l: '放下糧袋', f: () => P.lay() }; } else { const s = this.sacks.near(P.p, 1.9); if (s && s.tag !== 'fix' && (s.tag !== 'last' || Q.i === 11)) yield { x: s.x, z: s.z, r: 1.9, l: s.tag === 'train' ? '扛起沙袋' : s.tag === 'last' ? '扛起最後一袋麥' : '扛起糧袋', f: () => { if (this.ally.want === s) this.ally.want = null; P.lift(s); } }; }
  }
  // 大秤房跟著三個階段變：看得到秤（清亮）、麥粉遮住秤面（濁、暗）、秤鬆了（彩窗破掉，傍晚的紅光和風灌進來）
  // 有人住的地方白天一首、夜裡一首；路上和田裡一首；塔、倉、糧廊一首
  settled() { const P = this.p.p, o = this.wild.o; if (this.place !== 'field' && this.place !== 'reach') return 'tower'; const home = this.place === 'reach' ? P.z > 92 && Math.abs(P.x) < 60 : dist(P, TOWN) < 74 || hamlets.some(h => Math.hypot(h.x - P.x - o.x, h.z - P.z - o.z) < 52); return home ? (this.W.night > .6 ? 'warm' : 'town') : 'wild'; }
  hallMood(dt) {
    const b = this.boss, k = b && b.alive ? b.phase : b ? 4 : 1, M = this.moodAt ??= { a: 1, t: 1, k: 1 }; if (b !== M.b) { M.b = b; M.a = M.k = 1; M.t = 1; } if (k !== M.k) { M.a = M.k; M.k = k; M.t = 0; } if (M.t >= 1) return;
    const old = M.t; M.t = Math.min(1, M.t + dt / 4); if (M.t < 1 && (M.t * 16 | 0) === (old * 16 | 0)) return; const A = D.HALL_MOOD[M.a], B = D.HALL_MOOD[M.k], mix = (p, q) => '#' + new THREE.Color(p).lerp(new THREE.Color(q), M.t).getHexString();
    const S = { ...this.halls.king.sun, fd: lerp(A.fd, B.fd, M.t), fog: mix(A.fog, B.fog), expo: lerp(A.expo, B.expo, M.t) }; this.Hsun = S; this.W.sun.color.set(mix(A.c, B.c)); this.W.hemi.intensity = lerp(A.hemi, B.hemi, M.t); this.W.indoor(S);
  }
  // 雁荻跟著走的時候，看到世界變了會想說兩句
  *chat() { const a = this.ally; if (a.on && this.Q.i >= 5 && this.mode === 'play' && a.st === 'follow' && !this.p.sack && this.tales.pending('yandi')) yield { x: a.p.x, z: a.p.z, r: 2.6, d: 2.5, l: '和雁荻聊聊', f: () => this.tales.aside('yandi') }; }
  toKing() { this.snd.play('gate'); this.fade(() => { if (this.Q.i === 12) this.quest(13); this.startBoss(false); }); }
  scope() { const W = this.W, C = this.camera; this.mode = 'cut'; this.ui.hud(false); this.cut = { t: 0, d: 6.2, f: t => { const k = smooth(0, 6, t); C.fov = lerp(26, 20, k); C.updateProjectionMatrix(); C.position.set(LOOK.x + 1.6, 8.8, LOOK.z + 4.2); C.lookAt(lerp(-32, 26, k), lerp(-3, -7, k), 57); }, end: () => { this.ui.hud(true); this.camSnap = true; this.say('look', () => { if (this.Q.i === 7) { this.quest(8); this.after(.6, () => this.say('yandiL', null, this.ally.on ? this.ally.h : null)); } }); } }; }
  // 纜車橫越峽谷
  cable(go) {
    const P = this.p, al = this.ally, M = this.cableM, z0 = go ? DOCK.s : DOCK.n, z1 = go ? DOCK.n : DOCK.s, dir = Math.sign(z1 - z0), T = 25, e = V(); this.fade(() => {
      this.mode = 'cut'; this.ui.hud(false); this.clearFoes(); this.snd.play('winch', { x: CABLE.x, z: z0 }); P.place(CABLE.x, z0, go ? Math.PI : 0); P.setState('lift'); if (al.on) { al.st = 'ride'; al.show(CABLE.x + .9, z0 + .4, P.yaw); }
      M.busy = true; M.z = z0; M.v = 0; M.rx = M.vx = 0; let t0 = 0; this.camCar = null; const ride = () => { M.seat(-.6, dir * .5, e); P.p.copy(e); P.y = e.y; P.h.resetStride(); /* 跟著車廂走，不算自己在移動 */ if (al.on) { M.seat(.75, -dir * .35, e); al.p.copy(e); al.h.resetStride(); } };
      this.after(1.2, () => this.cut?.skip === false && this.ui.sub('纜車', this.ui.dev === 'touch' ? '點一下畫面可以略過' : '按 E 或點一下畫面可以略過', 4)); this.cut = { t: 0, d: T + 1.6, skip: false, f: t => {
        if (this.cut.skip && t < T + .5) { M.z = z1; M.v = 0; M.rx = M.vx = 0; this.cut.t = t = t0 = T + .5; this.camCar = null; }
        const dt = clamp(t - t0, 0, .05); t0 = t; M.step(dt, t < T ? dir * Ropeway.speed(t, T, Math.abs(z1 - z0)) : 0); if (t >= T) M.z += (z1 - M.z) * Math.min(1, dt * 6); ride();
        const k = clamp(t / T), C = this.camera, a = lerp(2.25, .85, smooth(0, 1, k)) + (go ? 0 : Math.PI), y = M.car.position.y - 12, far = Math.sin(Math.PI * k), D = 12.5 + 7 * far; C.fov = 58; C.updateProjectionMatrix(); e.set(CABLE.x + Math.sin(a) * D, y + lerp(5.4, 4.2, k), M.z + Math.cos(a) * D); e.y = Math.max(e.y, this.W.floorY(e.x, e.z) + 1.6); const q = this.camCar ??= e.clone(); q.lerp(e, 1 - Math.exp(-5 * dt)); C.position.copy(q); C.lookAt(CABLE.x, y + 2.9 + 3.4 * far, M.z + dir * 2.5);
        const tick = (Math.abs(M.z - z0) / 3.2) | 0; if (tick !== this.ct2) { this.ct2 = tick; this.snd.play('pawl', P.p, .4); } if (t > T + .9 && !this.cut.fd) { this.cut.fd = 1; this.ui.fade(true); }
      }, end: () => { M.busy = false; M.z = z1; M.v = 0; P.state = 'free'; al.st = 'follow'; this.ui.hud(true); this.mode = 'play'; const z = go ? CABLE.z1 - 3.4 : CABLE.z0 - .5; this.goto(CABLE.x, z, go ? -2.6 : 0); this.after(.2, () => this.ui.fade(false)); } };
    });
  }
  say(k, cb, who) { const T = typeof k === 'string' ? D.TALK[k] : k; this.mode = 'talk'; const P = this.p; P.v.set(0, 0, 0); if (who) { this.talker = who; who.talk = 1; P.yaw = yawTo(P.p, who.root.position); who.face = yawTo(who.root.position, P.p); if (who === this.ally.h) this.ally.yaw = who.face; } this.ui.talk(T[0] ? D.NAMES[T[0]] : null, T[1], () => { if (who) who.talk = 0; this.talker = null; this.mode = 'play'; cb && cb(); }); }
  // 介面上的秤：n 指針（-1 左重、+1 右重）、a 輕側方向（相對鏡頭）、t 文字、v 長條、bad 警告
  gauge() {
    const P = this.p, W = this.W, H = this.halls; if (this.place === 'king' && this.boss && this.boss.alive) { const B = this.boss; if (['sleep', 'intro'].includes(B.st)) return null; const c = this.cam.yaw, L = B.light; if (B.st === 'pin') return { n: B.hs * .2, t: '鏈子繃緊了，打頸扣！', v: 1 - B.t / B.stT, bad: 1 }; if (B.flipT < 1.7) return { n: null, t: '棘爪在響，輕重要對調了', v: B.flipT / 1.7, bad: 1 }; if (B.phase === 2) return B.codeA > 0 ? { a: Math.atan2(L, 0) - c, t: B.code === 1 ? '喀　　褐磚側是輕的' : '喀、喀　　灰磚側是輕的', v: B.flipT / 14 } : { n: null, t: '粉塵遮住秤面，聽棘爪', v: B.flipT / 14 }; const on = P.p.x * L > 3; return { a: Math.PI / 2 * L - c, t: on ? '你在輕側，引牠衝過來' : `輕側是${L < 0 ? '褐' : '灰'}磚那邊`, v: B.flipT / 14 }; }
    const bag = b => b.R > b.L ? `右邊重 ${b.R - b.L} 袋` : b.L > b.R ? `左邊重 ${b.L - b.R} 袋` : '兩邊一樣重'; let q = null; if (this.place === 'field') { if (this.Q.i <= 1 && dist(P.p, { x: 0, z: 96 }) < 13) q = W.plaza.beam; else if (this.Q.i === 5 && dist(P.p, W.bridge.at) < 22) return { n: W.bridge.beam.n, t: W.bridge.load < 3 ? `橋的北頭重，還差 ${3 - W.bridge.load} 袋` : '橋平了', v: W.bridge.load / 3 }; const e = this.env.wind(P.p.x, P.p.z); if (!q && e > .3) { if (W.warn > 0) return { w: 1, t: P.sack ? '陣風要來了，扛著糧袋站得穩' : '麥田低頭了，陣風要來了', v: W.warn }; if (W.gust > .1) return { w: 1, t: P.wind > .5 ? '陣風！躲到鐵屏後或舉盾' : '站穩了', v: W.gust, bad: P.wind > .5 }; } } else if (this.place === 'under') { const m = H.under.mech.find(m => !m.done && Math.abs(P.p.z - m.z) < 9); q = m && m.beam; } else if (this.place === 'gallery') { const l = H.gallery.lift.find(l => Math.abs(P.p.z - l.z) < 8 && Math.abs(P.p.y - l.y0) < 1.5 && l.st === 'low'); q = l && l.beam; }
    return q ? { n: q.n, t: bag(q), v: 1 - Math.min(1, Math.abs(q.R - q.L) / 3), ok: q.even } : null;
  }
  // ── 每幀 ──
  update(real) {
    if(this.reel){this.reel.tick(real);return;}
    const dt0 = Math.min(real, .05); let dt = dt0; if (this.hs > 0) { this.hs -= dt0; dt *= this.hsK; } if (this.slow) dt *= .35; this.sh = Math.max(0, this.sh - dt0 * 2.2); if (this.mode === 'menu') { this.snd.update(dt0, this.song, .4); return; } this.time += dt; if (['play', 'talk', 'cut'].includes(this.mode)) this.playT += dt0; const I = this.I, P = this.p, W = this.W, Q = this.Q, al = this.ally;
    if (this.q2) { for (const a of this.q2) a.t -= dt0; const r = this.q2.filter(a => a.t <= 0); this.q2 = this.q2.filter(a => a.t > 0); r.forEach(a => a.f()); } if (this.tw.length) { const L = this.tw; this.tw = []; for (const w of L) { w.t += dt0; w.f(Math.min(1, w.t / w.d)); if (w.t < w.d) this.tw.push(w); else w.end && w.end(); } }
    if (this.mode === 'title') this.titleCam(dt); I.poll && I.poll(dt0); if (this.mode !== 'play') { if (this.cut && this.cut.skip === false && this.cut.t > .8 && I.take('use', true)) this.cut.skip = true; I.clear(); }
    if (this.place === 'king') this.hallMood(dt0); if (this.blind > 0) this.ui.flour(this.blind = Math.max(0, this.blind - dt0));
    if (this.place === 'field' && this.mode !== 'title') { this.nests(dt); this.story(dt); }
    if(this.place==='reach')this.crossing.tick(dt);else if(this.place==='field'&&this.mode!=='title')this.crossing.tick(dt);
    P.update(dt, I); for (const f of this.foes) f.update(dt); this.foes = this.foes.filter(f => !f.gone); al.update(dt); if (this.boss && this.boss.alive && this.mode === 'play') { this.bossT += dt0; if (!P.dead && !['intro', 'shift', 'sleep'].includes(this.boss.st)) this.boss.bronze.advance(dt0); } if(this.place!=='reach'){this.birds.update(dt);this.smash.update(dt)} this.throng.update(dt); this.folk.update(dt); this.tales.tick(); if (P.buff && P.buff.t <= this.playT) { const m = meals[P.buff.id]; P.buff = null; P.max = P.full(); P.hp = Math.min(P.hp, P.max); this.ui.toast(m.zh + '的力氣用完了', 2.4); } if (this.place === 'field') { this.crowd.update(dt); const w = W.wxName(); if (w !== this.wxN) { if (this.wxN && this.mode === 'play' && !this.fight()) this.ui.toast({ clear: '雲散了，看得到塔頂', cloud: '鉛灰色的雲壓下來了', haze: '麥粉霧起來了。看不遠，怪物也一樣', rain: '下起細雨。石板會滑，麥香會淡' }[w], 3); this.wxN = w; } }
    for (const n in this.npc) { const h = this.npc[n]; if (!h.root.visible) continue;
      const distance = dist(h.root.position, P.p);
      h.model.visible = distance < (this.q.low ? 85 : 120);
      h.y.lod(distance > (this.q.low ? 5 : 14)); h.y.cast(distance < W.shR);
      if (distance > 60) continue;
      const near = distance < 7; const a = wrapA(yawTo(h.root.position, P.p) - h.root.rotation.y); h.look = damp(h.look, near ? clamp(a, -1, 1) : 0, 4, dt); h.root.rotation.y = dampA(h.root.rotation.y, h.talk ? h.face : h.pc && h.pc.go ? h.pc.a : h.yaw, 5, dt); h.update(dt, this.pace(n, h, dt, near)); if (h.talk) { if (h.act && !h.ges) h.stop(); h.ges = true; h.gt = (h.gt ?? .7) - dt; if (h.gt < 0) { h.gt = 3.2 + Math.random() * 2.6; h.play(Math.random() < .65 ? 'give' : 'yes'); } } else if (h.ges) { h.ges = false; h.gt = .7; h.stop(); } if (near && !h.seen && !h.talk) { h.seen = true; if (n === 'nilo' || n === 'osla') h.play(n === 'nilo' ? 'wave' : 'yes'); } if (h.seen && dist(h.root.position, P.p) > 30) h.seen = false;
      if (n === 'marta' && !h.talk && !h.act) h.play('stir'); if (n === 'sig' && !h.talk && dist(h.root.position, P.p) < 34) { h.ht = (h.ht ?? 1) - dt; if (h.ht < 0) { h.ht = 4.9; h.play('forge'); const a = h.act; for (const t of [.62, 1.48, 2.34]) this.after(t, () => { if (h.act !== a) return; this.snd.play('hammer', h.root.position); const w = W.forge; if (w) this.fx.burst(1, { x: w.x, y: w.y, z: w.z }, 8, 2.4, .4, .06, '#ffb060', { up: 1.5, grav: -7 }); }); } } }
    this.bells(); if (this.mode !== 'title') { this.wild.tick(dt); if (this.place === 'field') this.wild.life(dt, P.p.x, P.p.z); }
    // 機關
    if (this.place === 'field') { const Z = W.plaza; Z.beam.update(dt, dist(P.p, Z) < 30 ? this.snd : null, Z); Z.rig.set(Z.beam.n); const onB = Math.abs(P.p.x - BRIDGE.x) < 2.5 && Math.abs(P.p.z - BRIDGE.zc) < W.bridge.L && P.p.y > -4; W.bridge.update(dt, onB ? P.p.z : null, dist(P.p, W.bridge.at) < 70 ? this.snd : null); if (!this.cableM.busy) this.cableM.step(dt); }
    else if (this.place === 'under') for (const m of this.halls.under.mech) { m.beam.update(dt, this.snd, m); m.rig.set(m.beam.n); if (m.up) { m.rig.bl.position.y += m.up * 16; m.rig.bl.visible = m.up < .99; } else m.rig.bl.visible = true; } else if (this.place === 'gallery') for (const l of this.halls.gallery.lift) { l.beam.update(dt, l.st === 'low' && Math.abs(P.p.z - l.z) < 14 ? this.snd : null, l); l.nd.rotation.z = -clamp(l.beam.n, -1.08, 1.08) * 1.15; } else if (this.place === 'king') { if (!this.boss || !this.boss.alive) { const H = this.halls.king; H.beam.update(dt, null); H.setN(H.beam.n); H.idle(dt); H.dust.material.opacity *= .98; } }
    // 互動提示
    this.near = null; const fo = this.fight(); if (this.mode === 'play' && P.state === 'free' && !(fo && dist(fo.p, P.p) < 9 && !this.boss && !P.sack)) { let bd = 1e9; for (const q of this.inters()) { const d = Math.hypot(q.x - P.p.x, q.z - P.p.z), e = q.d ?? d; if (d < q.r && e < bd) { bd = e; this.near = q; } } } if (this.near && I.take('use', true)) { const f = this.near.f; this.near = null; f(); } if (I.take('switch', true)) { if (!al.switch()) this.ui.deny('sw'); } if (I.take('lock', true)) this.lock();
    this.fx.update(dt); if (this.cut) { this.cut.t += dt0; const c = this.cut; c.f(c.t); if (c.t >= c.d) { if (this.cut === c) this.cut = null; c.end(); } } else if (this.mode !== 'title') this.camera3(dt0); this.sight.update(this.p.p, dt0, this.mode === 'play'); { const av = P.h.y.avatar; if (av) { av.air = this.place==='reach' ? 1+.25*Math.sin(this.time*1.6)+this.crossing.breeze*Math.max(0,1-dist(P.p,this.crossing.vane)/32) : this.place === 'field' ? 1 + 1.2 * W.gust : .1; av.wind.set(W.windDir.x * .55, 0, W.windDir.y * .55); } } /* 頭髮和披肩吃這一層的陣風，進室內就靜下來 */ if (this.mode !== 'title') { const f = this.feel.step(dt0, this.mode === 'menu' || this.mode === 'talk'), C = this.camera; C.position.x += f.x; C.position.y += f.y; C.position.z += f.z; C.rotation.z += f.roll; if (this.cut) this.fovB = C.fov; else if (f.fov) { C.fov = this.fovB - f.fov; C.updateProjectionMatrix(); } }
    W.update(dt, this.camera, P.p, this.place !== 'field'); if (this.place === 'field') { W.haloU.uK.value = .10 + .30 * W.night; W.mats.glass.emissiveIntensity = .75 + 1.5 * W.night; paneLit.value = .38 + .48 * W.night; W.mats.glow.color.setScalar(1.3 + 1.5 * W.night); } else if (this.Hsun) { const [x, y, z] = this.Hsun.p, k = this.place === 'king' ? 0 : 1; W.sunT.set(0, P.p.y, P.p.z * k); W.sunP.set(x, P.p.y + y, P.p.z * k + z); } this.r.toneMappingExposure = W.expo;
    const T = this.mode === 'play' && this.place === 'field' ? this.target() : null; this.beacon.visible = !!T; if (T) this.beacon.position.set(T.x, this.wild && outside(T.x, T.z) ? groundY(T.x, T.z) - 1 : 0, T.z);
    this.snd.ear = { x: P.p.x, z: P.p.z, yaw: this.cam.yaw }; this.song = this.mode === 'title' ? 'title' : this.boss?.st==='dead'&&this.boss.t<8 ? 'balance' : this.boss && this.boss.alive ? (this.boss.st === 'sleep' ? 'tower' : ['', 'boss1', 'boss2', 'boss3'][this.boss.phase]) : fo ? 'fight' : this.settled(); if (this.song !== this.lastSong) { if (this.lastSong === 'fight' && (this.songT = (this.songT || 0) + dt0) < 3) this.song = 'fight'; else { this.lastSong = this.song; this.songT = 0; } } else this.songT = 0; const open = this.place === 'field' || this.place === 'reach'; this.snd.rain = open ? W.wx.rain : 0; this.snd.heat = this.boss ? 1 - this.boss.hp / this.boss.max : 0; this.snd.update(dt0, this.song, open ? .30 + W.warn * .3 + W.gust * .8 : this.place === 'under' ? .6 : .12, this.place); this.sounds(dt0);
    if (this.mode === 'play' || this.mode === 'talk') this.zones(); this.saveT = (this.saveT || 0) + dt0; if (this.saveT > 15 && this.mode === 'play' && !fo && !P.sack) { this.saveT = 0; this.save(); } this.ui.update(this, dt0); I.end && I.end();
  }
  // 環境裡會自己響的東西
  sounds(dt) { const S = this.snd, P = this.p.p, W = this.W, R = Math.random; if (this.place === 'field') { if (W.warn > 0 && !this.wn) { this.wn = 1; S.play('gust', { x: P.x - W.windDir.x * 20, z: P.z - W.windDir.y * 20 }, 1); } if (W.warn === 0 && W.gust === 0) this.wn = 0; if (R() < dt * .5 && dist(P, TOWN) < 80) S.play('cable', { x: -38 + R() * 76, z: 56 }, .5); if (R() < dt * .35 && dist(P, FIELD) < 80) { const f = W.fans[(R() * W.fans.length) | 0]; S.play('wood', { x: FIELD.x + (R() - .5) * 50, z: FIELD.z + (R() - .5) * 40 }, .5); } if (this.birds.on && R() < dt * 1.6) S.play('chirp', this.birds.at, .8); if (this.birds.on && this.birds.moving && R() < dt * 9) S.play('flap', this.birds.at, .5); } else if (this.place !== 'king' && R() < dt * .6) S.play('cable', { x: (R() - .5) * 30, z: P.z + (R() - .5) * 40 }, .5); }
  // 野外的任務觸發
  story(dt) {
    const Q = this.Q, P = this.p, W = this.W, al = this.ally; if (Q.i === 1 && W.plaza.beam.L === 2 && W.plaza.beam.level && this.mode === 'play') { this.lvT = (this.lvT || 0) + dt; if (this.lvT > .7) { this.lvT = -99; this.snd.play('clack', W.plaza); this.ui.toast('指針停在綠格了', 2.4); this.after(1.1, () => this.say('osla2', () => this.quest(2), this.npc.osla)); } } else if (Q.i !== 1) this.lvT = 0;
    if (Q.i === 2 && this.birds.on && !this.birds.moving && dist(P.p, this.birds.at) < 9) { Q.n++; this.ui.quest(this); this.snd.play('flap', this.birds.at, 1); if (Q.n < 3) { this.birds.fly(...D.BIRDS[Q.n]); this.ui.toast(['', '灰雀往西飛了。地上有黑麥', '又一堆。有人沿路撒的'][Q.n], 3); this.save(); } else { this.birds.fly(P.p.x - 30, P.p.z - 90, 34); this.after(4, () => this.birds.hide()); this.quest(3); this.ui.toast('麥堆旁邊有倉鼠，牠們的牙是鐵的', 3); } }
    if (Q.i === 6 && P.p.z < 6 && dist(P.p, W.look) < 9) this.quest(7);
    // 雁荻幫忙扛
    if (Q.i === 5 && al.on) { const br = W.bridge, left = 3 - br.load - (P.sack ? 1 : 0); if (!al.sack && !al.want && left > 0 && !this.hauled && al.st === 'follow' && !this.fight()) { let b = null, d = 40; for (const s of this.grain) if (s.st === 'ground') { const e = dist(s, al.p); if (e < d) { d = e; b = s; } } al.want = b; } if (al.want && al.want.st !== 'ground') al.want = null; al.goal = al.sack && br.load < 3 && dist(al.p, br.at) < 26 && !this.fight() ? { x: br.at.x - .9, z: br.at.z + 1.0, f: a => { const s = a.sack; a.sack = null; a.h.letGo(); a.h.wp.visible = true; a.goal = null; s.by = null; this.hauled = 1; this.bridgeIn(s); } } : null; if (br.load >= 3 && al.sack) al.drop(); } else { al.goal = null; al.want = null; if (al.sack && Q.i !== 5) al.drop(); }
  }
  zones() { if(this.place==='reach')return; const P = this.p.p; if (this.place === 'field' && outside(P.x, P.z)) { const q = this.wild.spot(P.x, P.z); this.haven = !!q.safe; if (q.id !== this.zone) { const o = this.zone; this.zone = q.id; if (o !== undefined && (q.id !== 'wild' || this.time - (this.wildT || -99) > 40)) { this.ui.area([q.zh, q.en], q.id); this.arrive(q.id, q.zh); } if (q.id === 'wild') this.wildT = this.time; } return; } this.haven = false; let z = P.z > 24 ? 'south' : 'north'; if (this.place !== 'field') z = this.place; else if (dist(P, TOWN) < 60 || (P.z > 48 && P.z < 80 && Math.abs(P.x) < 48)) z = 'town'; else if (dist(P, FIELD) < 62) z = 'mill'; else if (Math.abs(P.x - BRIDGE.x) < 9 && P.z > -30 && P.z < 54) z = 'bridge'; else if (dist(P, LOOK) < 15) z = 'look'; else if (dist(P, TOWER) < 52) z = 'tower'; else if (dist(P, SILO) < 26) z = 'silo'; else if (dist(P, OLD) < 26) z = 'old'; if (z !== this.zone) { const o = this.zone; this.zone = z; if (o !== undefined && o !== null || z === 'town' || z === this.place) { const A = { town: ['懸穀城', 'Hanging Granaries'], mill: ['風篩場', 'The Winnowing Field'], bridge: ['斷橋', 'The Broken Balance'], south: ['南崖麥田', 'South Rim'], north: ['北崖', 'North Rim'], look: ['瞭望台', 'The Brass Lookout'], tower: ['司秤塔', 'Tower of the Scale'], silo: ['東廢倉', 'The Empty Silos'], old: ['舊秤場', 'The Old Weighing Ground'], under: ['城底吊倉', 'Beneath the City'], gallery: ['雙斗糧廊', 'The Twin-Hopper Gallery'], king: ['王房', 'The Great Scale'] }[z]; this.ui.area(A, z); this.arrive(z, A[0]); } } }
  // 第一次走到一個地方，念一段看得到、聞得到的描寫；之後在地圖上點那個地方也讀得到
  arrive(id, name) { const t = describe(id), H = this.tales.heard; if (!t || H['p:' + id] || id === 'king') return; this.after(2.6, () => { if (this.mode !== 'play' || this.fight() || H['p:' + id]) return; H['p:' + id] = 1; this.ui.sub(name, t, 7); }); }
  nests(dt) { const P = this.p.p; if (edgeOf(P.x, P.z) > 460) { if (this.nest?.some(g => g.up)) for (const g of this.nest) if (g.up) { g.up = false; this.foes.forEach(f => { if (f.grp === g && f.alive) f.dispose(); }); } return; } this.nest ||= NESTS.map(([t, x, z, n]) => ({ t, x, z, n, left: 0, T: 0, up: false, cd: 0 })); if (this.Q.i === 3 && this.Q.n < 3 && !this.foes.some(f => f.quest === 'rats') && dist(P, { x: RATS[0][0], z: RATS[0][1] }) < 90) for (const [x, z] of RATS.slice(this.Q.n)) this.spawn('rat', x, z, { quest: 'rats', home: { x, z } });
    for (const g of this.nest) { const d = Math.hypot(g.x - P.x, g.z - P.z); g.cd = Math.max(0, g.cd - dt); if (!g.up && d < 72 && d > 24 && g.cd <= 0) { g.up = true; g.left = g.n; for (let i = 0; i < g.n; i++) { const a = i / g.n * TAU + g.x, f = this.spawn(g.t, g.x + Math.cos(a) * 3 * (g.n > 1), g.z + Math.sin(a) * 3 * (g.n > 1)); f.grp = g; } } else if (g.up && (d > 105 || g.left <= 0)) { if (g.left <= 0) g.cd = 150; g.up = false; this.foes.forEach(f => { if (f.grp === g && f.alive) f.dispose(); }); } } }
  lock() { const P = this.p; if (P.lock) { P.lock = null; return; } let b = null, bs = 1e9; for (const f of this.foes) if (f.alive) { const d = dist(f.p, P.p); if (d > 24 || Math.abs(f.p.y - P.p.y) > 3.2) continue; const s = d + Math.abs(wrapA(yawTo(P.p, f.p) - this.cam.yaw)) * 8; if (s < bs) { bs = s; b = f; } } P.lock = b; this.did('lock'); if (!b) this.cam.yaw = P.yaw; }
  wall(x, y, z) { const H = this.halls; if (this.place === 'king') {
      // 鐵門的門栓比圓牆更靠內，保留鏡頭近裁切面的寬度。
      const r = H.king.R;
      return Math.hypot(x, z) > r - 1.2 || (Math.abs(x) < 3.7 && (z > r - 1.9 || z < -r + 2.65));
    } if (this.place === 'gallery') return Math.abs(x) > H.gallery.X - .3 || z > 45.8 || z < -44.6 || y > H.gallery.base(z) + 13.4; return false; }
  camera3(dt) {
    const c = this.cam, P = this.p, I = this.I, C = this.camera, B = this.boss && this.boss.alive ? this.boss : null; c.yaw -= I.lx; c.pitch = clamp(c.pitch + I.ly, -.62, 1.15); if (I.lx || I.ly) { c.auto = 1.4; if (Math.abs(I.lx) > .01) this.did('look'); } else c.auto -= dt; I.lx = I.ly = 0; const por = C.aspect < 1;
    const L = P.lock; if (L && this.mode === 'play') { const a = yawTo(P.p, L.p); c.yaw = dampA(c.yaw, a, c.auto > 0 ? .8 : 4.5, dt); if (c.auto <= 0) c.pitch = damp(c.pitch, B ? .24 : .26, 2.5, dt); } else if (c.auto <= 0 && P.wish > .3 && P.state === 'free' && this.follow !== false) { const a = wrapA(P.yaw - c.yaw); if (Math.abs(a) < 2.4) c.yaw += clamp(a, -1, 1) * dt * .75; c.pitch = damp(c.pitch, .16, .5, dt); }
    const wide=B&&L===B&&c.auto<=0&&this.ui.set.shake&&!this.ui.set.brief&&['shift','stm','chn','chg','wgt'].includes(B.st);
    c.wide=damp(c.wide||0,wide?1:0,wide?5:2.9,dt);
    // 巨獸貼身時增加俯視空間。只在自動鎖定時介入，鏡頭距離仍走牆面檢測。
    const close=B&&L===B&&c.auto<=0?1-smooth(9,18,dist(P.p,B.p)):0;
    c.nearBoss=this.camSnap?close:damp(c.nearBoss||0,close,close>c.nearBoss?6:3,dt);
    const near=c.nearBoss;
    let want = near*(por?3.7:3.2)+c.wide*(por?1.45:1.1)+(por ? 5.9 : 4.5) + (B ? 2.4 : 0) + (P.sprint ? .5 : 0) + (P.sack ? .5 : 0); const fh = por ? 1.55 : 1.42; let fx = P.p.x, fy = Math.max(P.p.y, P.y - .6) + fh + c.wide*.46 + near*1.38, fz = P.p.z; if (this.talker) { const t = this.talker.root.position; fx = (fx + t.x) / 2; fz = (fz + t.z) / 2; want = por ? 4.4 : 3.4; c.yaw = dampA(c.yaw, yawTo(P.p, t) + .75, 3, dt); c.pitch = damp(c.pitch, .08, 3, dt); } c.d = damp(c.d, want, 5, dt); if (!c.f || this.camSnap) { c.f = V(fx, fy, fz); this.camSnap = false; c.d = want; c.dd = null; } const k = 1 - Math.exp(-15 * dt); c.f.x += (fx - c.f.x) * k; c.f.z += (fz - c.f.z) * k; c.f.y += (fy - c.f.y) * (1 - Math.exp(-9 * dt)); const cp = Math.cos(c.pitch), dx = -Math.sin(c.yaw) * cp, dy = Math.sin(c.pitch), dz = -Math.cos(c.yaw) * cp; const sh = L || por ? 0 : .32, rx = -Math.cos(c.yaw) * sh, rz = Math.sin(c.yaw) * sh; const ox = c.f.x + rx, oy = c.f.y, oz = c.f.z + rz;
    const E = this.env, FY = (x, z) => this.place === 'under' ? (Math.abs(x) < 9.6 && Math.abs(z) < 27.4 ? 0 : -99) : this.place === 'gallery' ? this.halls.gallery.base(z) : E.floorY(x, z);
    // 找出第一個阻擋位置，再把區間縮到一公分內。牆壁靠近時立刻縮鏡，離開才緩放。
    const parts = B && B.st !== 'dead' ? B.parts() : null;
    const blocked = q => {
      const x = ox + dx * q, y = oy + dy * q, z = oz + dz * q;
      if (y < FY(x, z) + .28 || E.col.blocked(x, y, z, .22) || this.wall(x, y, z)) return true;
      if (parts && y < 5 && q > 1.6) for (const part of parts) {
        if ((x - part.x) ** 2 + (z - part.z) ** 2 < (part.r * .95) ** 2) return true;
      }
      return false;
    };
    let d = c.d;
    const n = Math.ceil((d - .9) / .34), step = (d - .9) / n;
    for (let i = 0; i <= n; i++) {
      let hi = .9 + step * i;
      if (!blocked(hi)) continue;
      let lo = Math.max(.9, hi - step);
      for (let j = 0; j < 6; j++) {
        const mid = (lo + hi) / 2;
        if (blocked(mid)) hi = mid;
        else lo = mid;
      }
      d = lo;
      break;
    }
    c.dd = c.dd == null || d < c.dd ? d : damp(c.dd, d, 5, dt);
    C.position.set(ox + dx * c.dd, Math.max(oy + dy * c.dd, FY(ox + dx * c.dd, oz + dz * c.dd) + .22), oz + dz * c.dd); let ty = oy, tz = oz;
    if (this.place === 'king' && Math.abs(C.position.x) < 3.7) {
      const r = this.halls.king.R, z = C.position.z;
      C.position.z = clamp(z, -r + 2.65, r - 1.9);
      tz += C.position.z - z;
    }
    if (B && L) ty += .5 + (B.size-1)*.82 + near*.84;
    C.lookAt(ox - dx * 3, ty - dy * 3, tz - dz * 3); const am = this.ally.h.root; if (this.ally.on || am.visible) this.ally.h.model.visible = C.position.distanceTo(A0.copy(am.position).setY(am.position.y + 1.2)) > 1.25; P.h.model.visible = c.dd > (P.h.model.visible ? .98 : 1.10); const fov = (por ? 66 : 56) + near*(por?9:8) + (P.sprint ? 4 : 0) + (P.mv === 's2' && P.state === 'act' ? 6 : 0); C.fov = this.fovB = damp(this.fovB ?? C.fov, fov, 6, dt); C.updateProjectionMatrix();
  }
  // 起始畫面：站在南門屋頂的高度，正對秤亭和遠方的司秤塔。鏡頭慢慢推近又退開
  titleCam(dt) { this.W.tod = .36; const t = (this.tt = (this.tt || 0) + dt), C = this.camera, por = C.aspect < 1, a = Math.sin(t * .07), b = .5 - .5 * Math.cos(t * .05); C.fov = por ? 60 : 39; C.updateProjectionMatrix(); C.position.set(a * 3.4, (por ? 24 : 23) + Math.sin(t * .09) * .7, (por ? 206 : 208.5) - b * 6); C.lookAt(a * -1.2, por ? 9 : 26, 0); const P = this.p; if (P.p.z !== 145.2) P.place(0, 145.2, Math.PI); }
  // ── 存檔 ──
  dump() { const P = this.p; return { wild: this.wild.dump(), tales: this.tales.dump(), kl: { ...this.kills }, bf: P.buff ? [P.buff.id, Math.max(0, Math.round(P.buff.t - this.playT))] : null, outer:structuredClone(this.crossing.s), sea:this.crossing.i, freight: structuredClone(this.book), v: 1, q: this.Q.i, n: this.Q.n, lv: P.lv, exp: P.exp, col: P.col, pot: P.pot, mat: P.mat, w: P.wlv, ck: P.cloak, rk: P.rack, cr: P.crown, pg: this.pages, pn: this.pageN, ch: this.chests, tod: +(this.place==='reach'?this.crossing.tod:this.W.tod).toFixed(3), fl: this.flag, pt: Math.round(this.playT), de: this.deaths, fg: this.flags(), wx: this.weevilX ? 1 : 0, bq: this.bellQ, bm: this.bellL, bc: this.bellC, up: this.viaStairs ? 1 : 0, x: this.place === 'field' && this.envs.field.safe(P.p.x, P.p.z) ? [Math.round(P.p.x), Math.round(P.p.z)] : null, pl: this.place }; }
  save() { if (this.reel || this.mode === 'load' || this.mode === 'title') return; this.ui.store && this.ui.store(this.dump()); }
  load(s) { if(this.place==='reach')this.leave();this.crossing.s=fresh(s.outer);this.wild.restore(s.wild);this.tales.restore(s.tales);this.kills={};if(s.kl&&typeof s.kl==='object')for(const k in s.kl)if(Number.isInteger(s.kl[k])&&s.kl[k]>0)this.kills[k]=s.kl[k];this.book=ledger(s.freight); const P = this.p, W = this.W; Object.assign(P, { lv: s.lv, exp: s.exp, col: s.col, pot: s.pot, mat: { ...P.mat, ...s.mat }, wlv: s.w, cloak: !!s.ck, rack: !!s.rk, crown: !!s.cr }); this.pages = s.pg || []; this.pageN = s.pn || 0; this.chests = s.ch || []; this.flag = s.fl || null; W.tod = s.tod || .33; this.playT = s.pt || 0; this.deaths = s.de || 0; this.weevilX = !!s.wx; this.bellQ = s.bq || 0; this.bellL = Array.isArray(s.bm) ? s.bm.filter(i => D.BELLS[i]) : []; this.bellC = s.bc || null; this.viaStairs = !!s.up; let i = s.q; if (i === 14) i = 13; this.Q.i = i; this.Q.n = [2, 3, 5, 9].includes(i) ? s.n || 0 : 0; if (i === 12 && !this.flag) this.flag = 'stove'; this.stage(); P.buff = Array.isArray(s.bf) && meals[s.bf[0]] && s.bf[1] > 0 ? { k: meals[s.bf[0]].k, id: s.bf[0], t: this.playT + Math.min(900, s.bf[1]) } : null; P.max = P.hp = P.full(); this.pages.forEach(k => this.pageM[k].visible = false); this.chests.forEach(k => this.chestM[k].lid.rotation.x = -1.7); const ps = this.points(); let c = s.x ? [s.x[0], s.x[1], Math.PI] : null; if (!c || !this.envs.field.safe(c[0], c[1])) c = i === 9 || i === 10 ? [W.hoist.x, W.hoist.z + 1.4, 0] : i === 12 && s.pl === 'gallery' ? [W.galDoor.x, W.galDoor.z + 2, 0] : i === 13 ? [ps[3].x, ps[3].z, ps[3].a] : [ps[0].x, ps[0].z, ps[0].a]; P.place(...c); this.cam.yaw = c[2]; this.camSnap = true; if (i >= 5) { this.ally.on = true; this.ally.warp(); this.ui.ally(true); }
    this.folk.settle();
    if(Number.isInteger(s.sea)&&s.sea>=0&&s.sea<8)this.crossing.enter({...routes[s.sea],resume:true});
  }
  start(s) { this.mode = 'play'; this.camSnap = true; if (s) this.load(s); else { this.W.tod = .40; const S = this.W.stairs, up = this.viaStairs = !!this.up51; this.p.place(...(up ? [S.x, S.z - 1.5, Math.PI] : [0, 145.2, Math.PI])); this.cam.yaw = Math.PI; } if (this.Q.i >= 15) this.tell(); this.ui.hud(true); this.ui.quest(this, !s); }
}
