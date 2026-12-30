// 地形、湖水、路線、森林、霧與湖岸燈花
import * as T from '../floor-041/three.module.min.js';
import { NODES, LAKE, RIDGE, ROUTE, WATER_LEVEL, FLOOR, heightAt, signedDist, routeDist, dirtShown, nearestNode, rng, caveDist } from './data.js';
import { glowTexture } from './kit.js';
import { tiled } from './static-batch.js';
import { CAVE_BOX, CAVE_STEP, TERRAIN_AT, TERRAIN_STEP, terrainAt, vertexH } from './ground.js';
import { openChannel } from './channel.js';

const W = (x, y) => new T.Vector3(x, heightAt(x, y), -y);

const ZONE_TINT = {
  nidrat: '#7fb25a', shroud: '#4f7466', bounty: '#9a9c58', maze: '#6a8a52', lake: '#6fa86a', passage: '#7aa070', grotto: '#8a8a80', sluice: '#8a8a80', hall: '#8a8a80',
};

const smooth01 = (v) => { const t = Math.min(1, Math.max(0, v)); return t * t * (3 - 2 * t); };
const inBox = (x, y, b) => x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1;

// 手機地形較粗：道具改貼網格實際表面（ground.js 的 terrainAt），避免坡上浮空或陷地
export const surfaceAt = (x, y) => (globalThis.__f085LowSpec ? terrainAt(x, y) : heightAt(x, y));
export function buildTerrain(lowSpec, mat) {
  const step = TERRAIN_STEP[lowSpec ? 'low' : 'high'];
  const R = FLOOR.radius + 20, cx = FLOOR.center.x, cy = FLOOR.center.y;
  const main = gridMesh(cx - R, cy - R, step, Math.ceil((2 * R) / step), Math.ceil((2 * R) / step), (x, y) => Math.hypot(x - cx, y - cy) <= R + step, CAVE_BOX);
  const fs = CAVE_STEP[lowSpec ? 'low' : 'high'], B = CAVE_BOX;
  const cut = [], patch = openChannel(gridMesh(B.x0, B.y0, fs, Math.round((B.x1 - B.x0) / fs), Math.round((B.y1 - B.y0) / fs), () => true, null), cut); // cut：機關房主槽的切口，槽壁照它接（places.js）
  // 手機：分塊讓鏡頭外的地形不畫；各塊共用頂點與法線，接縫與整片相同
  const m = lowSpec ? tiled(new T.Mesh(main, mat), 336, 'terrain-tile') : new T.Mesh(main, mat), pm = lowSpec ? tiled(new T.Mesh(patch, mat), 340, 'terrain-tile') : new T.Mesh(patch, mat);
  m.name = 'terrain'; pm.name = 'terrain-cave';
  patch.computeBoundingSphere(); pm.userData.sphere = patch.boundingSphere;
  m.children.unshift(pm); pm.parent = m; // children[0] 固定是石窟細網格
  m.receiveShadow = pm.receiveShadow = true;
  m.userData = { step, origin: [cx - R, cy - R], fine: fs, cut };
  return m;
}

function gridMesh(ox, oy, step, nx, ny, keep, hole) {
  const n = Math.max(nx, ny);
  const idx = [], pos = [], col = [], spl = [];
  const vid = new Int32Array((n + 1) * (n + 1)).fill(-1);
  const c = new T.Color(), tint = new T.Color(), ref = new T.Color('#7fb25a');
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const x = ox + i * step, y = oy + j * step;
    if (!keep(x, y)) continue;
    const h = vertexH(x, y);
    vid[j * (n + 1) + i] = pos.length / 3;
    pos.push(x, h, -y);
    const { node, dist } = nearestNode(x, y);
    // 草地色調倍率（以城鎮草色為 1）；其餘圖層用白色
    tint.set(ZONE_TINT[node.id]);
    const lum = 1 + Math.sin(x * 0.07) * Math.cos(y * 0.05) * 0.08;
    c.setRGB(Math.min(1.25, tint.r / ref.r) * lum, Math.min(1.25, tint.g / ref.g) * lum, Math.min(1.25, tint.b / ref.b) * lum);
    // 權重：泥（路與林地）、石板（廣場）、沙（湖岸）、岩（岩山與石窟）
    const rd = signedDist(x, y, RIDGE), ld = signedDist(x, y, LAKE), rt = routeDist(x, y);
    let rock = Math.min(1, Math.max(0, (10 - rd) / 30) + Math.max(0, h - 16) / 20);
    if (caveDist(x, y) < 12 && node.n >= 7) rock = 1;
    let sand = ld < 7 ? Math.min(1, (7 - ld) / 6) : 0;
    let flag = 0;
    let dirt = Math.max(rt < 5 ? 0.9 * (1 - rt / 5) * dirtShown(x, y) : 0, node.id === 'shroud' ? 0.95 * smooth01((1 - dist / 170) * 1.6) : node.id === 'maze' ? 0.3 : 0);
    if (node.n >= 8 && dist < (node.id === 'hall' ? 33 : 21)) { flag = 1; rock = 0; }
    const sum = dirt + flag + sand + rock;
    if (sum > 1) { dirt /= sum; flag /= sum; sand /= sum; rock /= sum; }
    const wg = Math.max(0, 1 - dirt - flag - sand - rock);
    c.lerp(new T.Color(1, 1, 1), 1 - wg);
    // 霧林道：泥地偏深褐、濕
    if (node.id === 'shroud') {
      c.lerp(new T.Color(0.27, 0.24, 0.25), dirt * 0.95);
      // 目標卡 shroud P1：泥地疊暖色斑光，打破整片灰褐
      const sun = Math.max(0, Math.sin(x * 0.13 + Math.cos(y * 0.09) * 2.0) * Math.sin(y * 0.11 + Math.cos(x * 0.07) * 1.7));
      c.lerp(new T.Color(0.62, 0.44, 0.26), dirt * Math.min(1, sun * 2.0) * 0.8);
    }
    col.push(c.r, c.g, c.b);
    spl.push(dirt, flag, sand, rock);
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = vid[j * (n + 1) + i], b = vid[j * (n + 1) + i + 1], d = vid[(j + 1) * (n + 1) + i], e = vid[(j + 1) * (n + 1) + i + 1];
    if (a < 0 || b < 0 || d < 0 || e < 0) continue;
    if (hole && inBox(ox + i * step, oy + j * step, hole) && inBox(ox + (i + 1) * step, oy + (j + 1) * step, hole)) continue;
    idx.push(a, b, d, b, e, d);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  g.setAttribute('splat', new T.Float32BufferAttribute(spl, 4));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * 讓貼地的帶狀網格跟著地形摺：地形的摺線穿過三角面中間時，草地會凸出路面，或路面懸空；差超過 3 公分的三角面沿地形的格線與對角線切開。
 * step 與 ox、oy 是地形網格的格距與原點；up 是離地高度。其餘屬性照比例內插，原來的頂點不動
 */
export function drape(geo, step, ox, oy, up = 0.08) {
  const names = Object.keys(geo.attributes), at = names.map((k) => geo.attributes[k]), P = geo.attributes.position, n0 = P.count, extra = at.map(() => []), index = [], made = new Map(); let n = n0;
  const LINES = [(x, y) => (x - ox) / step, (x, y) => (y - oy) / step, (x, y) => (x - ox + y - oy) / step]; // 直線、橫線、對角線：整數處就是摺線
  const read = (i) => at.map((a, k) => Array.from({ length: a.itemSize }, (_, c) => (i < n0 ? a.getComponent(i, c) : extra[k][(i - n0) * a.itemSize + c])));
  const pi = names.indexOf('position'), plan = (i) => { const v = read(i)[pi]; return [v[0], -v[2]]; };
  const between = (i, j, t) => { const A = read(i), B = read(j), v = A.map((a, k) => a.map((x, c) => x + (B[k][c] - x) * t)), key = `${v[pi][0].toFixed(3)},${v[pi][2].toFixed(3)}`; // 相鄰的面共用切點
    if (!made.has(key)) { v[pi][1] = terrainAt(v[pi][0], -v[pi][2]) + up; v.forEach((a, k) => extra[k].push(...a)); made.set(key, n++); } return made.get(key); };
  const flat = (tri) => { const v = tri.map((i) => read(i)[pi]); for (let i = 0; i <= 6; i++) for (let j = 0; i + j <= 6; j++) { const w = [i / 6, j / 6, 1 - (i + j) / 6], [x, y, z] = [0, 1, 2].map((c) => w[0] * v[0][c] + w[1] * v[1][c] + w[2] * v[2][c]); if (Math.abs(y - up - terrainAt(x, -z)) > 0.03) return false; } return true; };
  const area = (a, b, c) => Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2;
  for (let t = 0; t < geo.index.count; t += 3) {
    const tri = [0, 1, 2].map((k) => geo.index.getX(t + k)); if (flat(tri)) { index.push(...tri); continue; }
    let polys = [tri];
    for (const line of LINES) { const d = tri.map((i) => line(...plan(i)));
      for (let c = Math.ceil(Math.min(...d)); c <= Math.max(...d); c++) polys = polys.flatMap((poly) => { const e = poly.map((i) => { const q = line(...plan(i)) - c; return Math.abs(q) < 1e-4 ? 0 : q; }), lo = [], hi = [];
        poly.forEach((i, k) => { const m = (k + 1) % poly.length; if (e[k] <= 0) lo.push(i); if (e[k] >= 0) hi.push(i); if (e[k] * e[m] < 0) { const q = between(i, poly[m], e[k] / (e[k] - e[m])); lo.push(q); hi.push(q); } });
        return [lo, hi].filter((q) => q.length > 2); }); }
    for (const q of polys) for (let k = 1; k + 1 < q.length; k++) if (area(plan(q[0]), plan(q[k]), plan(q[k + 1])) > 1e-4) index.push(q[0], q[k], q[k + 1]);
  }
  const g = new T.BufferGeometry();
  names.forEach((k, i) => g.setAttribute(k, new T.Float32BufferAttribute([...at[i].array, ...extra[i]], at[i].itemSize)));
  g.setIndex(index); return g;
}

// 路面：沿 ROUTE 的帶狀網格，貼地；泥土貼圖（石窟段石板），兩側邊緣透明漸隱
export function buildRoute(ground, lowSpec) {
  const pos = [], col = [], uv = [], idx = [];
  const pts = [];
  for (let i = 0; i < ROUTE.length - 1; i++) {
    const a = ROUTE[i], b = ROUTE[i + 1];
    const k = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / (lowSpec ? 5 : 2)));
    for (let s = 0; s < k; s++) pts.push({ x: a.x + (b.x - a.x) * s / k, y: a.y + (b.y - a.y) * s / k });
  }
  pts.push(ROUTE[ROUTE.length - 1]);
  const keep = pts.filter((p) => Math.hypot(p.x, p.y) > 21), k = lowSpec ? 'low' : 'high';
  const meshes = [];
  for (const cave of [false, true]) {
    const P = keep.filter((p) => (p.y > 1200) === cave);
    const pos = [], col = [], uv = [], idx = [];
    for (let i = 0; i < P.length; i++) {
      const p = P[i], q = P[Math.min(i + 1, P.length - 1)], o = P[Math.max(i - 1, 0)];
      let dx = q.x - o.x, dy = q.y - o.y; const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
      const shown = cave ? 1 : dirtShown(p.x, p.y); // 流水迴廊橋旁不畫土路，整段不畫的不留三角面
      const w = cave ? 3.4 : 2.4 + Math.sin(i * 0.37) * 0.3;
      for (const [o2, al] of (cave ? [[-w - 1.4, 0], [-w, 1], [w, 1], [w + 1.4, 0]] : [[-w - 2.2, 0], [-w + 0.4, 1], [w - 0.4, 1], [w + 2.2, 0]])) {
        const x = p.x - dy * o2, y = p.y + dx * o2;
        pos.push(x, terrainAt(x, y) + 0.08, -y); // 貼著畫出來的地形
        uv.push(x / (cave ? 2.6 : 5), y / (cave ? 2.6 : 5));
        col.push(1, cave ? 1 : 0.5 + o2 / 10, 1, al * (cave ? 1 : 0.95) * shown); // R15：G 存橫向位移（-5..5 m），shader 用來畫車轍後還原
      }
      if (i < P.length - 1 && Math.hypot(P[i + 1].x - p.x, P[i + 1].y - p.y) < 6 && (shown || (!cave && dirtShown(P[i + 1].x, P[i + 1].y)))) for (let s = 0; s < 3; s++) { const k = i * 4 + s; idx.push(k, k + 4, k + 1, k + 1, k + 4, k + 5); }
    }
    let g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(col, 4));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    // 土路的北端進了石窟的細網格，兩種格線都要切
    g = cave ? drape(g, CAVE_STEP[k], CAVE_BOX.x0, CAVE_BOX.y0) : drape(drape(g, TERRAIN_STEP[k], ...TERRAIN_AT), CAVE_STEP[k], CAVE_BOX.x0, CAVE_BOX.y0);
    g.computeVertexNormals();
    const m = new T.Mesh(cave ? openChannel(g) : g, new T.MeshLambertMaterial({ map: cave ? ground.flagstone : ground.dirt, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    if (cave) m.material.onBeforeCompile = (sh) => {
      // 目標卡 12-grotto-gate R5：石窟路面壓暗、縫線加深、近石階濕斑
      sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
{ vec3 c = diffuseColor.rgb; float l = dot(c, vec3(0.3, 0.59, 0.11));
  c *= 0.68 * (0.68 + 0.45 * smoothstep(0.25, 0.6, l));
  vec2 q = vec2(vMapUv.x, -vMapUv.y) * 2.6;
  float gz = 1.0 - smoothstep(10.0, 30.0, distance(q, vec2(14.0, -1246.0)));
  float wn = texture2D(map, vMapUv * 0.19 + 0.3).r * 0.6 + texture2D(map, vMapUv * 0.07 + 0.7).g * 0.4;
  c *= 1.0 - 0.5 * smoothstep(0.48, 0.64, wn) * gz;
  { float gd = sin(q.x * 0.19 + sin(q.y * 0.13) * 1.8) * sin(q.y * 0.17 + sin(q.x * 0.11) * 2.0) + 0.3 * sin(q.x * 0.47 - q.y * 0.39);
    c *= mix(vec3(0.62, 0.66, 0.76), vec3(1.25, 1.12, 0.92), smoothstep(0.0, 0.35, gd)); } // R11 grotto-inner 日斑，與地表同步
  { float wd = distance(q, vec2(14.5, -1250.0)) + 0.9 * sin(q.x * 1.7 + q.y * 0.9) + 0.5 * sin(q.y * 2.3 - q.x * 1.1);
    c *= mix(vec3(1.0), vec3(0.5, 0.56, 0.62), 1.0 - smoothstep(4.0, 8.5, wd)); } // R21 石階前濕帶（偏冷壓暗）
  diffuseColor.rgb = c; }`);
    };
    if (!cave) m.material.onBeforeCompile = (sh) => {
      // 目標卡 street/bounty P0：路緣以低頻雜訊打散硬邊、邊帶偏細砂礫色，路心不變
      sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
diffuseColor.rgb /= max(vColor.rgb, vec3(0.01));
{ float e = vColor.a; float n = texture2D(map, vMapUv * 0.31 + 0.17).g + 0.6 * texture2D(map, vMapUv * 0.9 + 0.53).r - 0.8;
  diffuseColor.a = smoothstep(0.08, 0.7, e + n * 0.75 * (1.0 - e * 0.7)) * 0.95;
  diffuseColor.rgb *= mix(vec3(1.05, 1.0, 0.9), vec3(1.0), smoothstep(0.4, 0.95, e));
  // 豐饒林道：路面也疊上與地表同一張樹冠光斑
  vec2 q = vec2(vMapUv.x, -vMapUv.y) * 5.0;
  float bkt = 1.0 - smoothstep(120.0, 200.0, distance(q, vec2(-450.0, -490.0)));
  float ck = sin(q.x * 0.23 + sin(q.y * 0.11) * 2.3) * sin(q.y * 0.21 + sin(q.x * 0.13) * 2.1) + 0.35 * sin(q.x * 0.61 + q.y * 0.47);
  diffuseColor.rgb *= mix(1.0, mix(0.7, 1.3, smoothstep(0.05, 0.45, ck)), bkt);
  // R14 迷樹：路面疊上與地表同一組樹影（q 與地表 q 同座標）
  vec2 m = q; float mzz = 1.0 - smoothstep(90.0, 140.0, distance(m, vec2(-240.0, -740.0)));
  float c3 = sin(m.x * 0.27 + sin(m.y * 0.15) * 2.2) * sin(m.y * 0.25 + sin(m.x * 0.17) * 2.0) + 0.4 * sin(m.x * 0.71 + m.y * 0.53);
  float c4 = c3 + 0.55 * sin(m.x * 1.3 + m.y * 0.9) * sin(m.y * 1.1 - m.x * 0.7);
  diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.5, 0.54, 0.64), vec3(1.15, 1.06, 0.9), smoothstep(0.0, 0.4, c3)) * mix(0.8, 1.05, smoothstep(-0.05, 0.3, c4)), mzz);
  { vec2 dc = m * 0.55; vec2 di = floor(dc); vec2 dh = fract(sin(vec2(dot(di, vec2(127.1, 311.7)), dot(di, vec2(269.5, 183.3)))) * 43758.5); float dp = (1.0 - smoothstep(0.12, 0.3, length(fract(dc) - 0.5 - (dh - 0.5) * 0.4) / (0.6 + 0.5 * dh.x))) * step(0.15, dh.y); // R31：圓形光斑（格點抖動）
    float mz = 1.0 - smoothstep(70.0, 120.0, distance(m, vec2(-240.0, -740.0)));
    diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.82, 0.86, 0.95), vec3(1.55, 1.34, 1.0), dp), mz); } // R30 迷樹：路面細碎暖光斑
  // R14 城鎮街道：土路也疊街道樹影（廣場外 27–140 m）
  float stz = (1.0 - smoothstep(110.0, 140.0, length(m))) * smoothstep(26.0, 29.0, length(m));
  diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.6, 0.64, 0.74), vec3(1.1, 1.04, 0.92), smoothstep(0.0, 0.4, c3)), stz);
  // R15 街道車轍：離路中線約 0.9 m 兩道深色帶（G 通道存橫向位移），中間微亮；只在城鎮街道段
  { float o = (vColor.g - 0.5) * 10.0, t = dot(vec2(m.x, -m.y), vec2(-200.0, 220.0) / 297.0);
    float zt = smoothstep(4.0, 10.0, t) * (1.0 - smoothstep(105.0, 120.0, t)) * smoothstep(23.6, 25.0, length(m)) * (1.0 - smoothstep(110.0, 140.0, length(m))); // R16：延伸到廣場邊
    float wob = 0.12 * sin(t * 0.37) + 0.06 * sin(t * 1.3);
    float rut = (1.0 - smoothstep(0.12, 0.32, abs(abs(o + wob) - 0.95))) * (0.75 + 0.25 * sin(t * 2.1 + o));
    diffuseColor.rgb *= mix(1.0, 0.6, rut * zt);
    diffuseColor.rgb *= mix(1.0, 1.06, (1.0 - smoothstep(0.2, 0.6, abs(o + wob))) * zt); } }`);
    };
    m.name = cave ? 'route-cave' : 'route'; m.receiveShadow = true;
    meshes.push(m);
  }
  const grp = new T.Group(); grp.add(...meshes); grp.name = 'routes';
  return grp;
}

// 霧林道：藍灰霧片（billboard sprite）
export function buildMist(scene) {
  const tex = glowTexture();
  const mat = new T.SpriteMaterial({ map: tex, color: '#b8c6d6', transparent: true, opacity: 0.32, depthWrite: false, fog: true });
  const group = new T.Group();
  const r = rng(2085);
  const sh = NODES[1];
  for (let i = 0; i < 46; i++) {
    const a = r() * Math.PI * 2, d = 10 + r() * 150;
    const x = sh.x + Math.cos(a) * d, y = sh.y + Math.sin(a) * d;
    const sp = new T.Sprite(mat);
    sp.position.set(x, heightAt(x, y) + 3 + r() * 5, -y);
    sp.scale.setScalar(26 + r() * 22);
    group.add(sp);
  }
  // 湖面夜霧
  const lm = mat.clone(); lm.opacity = 0.18; lm.color.set('#a8c8e0');
  for (let i = 0; i < 26; i++) {
    const p = LAKE[i % LAKE.length];
    const x = p.x + (r() - 0.5) * 60 + 25, y = p.y + (r() - 0.5) * 60;
    if (signedDist(x, y, LAKE) > 0) continue;
    const sp = new T.Sprite(lm);
    sp.position.set(x, WATER_LEVEL + 0.9, -y); // 目標卡 lake-night：薄霧貼水
    sp.scale.set(80, 6, 1);
    group.add(sp);
  }
  group.name = 'mist';
  scene.add(group);
  return { group, mat, lakeMat: lm };
}

export { W };
