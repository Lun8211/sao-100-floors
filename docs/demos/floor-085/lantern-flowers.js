// 燈籠花（湖岸、霧林道、任務用的四株）與田野石頭的模型。
// 花照真實大小（最高約 1.1 公尺），三到五株一叢；走近用細模，遠處換 29 面的遠景版，兩者交接處抖動淡入淡出。
import * as T from '../floor-041/three.module.min.js';
import { mergeGeometries } from '../floor-010/vendor/utils/BufferGeometryUtils.js';
import { glb } from './glb.js';
import { glowTexture } from './kit.js';
import { NODES, LAKE, ROUTE, WATER_LEVEL, lanternSpots, rng, routeDist, signedDist, walkable } from './data.js';
import { SPOTS } from './quest.js';
import { terrainAt } from './ground.js';
import { treeFade } from './dress.js';

export const fieldFile = './models/props/field-props.glb';
// 舊套件的石頭名稱對到新模型：擺放位置不變
const ROCKS = { rock_boulder: 'rock_large', rock_mossy: 'rock_large', rock_slab: 'rock_medium', rock_cluster: 'rock_small' };
const GLOW = { day: 0.05, night: 2.4 }, GOAL = 2.2;

/** 石頭放進環境套件，回傳燈籠花的兩種模型與材質 */
export async function loadField(env) {
  const { scene } = await glb.loadAsync(fieldFile), geo = (name) => scene.getObjectByName(name).geometry, src = (name) => scene.getObjectByName(name).material;
  env.mats.rock = new T.MeshLambertMaterial({ map: src('rock_large').map });
  for (const [name, model] of Object.entries(ROCKS)) env.assets[name] = { parts: { rock: geo(model) }, cols: [], points: {}, ground: true };
  const m = src('lantern_flower');
  return { near: geo('lantern_flower'), far: geo('lantern_flower_far'), mat: new T.MeshLambertMaterial({ map: m.map, emissive: '#ffffff', emissiveMap: m.emissiveMap, emissiveIntensity: GLOW.day, side: T.DoubleSide }) };
}

// 一叢五株，寬約 2.4 公尺，高的在中間；只種三株時取前三個。[左右, 前後, 大小]
const CLUMP = [[-0.5, 0.15, 0.8], [0.55, 0.2, 0.86], [0.05, -0.25, 1.05], [-1.1, -0.1, 0.62], [1.15, -0.15, 0.58]];
const CYAN = new T.Color('#2fc4ff'), VIOLET = new T.Color('#9060ff');
const far = (p, q, d) => Math.hypot(p.x - q.x, p.y - q.y) > d;

function plant(lowSpec, collider) {
  const r = rng(77), out = [], middles = [];
  const clump = (x, y, n, gap = 3.2) => {
    if (middles.some((m) => !far(m, { x, y }, gap))) return false;
    const a = r() * 6.283, c = Math.cos(a), s = Math.sin(a), k = 0.94 + r() * 0.12, own = [];
    for (const [u, v, size] of CLUMP.slice(0, n)) {
      const px = x + u * c - v * s, py = y + u * s + v * c;
      // 不長在路上、水裡、石頭與房子裡；任務要找的花周圍留空，才認得出來
      if (routeDist(px, py) < 2.8 || signedDist(px, py, LAKE) < 0.8 || !walkable(px, py) || collider.blocked(px, py, 0.3)) continue;
      if (Object.entries(SPOTS).some(([id, p]) => !far(p, { x: px, y: py }, id === 'flowers' || id === 'slope' ? 9 : 1.6))) continue;
      own.push({ x: px, y: py, h: terrainAt(px, py) - 0.02, s: size * k, ry: r() * 6.283 });
    }
    if (own.length < 2) return false;
    middles.push({ x, y }); out.push(...own); return true;
  };
  const five = () => (r() < 0.5 ? 5 : r() < 0.5 ? 4 : 3);
  // 湖畔東岸夜景看得到的那片先種，其餘沿整圈湖岸分散，疏密照低頻雜訊
  for (const [x, y] of [[138.2, 788], [142.6, 789.8], [135.2, 793.4]]) clump(x, y, 5);
  const thick = (p) => Math.sin(p.x * 0.11 + Math.sin(p.y * 0.07) * 1.6) * Math.cos(p.y * 0.09 - Math.sin(p.x * 0.05) * 1.3) > -0.25;
  let n = lowSpec ? 100 : 320;
  for (const p of lanternSpots(3000).filter(thick)) { if (n <= 0) break; if (clump(p.x, p.y, five())) n--; }
  // 霧林道兩旁，與林地裡
  n = lowSpec ? 24 : 44;
  for (let i = 0; i < 400 && n > 0; i++) { const p = ROUTE[14 + Math.floor(r() * 22)], a = r() * 6.283, d = 4 + r() * 3.5; if (p && clump(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, five())) n--; }
  const sh = NODES.find((q) => q.id === 'shroud'); n = lowSpec ? 40 : 90;
  for (let i = 0; i < 600 && n > 0; i++) { const a = r() * 6.283, d = 10 + r() * 130; if (clump(sh.x + Math.cos(a) * d, sh.y + Math.sin(a) * d, five())) n--; }
  return out;
}

export class LanternFlowers {
  constructor(scene, field, lowSpec, collider) {
    this.lowSpec = lowSpec; this.spots = plant(lowSpec, collider); this.count = this.spots.length;
    this.near = lowSpec ? 11 : 20; this.band = lowSpec ? 4 : 6;
    this.uni = { cam: { value: new T.Vector3() }, near: { value: this.near } };
    const make = (geo, close) => {
      const im = new T.InstancedMesh(geo, treeFade(field.mat, close, this.uni, this.band), this.count);
      im.name = `lantern-flower-${close ? 'near' : 'far'}`; im.count = 0; im.frustumCulled = false; im.receiveShadow = true; scene.add(im); return im;
    };
    this.meshes = [make(field.near, true), make(field.far, false)];
    this.quest = questFlowers(scene, field, lowSpec);
    this.mats = this.meshes.map((m) => m.material);
    this.reflect = reflections(scene, this.spots);
    this.last = new T.Vector3(1e9, 0, 0); this.dir = new T.Vector3(); this.frustum = new T.Frustum(); this.pm = new T.Matrix4(); this.ball = new T.Sphere();
  }
  set night(on) { this.lit = on; for (const m of this.mats) m.emissiveIntensity = on ? GLOW.night : GLOW.day; this.reflect.material.opacity = on ? 0.6 : 0; }
  // 目前要看的那幾株白天也亮，並慢慢明暗起伏；其餘照日夜
  point(id, t) { for (const [k, list] of Object.entries(this.quest.bells)) for (const m of list) m.material.emissiveIntensity = k === id ? GOAL + Math.sin(t * 3) * 0.6 : this.lit ? GLOW.night : GLOW.day; }
  // 和樹一樣：鏡頭移動 1.5 公尺或轉向才重排，只排看得到的
  update(camera, limit) {
    this.uni.cam.value.copy(camera.position);
    const dir = camera.getWorldDirection(new T.Vector3());
    if (this.last.distanceTo(camera.position) < 1.5 && dir.dot(this.dir) > 0.99) return;
    this.last.copy(camera.position); this.dir.copy(dir); camera.updateMatrixWorld();
    this.frustum.setFromProjectionMatrix(this.pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const m4 = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), v = new T.Vector3(), s = new T.Vector3(), n = [0, 0];
    for (const p of this.spots) {
      const d = Math.hypot(p.x - camera.position.x, -p.y - camera.position.z);
      if (d > Math.min(limit, this.lowSpec ? 55 : 140)) continue; // 手機上更遠的花不到四個像素
      this.ball.center.set(p.x, p.h + 0.6, -p.y); this.ball.radius = 1.5 + d * 0.15; // 轉向 8 度以內不重排，邊緣多留一點
      if (!this.frustum.intersectsSphere(this.ball)) continue;
      m4.compose(v.set(p.x, p.h, -p.y), q.setFromAxisAngle(up, p.ry), s.setScalar(p.s));
      if (d < this.near + 2) this.meshes[0].setMatrixAt(n[0]++, m4);
      if (d > this.near - this.band - 2) this.meshes[1].setMatrixAt(n[1]++, m4);
    }
    this.meshes.forEach((im, i) => { im.count = n[i]; im.visible = n[i] > 0; im.instanceMatrix.needsUpdate = true; });
  }
}

// 任務要看的藍花：草坡上三小叢，和坡頂斜向水面的一小叢，每叢兩三株。
// 莖葉和別的花一樣；花鈴另外成一個網格，放大、染成藍色，輪到它當目標時會亮起來，描邊也只描花鈴
export const BELLS = [[66, 134], [134, 181]]; // 細模裡主鈴、副鈴的三角面範圍
const HANG = [[-0.24, 0.95, 0.13], [0.26, 0.8, 0.075]], BIGGER = 1.55; // 花鈴從掛著的地方往下放大
const SPRAY = [[0, 0, 1.05, 0], [0.24, 0.16, 0.86, 2.1], [-0.2, 0.26, 0.72, 4.0]];
const BLUE = { map: '#6cb4ff', glow: '#2f86ff' };
const pick = (geo, ranges) => { const g = new T.BufferGeometry(), idx = []; for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k].clone()); for (const [a, b] of ranges) for (let i = a * 3; i < b * 3; i++) idx.push(geo.index.getX(i)); g.setIndex(idx); return g.toNonIndexed(); };
function questFlowers(scene, field, lowSpec) {
  const stems = pick(field.near, [[0, BELLS[0][0]], [BELLS[1][1], field.near.index.count / 3]]);
  const bells = mergeGeometries(BELLS.map((r, i) => { const [x, y, z] = HANG[i]; return pick(field.near, [r]).translate(-x, -y, -z).scale(BIGGER, BIGGER, BIGGER).translate(x, y, z); }));
  const group = (id, tufts, lean = 0) => {
    const at = SPOTS[id], h = terrainAt(at.x, at.y), parts = [[], []], m4 = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), tilt = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), -lean);
    for (const [dx, dy, size, ry] of tufts) for (const [u, v, s, turn] of SPRAY.slice(0, lowSpec ? 2 : 3)) {
      const x = dx + u, y = dy + v;
      m4.compose(new T.Vector3(x, terrainAt(at.x + x, at.y + y) - 0.02 - h, -y), tilt.clone().multiply(q.setFromAxisAngle(up, ry + turn * 0.35)), new T.Vector3().setScalar(size * s));
      parts[0].push(stems.clone().applyMatrix4(m4)); parts[1].push(bells.clone().applyMatrix4(m4));
    }
    const mat = field.mat.clone(); mat.color.set(BLUE.map); mat.emissive.set(BLUE.glow);
    return parts.map((list, i) => { const m = new T.Mesh(mergeGeometries(list), i ? mat : field.mat); m.position.set(at.x, h, -at.y); m.name = i ? 'lantern-flower-bells' : 'lantern-flower-quest'; m.receiveShadow = true; scene.add(m); return m; });
  };
  const [grass, bloom] = group('flowers', [[-1.7, 1.2, 1, 0.4], [0.1, 2.3, 1.05, 0], [1.7, 1, 0.95, -0.5]]), [grass2, bloom2] = group('slope', [[0.6, 1.1, 1.05, 0]], 0.6);
  return { bells: { flowers: [bloom], slope: [bloom2] }, all: [grass, bloom, grass2, bloom2], holes: [[-1.7, 1.2], [0.1, 2.3], [1.7, 1]].map(([x, y]) => [SPOTS.flowers.x + x, SPOTS.flowers.y + y]).concat([[SPOTS.slope.x + 0.6, SPOTS.slope.y + 1.1]]) };
}

// 水面倒影：離水 6 公尺內的花，以水面為鏡像放一串越遠越淡的光點（只在夜晚顯示）
function reflections(scene, spots) {
  const pos = [], col = [], c = new T.Color();
  spots.forEach((p, i) => {
    if (signedDist(p.x, p.y, LAKE) > 6) return;
    c.copy(CYAN).lerp(VIOLET, i % 4 === 3 ? 0.8 : 0.1);
    for (let k = 1; k <= 5; k++) { const f = 1 - k * 0.15; pos.push(p.x, Math.max(2 * WATER_LEVEL - p.h - 0.82 * p.s + 0.45 * k, WATER_LEVEL - 2.5), -p.y); col.push(c.r * f, c.g * f, c.b * f); }
  });
  const g = new T.BufferGeometry(), t = { value: 0 };
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  const m = new T.PointsMaterial({ size: 1.4, map: glowTexture(), vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending });
  m.userData.t = t;
  // 用水波相位打散亮度（點大小隨時間與位置起伏）
  m.onBeforeCompile = (sh) => { sh.uniforms.uT = t; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('gl_PointSize = size;', 'gl_PointSize = size * (0.55 + 0.45 * sin(uT * 1.8 + position.x * 0.9 + position.z * 0.7 + position.y * 5.0));'); };
  const out = new T.Points(g, m); out.name = 'lantern-reflections'; out.renderOrder = 2; scene.add(out);
  return out;
}
