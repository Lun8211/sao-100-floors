// 尼德拉特城鎮、五個野外區地標、石窟入口與兩個佔位房間（簡化幾何，同材質合併）
import * as T from '../floor-041/three.module.min.js';
import { NODES, ROUTE, heightAt, rng, routeDist } from './data.js';
import { Kit, G, LIFT, cutStone, onFloor, poolLight, roofGeo, arch } from './kit.js';
import { HALL, terrainAt } from './ground.js';
import { worldMaterial, GRASS_HOLES } from './dress.js';
import { patchMaterial } from '../../shared/anime/patch-material.js';
import { thinWall } from './sight.js';
import { SPOTS, SLUICE } from './quest.js';
import { CHANNEL, CURB, MOUTH, atChannel, channelWalls, culverts, curbs, inChannel, openChannel } from './channel.js';

const node = (id) => NODES.find((n) => n.id === id);
const H = (x, y) => heightAt(x, y);

// 把一組零件依最近的區域拆開（零件內容與先後順序不變）
function splitByNode(k) {
  const by = new Map(), c = new T.Vector3();
  for (const g of k.parts) {
    g.computeBoundingBox(); g.boundingBox.getCenter(c);
    const at = NODES.reduce((a, b) => (Math.hypot(b.x - c.x, b.y + c.z) < Math.hypot(a.x - c.x, a.y + c.z) ? b : a));
    (by.get(at.id) || by.set(at.id, new Kit()).get(at.id)).parts.push(g);
  }
  return [...by.values()];
}

function flowerBed(k, x, y, w, d, r, rot = 0) {
  const h = H(x, y);
  k.add(G.box, '#3f7a3a', x, h + 0.35, -y, 0, rot, 0, w, 0.7, d);
  const cols = ['#e0413a', '#f2c94c', '#ffffff', '#e86aa0'];
  for (let i = 0; i < Math.round(w * d * 1.5); i++) {
    const ox = (r() - 0.5) * w * 0.9, oy = (r() - 0.5) * d * 0.9;
    const cx = x + ox * Math.cos(rot) + oy * Math.sin(rot), cy = y + oy * Math.cos(rot) - ox * Math.sin(rot);
    k.add(G.ico, cols[i % cols.length], cx, h + 0.8, -cy, 0, 0, 0, 0.35);
  }
}

export function buildTown(scene) {
  const k = new Kit(), glow = new Kit(), r = rng(1);
  const n = node('nidrat');
  // 廣場鋪面、花圃與矮籬改由 world.js（石板台階）與 dress.js（環境套件）處理
  // 北街口：倒扣木桶（巡路圖）
  const gx = -38, gy = 52;
  k.add(G.cyl10, '#8a6440', gx + 3, H(gx, gy) + 0.7, -gy + 2, 0, 0, 0, 1.3, 1.4, 1.3);
  k.add(G.box, '#f4eedc', gx + 3, H(gx, gy) + 1.45, -gy + 2, 0, 0.3, 0, 1.0, 0.03, 0.8);
  const mat = new T.MeshLambertMaterial({ vertexColors: true });
  const town = k.mesh(mat); town.name = 'town';
  scene.add(town);
  return { town };
}

function stake(k, x, y, rot = 0) {
  const h = H(x, y);
  k.add(G.box, '#6e5236', x, h + 0.9, -y, 0, rot, 0, 0.25, 1.8, 0.25);
  for (let i = 0; i < 3; i++) k.add(G.box, '#f5f2ea', x, h + 1.0 + i * 0.28, -y, 0, rot, 0, 0.29, 0.12, 0.29);
}

// 迷樹往湖畔的淺溝：貼著地面的一條帶子，溝緣濕泥、中間細水；兩端收尖。t 為 0（迷樹）到 1（湖畔）
export function brookAt(t) {
  const m = node('maze'), lk = node('lake'), x0 = m.x + 14, y0 = m.y - 16;
  return { x: x0 + (lk.x - 40 - x0) * t, y: y0 + (lk.y - 30 - y0) * t + Math.sin(t * 9) * 4 };
}
export function brook(from = 0, to = 1) {
  const BANDS = [[-1.25, '#5f6a3c'], [-0.62, '#40392a'], [-0.45, '#3f7f86'], [0.45, '#4a929a'], [0.62, '#40392a'], [1.25, '#5f6a3c']].map(([o, c]) => [o, new T.Color(c)]), LIFT_BY = 0.07;
  const row = (t) => { const p = brookAt(t), a = brookAt(t - 1e-3), b = brookAt(t + 1e-3), L = Math.hypot(b.x - a.x, b.y - a.y), nx = -(b.y - a.y) / L, ny = (b.x - a.x) / L, w = Math.min(1, 0.05 + t * 25, 0.05 + (1 - t) * 25) * (1 + 0.18 * Math.sin(t * 47));
    return { t, at: BANDS.map(([o]) => { const x = p.x + nx * o * w, y = p.y + ny * o * w; return [x, terrainAt(x, y) + LIFT_BY, -y]; }) }; };
  // 地形三角面的摺線處才切細，平的地方一段到底
  const rows = [row(from)], n = Math.round((to - from) * 40), flat = (p, q) => [0.25, 0.5, 0.75].every((u) => p.at.every((v, i) => { const w = q.at[i], x = v[0] + (w[0] - v[0]) * u, z = v[2] + (w[2] - v[2]) * u; return Math.abs(v[1] + (w[1] - v[1]) * u - LIFT_BY - terrainAt(x, -z)) < 0.045; }));
  const lay = (q, deep) => { const p = rows.at(-1); if (deep && !flat(p, q)) { lay(row((p.t + q.t) / 2), deep - 1); lay(q, deep - 1); } else rows.push(q); };
  for (let i = 1; i <= n; i++) lay(row(from + (to - from) * i / n), 3);
  const pos = [], col = [];
  for (let i = 1; i < rows.length; i++) for (let j = 0; j + 1 < BANDS.length; j++) for (const [r, b] of [[i - 1, j], [i, j], [i - 1, j + 1], [i - 1, j + 1], [i, j], [i, j + 1]]) { pos.push(...rows[r].at[b]); col.push(...BANDS[b][1].toArray()); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
}

export function buildZones(scene, col) {
  const k = new Kit(), r = rng(9);
  // 三道白漆木樁：尼德拉特→湖畔沿路每 30 公尺
  for (let i = 4; i < ROUTE.length; i += 1) {
    const p = ROUTE[i];
    if (p.y > 830) break;
    if (i % 2) continue;
    const q = ROUTE[i + 1] || p;
    const dx = q.x - p.x, dy = q.y - p.y, L = Math.hypot(dx, dy) || 1;
    stake(k, p.x - (dy / L) * 3.6, p.y + (dx / L) * 3.6);
    GRASS_HOLES.push([p.x - (dy / L) * 3.6, p.y + (dx / L) * 3.6, 1.8]); // 目標卡 maze P0：路樁周圍草壓低
  }
  // 霧林道：倒木與苔石
  const s = node('shroud');
  for (let i = 0; i < 10; i++) {
    const a = r() * 6.28, d = 14 + r() * 40, x = s.x + Math.cos(a) * d, y = s.y + Math.sin(a) * d;
    k.add(G.dodec, '#6b7a6e', x, H(x, y) + 0.6, -y, r(), r(), 0, 2 + r() * 2);
  }
  k.add(G.cyl6, '#5a4a3c', s.x + 24, H(s.x + 24, s.y + 22) + 0.7, -(s.y + 22), 0, 0.6, Math.PI / 2, 1.3, 11, 1.3);
  // 豐饒林道：大果樹地標、莓叢、蘑菇圈
  const b = node('bounty');
  k.add(G.cyl10, '#6b4d33', b.x - 20, H(b.x - 20, b.y) + 7, -(b.y + 8), 0, 0, 0, 3, 14, 3);
  col.addCircle(b.x - 20, b.y + 8, 1.6, 'tree');
  k.add(G.ico1, '#5e9c38', b.x - 20, H(b.x - 20, b.y) + 18, -(b.y + 8), 0, 0, 0, 20, 14, 20);
  for (let i = 0; i < 24; i++) {
    const a = r() * 6.28, x = b.x - 20 + Math.cos(a) * (6 + r() * 6), y = b.y + 8 + Math.sin(a) * (6 + r() * 6);
    k.add(G.ico, i % 2 ? '#f0a020' : '#d8402a', x, H(b.x - 20, b.y) + 12 + r() * 8, -y, 0, 0, 0, 0.9);
  }
  for (let i = 0; i < 26; i++) {
    const a = r() * 6.28, d = 8 + r() * 45, x = b.x + Math.cos(a) * d, y = b.y + Math.sin(a) * d;
    k.add(G.ico, '#4f8a34', x, H(x, y) + 0.8, -y, 0, 0, 0, 2.4, 1.6, 2.4);
    for (let j = 0; j < 4; j++) k.add(G.ico, '#b02a5a', x + (r() - 0.5) * 2, H(x, y) + 1.3, -(y + (r() - 0.5) * 2), 0, 0, 0, 0.3);
  }
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * 6.28, x = b.x + 18 + Math.cos(a) * 5, y = b.y - 14 + Math.sin(a) * 5;
    k.add(G.cyl6, '#efe6d2', x, H(x, y) + 0.4, -y, 0, 0, 0, 0.4, 0.8, 0.4);
    k.add(new T.SphereGeometry(0.6, 8, 4, 0, 6.29, 0, 1.6), '#c8502e', x, H(x, y) + 0.8, -y);
  }
  // 迷樹：地標與樹牆是 MAZE_TREES（data.js），跟森林一起畫；這裡是往湖畔的淺溝與浮葉
  const lk = node('lake');
  k.parts.push(brook(0, 0.5), brook(0.5, 1)); // 分兩段，手機各跟著自己的區域收放
  for (let i = 0; i <= 30; i += 3) { const p = brookAt(i / 30); k.add(G.box, '#c99a3a', p.x, terrainAt(p.x, p.y) + 0.11, -p.y, 0, i, 0, 0.5, 0.04, 0.3); }
  // 湖畔：扁石、坡頂斜伸的燈花與半截白漆木樁
  k.add(G.cyl10, '#8d8f8a', lk.x + 30, H(lk.x + 30, lk.y) + 0.2, -(lk.y + 4), 0, 0, 0, 5, 0.6, 3.6);
  const tx = lk.x + 20, ty = lk.y + 46;
  k.add(G.box, '#f5f2ea', tx - 1, H(tx, ty) + 0.4, -ty, 0, 0, 0, 0.3, 0.8, 0.3);
  // 流水迴廊：兩條石槽與石釘
  const pa = node('passage');
  const troughs = [];
  // 石槽改為 glb 拱橋模組（models.js），這裡只記錄兩側分流槽供白沫動畫：左槽繞回、右槽順流
  for (const o of [-4.5, 4.5]) {
    const y0 = pa.y - 78, y1 = pa.y + 6, x = pa.x + 2 * (pa.y - (y0 + y1) / 2) / 290 + o;
    troughs.push({ x, y0, y1, h: H(pa.x, (y0 + y1) / 2) + 0.35, dir: o < 0 ? 'loop' : 'down' });
  }
  for (let i = 0; i < 8; i++) { const x = pa.x + (r() < 0.5 ? -1 : 1) * (12 + r() * 14), y = pa.y + (r() - 0.5) * 60; k.add(G.dodec, '#8a8f86', x, H(x, y) + 0.5, -y, r(), r(), 0, 1.5 + r() * 2); }
  const mat = new T.MeshLambertMaterial({ vertexColors: true });
  // R15 maze：迷樹地標樹幹（深褐頂點色）加程序樹皮：縱向裂紋、明暗與色差、根部苔綠，避免平塗色塊
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vZW; varying vec3 vZN;').replace('#include <project_vertex>', '#include <project_vertex>\nvZW = (modelMatrix * vec4(transformed, 1.0)).xyz; vZN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vZW; varying vec3 vZN;').replace('#include <color_fragment>', `#include <color_fragment>
{ vec3 c = diffuseColor.rgb; float bark = step(c.r, 0.12) * step(c.b, 0.06) * step(c.b + 0.005, c.r) * step(0.04, c.r);
  if (bark > 0.5) {
    vec3 p = vZW; float ang = atan(vZN.z, vZN.x);
    float groove = sin(ang * 14.0 + sin(p.y * 0.9 + ang * 2.0) * 1.6);
    float fiber = sin(ang * 31.0 + p.y * 0.35) * 0.5 + 0.5;
    float patchy = sin(p.y * 0.7 + ang * 3.0) * sin(p.y * 0.23 - ang * 5.0);
    c *= mix(0.55, 1.35, smoothstep(-0.6, 0.7, groove)) * mix(0.85, 1.1, fiber) * (1.0 + 0.18 * patchy);
    c = mix(c, c * vec3(1.15, 1.0, 0.8), smoothstep(0.2, 0.9, patchy));
    c = mix(c, vec3(0.16, 0.2, 0.08), smoothstep(0.3, 0.8, vZN.y + 0.2 * groove) * 0.35);
    c *= vec3(0.66, 0.68, 0.72); // R30 maze：前景樹幹壓暗、略冷，退成前景框
    diffuseColor.rgb = c; } }`);
  };
  mat.customProgramCacheKey = () => 'zones-bark-r15';
  // 手機：依區域分開，鏡頭外的區域不畫
  const areas = globalThis.__f085LowSpec ? splitByNode(k) : [k];
  const zones = areas.map((a) => Object.assign(a.mesh(mat), { name: 'zones' }));
  scene.add(...zones);
  // 白沫粒子：左槽繞回、右槽順流
  const foam = new T.InstancedMesh(new T.SphereGeometry(0.22, 6, 4), new T.MeshBasicMaterial({ color: '#f4ffff' }), 24);
  foam.name = 'foam';
  scene.add(foam);
  return { troughs, foam, meshes: zones };
}

export function buildCave(scene, col, ground, cut = []) {
  const k = new Kit(), glow = new Kit(), r = rng(7);
  const [g7, s8, h9] = NODES.slice(6);
  // 石窟入口：岩拱與刻紋石壁、淡色水晶燈
  for (let i = 0; i < 14; i++) {
    const a = r() * 6.28, d = 9 + r() * 6, x = g7.x + Math.cos(a) * d, y = g7.y + Math.sin(a) * d;
    if (routeDist(x, y) < 8 || globalThis.__f085LowSpec) continue; // budget-by-scene：手機石窟拿掉舊岩塊（由 grotto-gate-kit 取代）
    const s = 3 + r() * 3;
    k.add(G.dodec, '#6f6c66', x, H(x, y) + 1, -y, r(), r(), 0, s);
    col.addCircle(x, y, s * 0.95, 'rock');
  }
  // 谷道上方的石拱，營造洞窟感
  // （已移除：谷道上方的深色石拱，在行走時壓住畫面上緣）
  void arch;
  // 水流機關房：圓形石室（主槽、導板、拉桿與石脊見 story.js）
  const sh = H(s8.x, s8.y), ways = [g7, h9].map((n) => Math.atan2(n.y - s8.y, n.x - s8.x));
  // 地坪在主槽的範圍開口；槽壁從地坪與岩坡的切口垂到槽底
  { const floor = [], bed = atChannel(0, 0), top = CHANNEL.rim - 0.02;
    k.add(openChannel(new T.CylinderGeometry(20, 20, 0.5, 28).translate(s8.x, sh + 0.1, -s8.y), floor), '#d2c9b4');
    const edges = [...floor.filter(([q, r]) => Math.min(q[1], r[1]) > top), ...cut.filter(([q, r]) => Math.max(q[1], r[1]) > top)];
    k.add(channelWalls(edges), '#a9a28f'); k.add(channelWalls(edges, true), '#858a92');
    k.add(G.box, '#7d8078', bed.x, CHANNEL.bed - 0.1, -bed.y, 0, Math.atan2(SLUICE.p.y, SLUICE.p.x), 0, MOUTH * 2, 0.2, SLUICE.halfW * 2);
    for (const { geo, box } of culverts()) { k.parts.push(geo); col.addBox(...box); }
    for (const s of curbs()) k.add(cutStone(s.len, CURB.high, CURB.wide), s.tone, s.x, CHANNEL.rim + CURB.up - CURB.high, -s.y, 0, Math.atan2(SLUICE.p.y, SLUICE.p.x)); }
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * 6.28; if (ways.some((w) => Math.abs(Math.atan2(Math.sin(a - w), Math.cos(a - w))) < 0.33)) continue; // 路線進出的兩個方向留門
    // 低矮石欄（原 8 公尺高牆在鏡頭上緣形成深色板塊）
    // 從中間往兩端量，碰到主槽的開口就停；t 沿石欄、w 沿厚度
    const at = (t, w) => ({ x: s8.x + Math.cos(a) * (20 + w) - Math.sin(a) * t, y: s8.y + Math.sin(a) * (20 + w) + Math.cos(a) * t });
    const [t0, t1] = [-1, 1].map((s) => { let t = 0; while (t < 3.3 && ![-0.6, 0, 0.6].some((w) => { const q = at(s * (t + 0.05), w), [e, f] = inChannel(q.x, q.y); return Math.abs(e) < SLUICE.halfW && Math.abs(f) < SLUICE.halfLen; })) t += 0.05; return s * Math.min(t, 3.3); });
    if (t1 - t0 < 1) continue;
    const m = at((t0 + t1) / 2, 0);
    k.add(G.box, '#d8cfba', m.x, sh + 1.2, -m.y, 0, a - Math.PI / 2, 0, t1 - t0, 2.4, 1.2);
    col.addBox(m.x, m.y, (t1 - t0) / 2, 0.6, a + Math.PI / 2, 'wall');
  }
  // 三頭漩渦圓形石廳：地坪基座、中央漩渦池
  const hh = H(h9.x, h9.y);
  k.add(new T.CylinderGeometry(32, 32, 0.6, 36), '#8a857b', h9.x, hh + 0.1, -h9.y);
  // 外圈高階與十二根灰柱已移除：改由 cliff.js 的崖壁環、水晶柱與金色底座
  k.add(new T.CylinderGeometry(14, 14, 0.4, 32), '#2c7c96', h9.x, hh + 0.45, -h9.y);
  const mat = ground ? thinWall(worldMaterial(ground.rockface, 6, '#ffffff', { vertexColors: true })) : new T.MeshLambertMaterial({ vertexColors: true });
  // 目標卡 sluice R6：圓形石室地面中心亮、往石欄壓暗；靠欄濕線與零星水窪；石欄頂面提亮成舞台邊
  { const cx = s8.x.toFixed(2), cz = (-s8.y).toFixed(2), top = (sh + 2.2).toFixed(2), fl = (sh + 0.35).toFixed(2);
    patchMaterial(mat, 'sluice-r30', (S) => { if (!S.fragmentShader.includes('vW2')) return;
      S.fragmentShader = S.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight = outgoingLight * sluiceK + sluiceAdd;\n#include <opaque_fragment>').replace('#include <color_fragment>', `#include <color_fragment>
vec3 sluiceK = vec3(1.0), sluiceAdd = vec3(0.0);
{ float d = distance(vW2.xz, vec2(${cx}, ${cz})); float sz = 1.0 - step(21.5, d); float ny = normalize(vN2).y;
  if (sz > 0.0) {
    float floorF = step(0.6, ny) * (1.0 - step(${fl} + 0.1, vW2.y)) * step(${fl} - 0.3, vW2.y); // 緣石頂面與槽底不算地面
    diffuseColor.rgb *= mix(1.0, mix(1.15, 0.42, smoothstep(3.0, 15.0, d)), floorF);
    diffuseColor.rgb *= 1.0 - 0.45 * floorF * smoothstep(17.0, 19.2, d);
    float pn = sin(vW2.x * 0.55 + sin(vW2.z * 0.37) * 2.0) * sin(vW2.z * 0.61 + sin(vW2.x * 0.29) * 1.8) + 0.18 * sin(vW2.x * 2.1 + vW2.z * 1.7);
    float pud = smoothstep(0.78, 0.86, pn) * floorF * smoothstep(3.0, 6.0, d) * (1.0 - smoothstep(16.5, 18.0, d));
    vec3 V = normalize(cameraPosition - vW2); float gl = pow(1.0 - max(V.y, 0.0), 2.0);
    diffuseColor.rgb *= mix(vec3(1.0), vec3(0.32, 0.36, 0.4) + gl * vec3(0.15, 0.18, 0.22), pud);
    diffuseColor.rgb += pud * (1.0 - smoothstep(0.68, 0.9, pn)) * 0.0;
    // R16 sluice P0：沿主槽軸（往 Boss 房方向）一道濕亮水痕，水窪沿線；前景石欄頂不再提亮
    vec2 rel = vW2.xz - vec2(${cx}, ${cz}); vec2 ax = normalize(vec2(${(h9.x - s8.x).toFixed(1)}, ${(-(h9.y - s8.y)).toFixed(1)}));
    float al = dot(rel, ax), ac = abs(rel.x * ax.y - rel.y * ax.x) + 0.35 * sin(al * 0.6);
    float wet = (1.0 - smoothstep(0.9, 2.4, ac)) * smoothstep(-14.0, -6.0, al) * floorF;
    sluiceK *= mix(vec3(1.0), vec3(0.42, 0.48, 0.56), wet);
    sluiceAdd += wet * vec3(0.08, 0.12, 0.16) * (0.6 + 0.4 * sin(al * 1.7 + ac * 3.0)); // 水痕反光（冷色、帶細紋）
    // R17：閘板前（主槽遠端）細碎水光，靜態閃點
    float sp = sin(vW2.x * 7.3 + sin(vW2.z * 5.1) * 2.0) * sin(vW2.z * 6.7 + sin(vW2.x * 4.3) * 2.0);
    sluiceAdd += wet * smoothstep(4.0, 12.0, al) * smoothstep(0.82, 0.95, sp) * vec3(0.55, 0.7, 0.85);
    // R30 sluice：水痕改成亮的濕反光帶（中央到閘門），水窪沿帶排列；導板、拉桿暖光池與水痕上的暖倒影
    float band = (1.0 - smoothstep(0.5, 2.0, ac)) * smoothstep(-6.0, 0.0, al) * floorF;
    sluiceAdd += band * (vec3(0.22, 0.3, 0.38) * (0.7 + 0.3 * sin(al * 2.3 + ac * 4.0)) + vec3(0.6, 0.75, 0.9) * smoothstep(0.7, 0.95, sp));
    float pudL = smoothstep(0.55, 0.8, pn) * (1.0 - smoothstep(2.0, 4.5, ac)) * floorF;
    sluiceK *= mix(vec3(1.0), vec3(0.45, 0.5, 0.56), pudL); sluiceAdd += pudL * gl * vec3(0.25, 0.3, 0.36);
    float lp = 1.0 - smoothstep(0.0, 5.5, distance(vW2.xz, vec2(${SPOTS.plate.x.toFixed(1)}, ${(-SPOTS.plate.y).toFixed(1)})));
    float ll = 1.0 - smoothstep(0.0, 5.0, distance(vW2.xz, vec2(${SPOTS.lever.x.toFixed(1)}, ${(-SPOTS.lever.y).toFixed(1)})));
    float core = (1.0 - smoothstep(0.0, 0.9, ac)) * smoothstep(-6.0, 0.0, al) * floorF; // R31：冷白水芯
    float gs = pow(max(0.0, 1.0 - V.y), 1.5);
    sluiceAdd += core * vec3(0.55, 0.7, 0.85) * (0.8 + 0.4 * gs) + band * vec3(0.18, 0.24, 0.3) * (0.6 + 0.4 * sin(al * 5.0 + ac * 7.0));
    float pool = (lp * lp + ll * ll) * floorF;
    sluiceAdd += band * lp * vec3(0.9, 0.55, 0.2); // 閘板暖光落在水痕上
    sluiceAdd += pool * vec3(0.55, 0.34, 0.12) * (1.0 + 1.2 * (band + pudL));
    float cap = step(0.6, ny) * step(${top} - 0.5, vW2.y);
    diffuseColor.rgb *= mix(mix(0.5, 1.0, step(0.6, ny)) * vec3(0.9, 0.95, 1.05), vec3(1.0), cap) * (1.0 - floorF) + floorF;
    sluiceK *= mix(1.0, 0.72, cap * (1.0 - floorF)); // 前景石欄頂壓暗（光照後才看得出）
  } }`); }); }
  const cave = k.mesh(poolLight(mat)); cave.name = 'cave'; cave.receiveShadow = true;
  const lamps = glow.mesh(new T.MeshBasicMaterial({ vertexColors: true }));
  const swirl = new T.Group();
  for (let i = 0; i < 4; i++) {
    const t = new T.Mesh(new T.RingGeometry(2.82 + i * 2.6, 3.18 + i * 2.6, 40, 1, 0, Math.PI * 1.4), onFloor(new T.MeshBasicMaterial({ color: i % 2 ? '#bff2ff' : '#7fd6ee', transparent: true, opacity: 0.75 })));
    t.rotation.x = -Math.PI / 2; t.rotation.z = i * 1.3; t.renderOrder = 4; // 畫在盤身陰影之後
    swirl.add(t);
  }
  swirl.position.set(h9.x, hh + HALL.inner + LIFT, -h9.y);
  swirl.name = 'whirlpool';
  scene.add(cave, lamps, swirl);
  return { swirl };
}
