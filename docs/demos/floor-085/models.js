// 第二階段：載入第 85 層 glb（建築、野外魔物、Boss），擺放、碰撞與簡易遊走 AI。
// 模型皆由 scripts/build_floor_085_*.py 以 Blender 產生；手機使用 _low 版本。
import * as T from '../floor-041/three.module.min.js';
import { glb } from './glb.js';
import { shareTextures } from '../../shared/models/texture-budget.js';
import { blobShadow } from './kit.js';
import { addShell, groundAt, layDeck, layTreads } from './ground.js';
import { NODES, landing, heightAt, rng, routeDist, signedDist, LAKE, walkable , WATER_LEVEL } from './data.js';
import { thinArch } from './sight.js';

const node = (id) => NODES.find((n) => n.id === id);
// 平面朝向 (fx,fy) → glb 正面（局部 +z）的 rotation.y
const yawTo = (fx, fy) => Math.atan2(fx, -fy);

export const BUILDINGS = ['gate', 'stele', 'shop', 'inn', 'house-a', 'house-b', 'grotto', 'bridge'];
export const FOES = ['treefolk', 'mushroom', 'crab'];
export const FOE_MODEL = { freshcrab: 'crab' }; // R28：鮮蟹借毒蟹模型，另上色

const FILES = [...BUILDINGS.map((b) => `bld_${b}`), ...FOES.map((f) => `foe_${f}`), 'boss_trihead'], pathOf = (f, lowSpec) => `./models/${f}${lowSpec ? '_low' : ''}.glb`;
export const modelFiles = (lowSpec) => FILES.map((f) => pathOf(f, lowSpec));

export async function loadModels(lowSpec) {
  const out = {};
  await Promise.all(FILES.map(async (f) => { out[f] = await glb.loadAsync(pathOf(f, lowSpec)); }));
  shareTextures(BUILDINGS.map((b) => out[`bld_${b}`].scene), (m, slot) => slot); // 八種建築是同一張貼圖
  shareTextures(FOES.map((f) => out[`foe_${f}`].scene), (m, slot) => slot); // 三種魔物也是
  return out;
}

// 骨架模型複製：幾何與材質共用，骨架重新綁定（等同 SkeletonUtils.clone）
function cloneSkinned(src) {
  const map = new Map(), dst = src.clone(true);
  const walk = (a, b) => { map.set(a, b); a.children.forEach((c, i) => walk(c, b.children[i])); };
  walk(src, dst);
  src.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    const c = map.get(o);
    c.bind(new T.Skeleton(o.skeleton.bones.map((b) => map.get(b)), o.skeleton.boneInverses), o.bindMatrix);
  });
  return dst;
}

// 範本：COL_* 隱藏並在範本座標下算出平面矩形（只取高於地面 0.7 公尺的牆、柱；台階與地板可走上去）
function template(root) {
  root.updateMatrixWorld(true);
  const cols = [], box = new T.Box3();
  root.traverse((o) => {
    if (o.name.startsWith('COL_')) {
      o.visible = false;
      if (!o.isMesh) return;
      box.setFromObject(o);
      if (box.max.y < 0.7) return;
      if (box.max.y < 0.95 && box.min.y < 0.05 && box.max.x - box.min.x > 3 && box.max.z - box.min.z > 3) return; // R22 QA：寬而低的地板（橋面 0.9 m）可走上去，不當牆（否則流水迴廊傳送點卡死）
      cols.push({ x: (box.min.x + box.max.x) / 2, z: (box.min.z + box.max.z) / 2, hx: (box.max.x - box.min.x) / 2, hz: (box.max.z - box.min.z) / 2 });
    }
    if (o.isMesh) { o.frustumCulled = true; o.matrixAutoUpdate = true; }
  });
  return { root, cols };
}

function place(scene, collider, tpl, x, y, ry, { s = 1, h = null, tag = '' } = {}) {
  const g = tpl.root.clone(true);
  g.position.set(x, h ?? heightAt(x, y) - 0.12, -y);
  g.rotation.y = ry;
  g.scale.setScalar(s);
  g.name = tag || tpl.root.name;
  scene.add(g);
  const c = Math.cos(ry), sn = Math.sin(ry);
  for (const b of tpl.cols) {
    const lx = b.x * s, lz = b.z * s;
    collider.addBox(x + c * lx + sn * lz, y + sn * lx - c * lz, b.hx * s, b.hz * s, ry, tag);
  }
  return g;
}

export function placeBuildings(scene, gl, collider) {
  const tpl = {};
  for (const b of BUILDINGS) tpl[b] = template(gl[`bld_${b}`].scene);
  // A+B 連棟：B 接在 A 的 x=+7.5，隱藏 A 的右側牆
  const ab = new T.Group();
  const a2 = gl['bld_house-a'].scene.clone(true), b2 = gl['bld_house-b'].scene.clone(true);
  a2.traverse((o) => { if (o.name === 'HouseA_SideR') o.visible = false; });
  b2.position.x = 7.5;
  ab.add(a2, b2); ab.name = 'house-ab';
  tpl.ab = template(ab);
  tpl.ab.cols = tpl.ab.cols.filter((c) => !(Math.abs(c.x - 2.8) < 0.3 && c.hx < 1)); // 連接處的牆
  const placed = [];
  const put = (k, x, y, ry, o = {}) => { const g = place(scene, collider, tpl[k], x, y, ry, { tag: k, ...o }); placed.push({ kind: k, x, y, g }); return g; };

  // 尼德拉特：轉移門在原點面向北，石碑在門前偏西，西整備鋪、東旅店（前庭花園朝廣場）
  const gate = put('gate', 0, 0, Math.PI, { h: 0.78 });
  put('stele', -6, 18, Math.PI - 0.3, { h: 0.78 });
  put('shop', -30, 14, yawTo(1, 0));
  put('inn', 31, 18, yawTo(-1, 0));
  // 房舍：往霧林道的街兩側 8 處，加上門後南側 4 處；每三處一組連棟
  const r = rng(8501);
  const d = { x: -200 / 297, y: 220 / 297 }, n = { x: d.y, y: -d.x };
  const spots = [];
  for (const t of [48, 66, 84, 102]) for (const side of [-1, 1]) {
    const off = 15 + r() * 3;
    spots.push([d.x * t + n.x * off * side, d.y * t + n.y * off * side, yawTo(-n.x * side, -n.y * side)]);
  }
  for (const x of [-34, -12, 12, 34]) spots.push([x, -34 - r() * 4, yawTo(0, 1)]);
  spots.forEach(([x, y, ry], i) => {
    const k = i % 3 === 1 ? 'ab' : r() < 0.5 ? 'house-a' : 'house-b';
    put(k, x, y, ry + (r() - 0.5) * 0.12, { s: 0.93 + r() * 0.14 });
  });
  // 石窟入口石門：在 7 號節點往迴廊方向 8 公尺，正面朝來路
  const g7 = node('grotto'), pa = node('passage');
  const L = Math.hypot(pa.x - g7.x, pa.y - g7.y), ux = (pa.x - g7.x) / L, uy = (pa.y - g7.y) / L;
  { const g = put('grotto', g7.x + ux * 8, g7.y + uy * 8, yawTo(ux, uy)); g.updateMatrixWorld(true); g.traverse((o) => { if (o.isMesh && o.visible) layTreads(o.geometry, o.matrixWorld); }); g.traverse((o) => { if (o.isMesh && o.visible) addShell(collider, o.geometry, o.matrixWorld, 'grotto'); }); } // 門前石階與門檻
  // 目標卡 12-grotto-gate R5：拱門內改成深暗隧道，深處一點藍光（取代平板褐色內壁的觀感）
  {
    const c = document.createElement('canvas'); c.width = 64; c.height = 128; const x = c.getContext('2d');
    x.fillStyle = '#05080b'; x.fillRect(0, 0, 64, 128);
    const g = x.createRadialGradient(32, 78, 2, 32, 78, 30); g.addColorStop(0, 'rgba(70,140,200,0.6)'); g.addColorStop(0.35, 'rgba(20,50,80,0.4)'); g.addColorStop(1, 'rgba(5,8,11,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 128);
    const gx = g7.x + ux * 8 - ux * 1.6, gy = g7.y + uy * 8 - uy * 1.6;
    const tun = new T.Mesh(new T.PlaneGeometry(7, 10), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c) }));
    tun.position.set(gx, heightAt(gx, gy) + 5, -gy); tun.rotation.y = Math.atan2(ux, -uy) ; tun.name = 'grotto-tunnel'; tun.material.transparent = true; scene.add(tun); placed.dark = tun;
  }
  // grotto-gate-kit 以兩座 CrystalLamp 取代石門自帶晶燈
  placed[placed.length - 1].g.traverse((o) => { if (/Grotto_Main_Crystal/.test(o.name)) o.visible = false; });
  // 流水迴廊拱橋：每 8 公尺一節，沿主線
  const lk = node('lake'), bridges = [];
  for (let y = pa.y - 76; y <= pa.y + 4; y += 8) {
    const x = lk.x + (pa.x - lk.x) * (y - lk.y) / (pa.y - lk.y);
    bridges.push({ x, y, h: heightAt(x, y) - 0.1 });
    const ry = yawTo(pa.x - lk.x, pa.y - lk.y); put('bridge', x, y, ry, { h: heightAt(x, y) - 0.1 }); layDeck(x, y, heightAt(x, y) + 0.8, 2.6, 4.05, ry);
  }
  // 目標卡 corridor P0：兩側水槽的亮青色壓到石沿以下（只改橋的水材質一份）
  // 目標卡 corridor P1：橋面疊拱形陰影帶（每節重複）、水槽靠牆暗帶；只改橋自己的材質副本
  { const cache = new Map(), lp = (m, water) => { if (cache.has(m)) return cache.get(m); const c = m.clone();
      c.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vL; varying vec3 vLN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = position; vLN = normal;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vL; varying vec3 vLN;').replace('#include <map_fragment>', water
          ? '#include <map_fragment>\n{ float ax = abs(vL.x); diffuseColor.rgb *= (1.0 - 0.55 * (smoothstep(4.6, 5.6, ax) + 1.0 - smoothstep(2.9, 3.5, ax))) * (0.8 + 0.35 * smoothstep(0.55, 0.95, sin(vL.z * 2.3 + sin(vL.x * 3.1) * 1.5) * sin(vL.z * 0.9 - vL.x * 1.7))); }'
          : '#include <map_fragment>\n{ float top = smoothstep(0.85, 0.97, vLN.y) * (1.0 - smoothstep(2.3, 2.8, abs(vL.x))); float z = vL.z; float arch = smoothstep(0.15, 0.55, cos(z * 0.785398 + 0.6 * sin(vL.x * 1.2)));\n  diffuseColor.rgb *= 1.0 - 0.38 * top * arch; }'); };
      c.customProgramCacheKey = () => 'bridge-r11' + (water ? 'w' : 'm'); if (!water) thinArch(c); cache.set(m, c); return c; };
    for (const b of placed) if (b.kind === 'bridge') b.g.traverse((o) => { if (o.isMesh && /bld85_(main|water)/.test(o.material?.name)) o.material = lp(o.material, o.material.name === 'bld85_water'); }); }
  { const done = new Set(); for (const b of placed) if (b.kind === 'bridge') b.g.traverse((o) => { if (o.isMesh && o.material?.name === 'bld85_water' && !done.has(o.material)) { done.add(o.material); o.material.color.multiplyScalar(0.55); o.material.color.offsetHSL(0, -0.25, 0); } }); }
  let portal = null;
  gate.traverse((o) => { if (o.isMesh && /Portal/.test(o.name)) portal = o; });
  if (portal) { portal.material = portal.material.clone(); portal.material.transparent = true; portal.material.depthWrite = false; portal.material.color.set('#7fd6ff'); } // 目標卡 plaza P0 R8：門心偏青、不刷白
  return { placed, portal, bridges, dark: placed.dark, houses: spots.length };
}

// ── 野外魔物 ──
const ZONE_FOES = [
  // kind, 中心節點, 數量, 半徑, 過濾
  ['treefolk', 'shroud', 5, 60], ['treefolk', 'maze', 3, 45],
  ['mushroom', 'bounty', 7, 55],
  ['freshcrab', 'lake', 6, 'shore'], ['crab', 'passage', 3, 'trough'],
];

export class Foes {
  constructor(scene, gl, collider, lowSpec) {
    this.list = [];
    const r = rng(8585);
    for (const [kind, nid, count, rad] of ZONE_FOES) {
      const src = gl[`foe_${FOE_MODEL[kind] || kind}`], nd = node(nid), speed = src.parser.json.extras?.walkSpeed ?? 0.6;
      for (let i = 0, guard = 0; i < count && guard < 400; guard++) {
        let x, y;
        if (rad === 'shore') {
          // 湖畔：水線內外 0~5 公尺的淺灘
          const a = r() * Math.PI - Math.PI / 2, dd = 20 + r() * 60;
          x = nd.x + 30 + Math.cos(a) * dd; y = nd.y + Math.sin(a) * dd;
          const sd = signedDist(x, y, LAKE);
          if (sd < -1 || sd > 5) continue;
        } else if (rad === 'trough') {
          // 迴廊分流槽：拱橋兩側濕槽（x ±4.5）
          const lk = node('lake');
          y = nd.y - 70 + r() * 70; x = lk.x + (nd.x - lk.x) * (y - lk.y) / (nd.y - lk.y) + (i % 2 ? 4.5 : -4.5);
          const to = landing(nd); if (Math.hypot(x - to.x, y - to.y) < 14) continue; // 傳送過來時不會馬上被夾
        } else {
          const a = r() * 6.283, dd = 12 + r() * rad;
          x = nd.x + Math.cos(a) * dd; y = nd.y + Math.sin(a) * dd;
          if (routeDist(x, y) < 5 || !walkable(x, y) || collider.blocked(x, y, 1.5)) continue;
        }
        const g = cloneSkinned(src.scene);
        const mixer = new T.AnimationMixer(g), acts = {};
        for (const c of src.animations) acts[c.name] = mixer.clipAction(c);
        for (const k of ['Attack', 'Hit', 'Death']) if (acts[k]) { acts[k].setLoop(T.LoopOnce); acts[k].clampWhenFinished = false; }
        const f = { kind, zone: nid, size: 1, g, mixer, acts, cur: null, x, y, hx: x, hy: y, tx: x, ty: y, yaw: r() * 6.28, speed, wait: r() * 3, range: rad === 'trough' ? 0 : 10, trough: rad === 'trough', busy: 0 };
        g.name = `foe_${kind}`;
        if (kind === 'freshcrab') { const tint = new T.Color(1.3, 0.95, 0.78); g.traverse((o) => { if (o.isMesh && o.material?.color && o.material.type !== 'MeshBasicMaterial') { o.material = o.material.clone(); o.material.color.multiply(tint); } }); } // R28：鮮蟹偏暖沙橘，和石槽的青黑毒蟹分開
        g.add(blobShadow(kind === 'treefolk' ? 5.5 : (kind === 'crab' || kind === 'freshcrab') ? 3 : 5.2)); if (kind === 'mushroom') { const b2 = blobShadow(8.5); b2.material = b2.material.clone(); b2.material.opacity = 0.35; b2.position.set(-0.8, 0.2, -1.2); g.add(b2); } // R14 bounty：蘑菇傘下大片軟影（偏向背光側） // 核心深、外圈淡：腳下接觸影＋身後草色壓暗
        scene.add(g);
        this.play(f, 'Idle');
        mixer.update(r() * 2);
        this.list.push(f);
        i++;
      }
    }
    this.collider = collider;
    this.lowSpec = lowSpec;
  }
  play(f, name, fade = 0.25) {
    const a = f.acts[name]; if (!a || f.cur === a) return;
    a.reset().play();
    if (f.cur) f.cur.crossFadeTo(a, fade, false);
    f.cur = a;
  }
  update(dt, px, py, camPos) {
    const near = this.lowSpec ? 45 : 130;
    let active = 0;
    for (const f of this.list) {
      const vis = Math.hypot(f.x - camPos.x, -f.y - camPos.z) < near;
      f.g.visible = vis;
      if (!vis) continue;
      active++;
      const dp = Math.hypot(px - f.x, py - f.y);
      if (f.busy > 0) { f.busy -= dt; if (f.busy <= 0) this.play(f, 'Idle'); }
      else if (dp < 7) {
        // 玩家靠近：轉向並示威（無傷害）
        f.yaw = Math.atan2(px - f.x, -(py - f.y));
        if (dp < 4.5) { this.play(f, 'Attack', 0.15); f.busy = f.acts.Attack.getClip().duration + 0.8; }
        else this.play(f, 'Idle');
      } else if (f.wait > 0) { f.wait -= dt; this.play(f, 'Idle'); if (f.wait <= 0) this.pick(f); }
      else {
        const dx = f.tx - f.x, dy = f.ty - f.y, L = Math.hypot(dx, dy);
        if (L < 0.3) { f.wait = 2 + Math.random() * 4; }
        else {
          const sp = f.speed * 1.4, nx = f.x + (dx / L) * sp * dt, ny = f.y + (dy / L) * sp * dt;
          if (!f.trough && (this.collider.blocked(nx, ny, 0.8) || !walkable(nx, ny))) f.wait = 1;
          else { f.x = nx; f.y = ny; }
          f.yaw = Math.atan2(dx, -dy);
          this.play(f, 'Walk');
        }
      }
      let dyaw = f.yaw - f.g.rotation.y; dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
      f.g.rotation.y += dyaw * Math.min(1, dt * 5);
      f.g.position.set(f.x, f.trough ? heightAt(f.x, f.y) - 0.1 : groundAt(f.x, f.y), -f.y); // 淺灘涉水：不沉到湖底
      if (!(f.hs > 0)) f.mixer.update(dt); // R26：hit-stop 期間動畫也停
    }
    return active;
  }
  pick(f) {
    if (f.trough) { f.tx = f.hx; f.ty = f.hy + (Math.random() - 0.5) * 30; return; }
    const a = Math.random() * 6.28, d = 3 + Math.random() * f.range;
    f.tx = f.hx + Math.cos(a) * d; f.ty = f.hy + Math.sin(a) * d;
  }
}

// ── Boss：三頭漩渦 ──
export const BOSS_SCALE = 1.4;
const HEAD_BONES = { L: 'HeadLeft', M: 'HeadMid', R: 'HeadRight' };
const NECK_BONES = { L: 'NeckLeft1', M: 'NeckMid1', R: 'NeckRight1' };
export class Boss {
  constructor(scene, gl, collider) {
    const src = gl.boss_trihead, h9 = node('hall'), s8 = node('sluice');
    this.g = src.scene;
    this.g.name = 'boss_trihead';
    this.head = {}; this.neck = {};
    this.g.traverse((o) => {
      if (o.isMesh) o.frustumCulled = false;
      if (o.name === 'SealHornRightMesh') this.horn = o;
      if (o.isMesh) for (const m of [].concat(o.material)) if (m.name === 'TriheadVeinGlow') this.vein = m;
      for (const k in HEAD_BONES) { if (o.name === HEAD_BONES[k]) this.head[k] = o; if (o.name === NECK_BONES[k]) this.neck[k] = o; }
    });
    // 目標卡 hall R5：盤身用自己的材質實例，壓暗讓頭部比盤身亮
    { const bodyMats = new Map(); this.g.traverse((o) => { if (!o.isMesh || /Head|Jaw|Crest|Seal/.test(o.name)) return;
      o.material = [].concat(o.material).map((m) => { if (m.name === 'TriheadVeinGlow') return m; if (!bodyMats.has(m)) { const c = m.clone(); c.color.multiplyScalar(0.5); if (c.emissive) c.emissive.multiplyScalar(0.4); bodyMats.set(m, c); } return bodyMats.get(m); });
      if (o.material.length === 1) o.material = o.material[0]; }); }
    // 目標卡 hall R4：冷色邊光讓 boss 從暗廳中跳出來
    const rimDone = new Set();
    this.g.traverse((o) => { if (!o.isMesh) return; for (const m of [].concat(o.material)) { if (rimDone.has(m) || m.name === 'TriheadVeinGlow') continue; rimDone.add(m);
      const prev = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => { prev?.call(m, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float fr = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 4.0); totalEmissiveRadiance += vec3(0.3, 0.7, 1.0) * fr * 0.55; }'); }; m.needsUpdate = true; } });
    this.headR = this.head.R;
    this.x = h9.x; this.y = h9.y;
    this.g.position.set(h9.x, heightAt(h9.x, h9.y) + 0.3, -h9.y);
    this.g.scale.setScalar(BOSS_SCALE);
    this.g.rotation.y = yawTo(s8.x - h9.x, s8.y - h9.y);
    this.facing = Math.atan2(s8.x - h9.x, s8.y - h9.y); // 平面朝向（與玩家 yaw 同慣例）
    scene.add(this.g);
    this.radius = 6 * BOSS_SCALE;
    this.col = collider.addCircle(h9.x, h9.y, this.radius, 'boss');
    this.mixer = new T.AnimationMixer(this.g);
    this.acts = {};
    for (const c of src.animations) this.acts[c.name] = this.mixer.clipAction(c);
    for (const k of ['Roar', 'Bite', 'BiteLeft', 'BiteRight', 'Wave', 'Death', 'RegrowRight', 'RegrowLeft']) if (this.acts[k]) { this.acts[k].setLoop(T.LoopOnce); this.acts[k].clampWhenFinished = true; }
    this.mixer.addEventListener('finished', () => { if (!this.dead) this.play('Idle', 0.4); });
    this.cur = null; this.armed = true; this.roars = 0; this.dead = false; this.quiet = false;
    this.hidden = { L: false, M: false, R: false }; this.grow = { L: 1, M: 1, R: 1 };
    this.play('Idle');
  }
  play(name, fade = 0.3, timeScale = 1) {
    const a = this.acts[name]; if (!a) return null;
    a.reset(); a.paused = false; a.timeScale = timeScale; a.play();
    if (this.cur && this.cur !== a) this.cur.crossFadeTo(a, fade, false);
    this.cur = a;
    return a;
  }
  // 部位破壞：隱藏頭（關節縮到近 0，留下斷頸）；重生時放大並播放 Regrow 動作
  setHead(k, on) {
    if (!this.head[k]) return;
    this.hidden[k] = !on;
    if (k === 'R' && this.horn) this.horn.visible = on; // 斷頭瞬間封印角一起折落（掉落物另由 fight 給）
    if (on) { this.grow[k] = 0; this.head[k].scale.setScalar(1); const clip = k === 'R' ? 'RegrowRight' : k === 'L' ? 'RegrowLeft' : null; if (clip) this.play(clip, 0.1); }
  }
  get headRHidden() { return this.hidden.R; }
  // 除錯 H：切換右頭
  toggleRightHead() { this.setHead('R', this.hidden.R); return !this.hidden.R; }
  headWorld(k, v) { this.head[k].getWorldPosition(v); return v; }
  update(dt, px, py, camPos) {
    const d = Math.hypot(px - this.x, py - this.y);
    if (!this.quiet && !this.dead) {
      if (this.armed && d < 42) { this.armed = false; this.roars++; this.play('Roar', 0.2); }
      if (d > 58) this.armed = true;
    }
    this.g.visible = this.g.userData.gone ? false : Math.hypot(this.x - camPos.x, -this.y - camPos.z) < 220;
    if (this.g.visible) {
      for (const k in this.head) this.head[k].scale.setScalar(1); // 斷頭時縮成零的大小不能留給片段，不然長回來的頭看不見
      this.mixer.update(dt);
    }
    // 水脈慢速脈動：自發光 1.2–2.2，約 4.8 秒一輪
    this.pulseT = (this.pulseT || 0) + dt;
    if (this.vein) this.vein.emissiveIntensity = 1.7 + 0.5 * Math.sin(this.pulseT * 1.3);
    for (const k in this.head) {
      if (this.hidden[k]) this.head[k].scale.setScalar(0.0001);
      else if (this.grow[k] < 1) { this.grow[k] = Math.min(1, this.grow[k] + dt / 1.2); this.head[k].scale.multiplyScalar(Math.max(0.05, this.grow[k])); }
    }
    return d;
  }
}
