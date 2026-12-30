// 湖上小岛的地形：高低、颜色、山脊上半埋的石头、灌木放哪（2026-12-25 从 map.js 搬出来：另外一条线可以先算好，见 geow.js；没有材质、不碰场景）
import * as THREE from 'three';
import { IC, PILLARS, footR, isletH, noise2, fbm, smoothstep } from './layout.js';
import { smoothDisc, discH, spotsOn, knollGeo } from './hill.js';
import { conLand, conTop } from './conland.js';
import { RK } from './rockplan.js'; import { rockLand } from './rockland.js'; import { ROCK_TREES } from './rocktree.js';
import { AX, HARBOR, TW, at as labAt, labH, nearRoad, nearStream, roadLine } from './labplan.js';
import { labColor, labFarGeo, labLandGeo, labLandTop } from './labland.js';

export const BED_Y = -27;   // 湖底高度
const col = (hex) => new THREE.Color(hex);
// 地面的颜色（map.js 画主岛也用这一份）
export const C = {
  deep: col('#284F5C'), shallow: col('#86B3A2'), sand: col('#D8C39A'), pave: col('#CEC9BF'), lawn: col('#7DB152'), lawn2: col('#73A84E'),
  wild: col('#62923F'), rock: col('#918F8B'), rock2: col('#7B7C7F'), stone: col('#DAD2C2'), forest: col('#4E8444'), sandRock: col('#A47A5E'),
  scrub: col('#40703A'),   // 暗绿灌木林（原作岩壁脚下、城的缝里）
  weed: col('#3E6A57'),    // 浅水底的水草 / 石头
  rockHi: col('#A3A7AD'),  // 高处的岩石：再浅一点、偏蓝（山尖离得远，本来就该被空气冲淡）。🔴别再调亮：太阳 + 蓝天光一照，#A9A9A8 就白得像雪山
};
// 岩石的颜色：两种灰顺着噪声慢慢过渡（以前一刀切成两块）；越高越浅越蓝
export const rockCol = (() => { const t = new THREE.Color(); return (x, y, z) => t.copy(C.rock).lerp(C.rock2, smoothstep(0.35, 0.65, fbm(x * 0.02, z * 0.02, 8))).lerp(C.rockHi, 0.55 * smoothstep(110, 300, y)); })();
const LAB_MOSS = new THREE.Color('#5E6E3E');   // 迷宫区岛上岩石的青苔

function discGeo(cx, cz, radius, rings, segs) {
  const pos = [cx, 0, cz], idx = [];
  for (let i = 1; i <= rings; i++) {
    const r = (radius * i) / rings;
    for (let k = 0; k < segs; k++) { const a = (k / segs) * Math.PI * 2; pos.push(cx + Math.cos(a) * r, 0, cz + Math.sin(a) * r); }
  }
  for (let k = 0; k < segs; k++) idx.push(0, 1 + ((k + 1) % segs), 1 + k);
  for (let i = 1; i < rings; i++) {
    const a0 = 1 + (i - 1) * segs, a1 = 1 + i * segs;
    for (let k = 0; k < segs; k++) { const k1 = (k + 1) % segs; idx.push(a0 + k, a0 + k1, a1 + k, a1 + k, a0 + k1, a1 + k1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}
let terrFlag = 0, terrRock = 0;   // 跟 map.js 的 terrainGeo 一样：上色函式记下铺石板、露岩石几成
function terrainGeo(g, hFn, colorFn, post = null) {   // post(顶点)＝高度填好以后再修一次（山脊磨圆）
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, hFn(pos.getX(i), pos.getZ(i)));
  if (post) post(pos);
  g.computeVertexNormals();
  const nrm = g.attributes.normal, colors = new Float32Array(pos.count * 3), pave = new Float32Array(pos.count), rock = new Float32Array(pos.count), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    terrFlag = 0; terrRock = 0;
    colorFn(c, pos.getX(i), pos.getY(i), pos.getZ(i), nrm.getY(i));
    pave[i] = terrFlag; rock[i] = terrRock;
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.setAttribute('aPave', new THREE.BufferAttribute(pave, 1));
  g.setAttribute('aRock', new THREE.BufferAttribute(rock, 1));
  return g;
}

// 迷宫区的石板路（算一次记下来）：从整队平台外沿朝城那边下山到岸边，轻轻弯一下。
//   pts＝路中线上每一级的点 [x, z, 地面高]；shore＝到岸边那一点（码头从这里伸出去）；树和大石头都避开它
// （记在函数自己身上，不用 const：种树那段在文件里比这里靠前就会先叫到它）
let ISL = [];   // 有哪些小岛（map.js 一算好就交过来）
export const setIslets = (a) => { ISL = a; };
export function labPath(v) {
  const memo = labPath.memo || (labPath.memo = {}); if (memo[v]) return memo[v];
  const P = PILLARS[v], isl = ISL.find((i) => i.id === 'labyrinth' && i.v === v), { a, ca, sa } = AX, rb = footR(P), at = (r, t) => labAt(r, t), pts = [];   // at(r, t)：r＝离塔中心多远（朝城那边）、t＝横着偏多少
  for (const [s, t, y] of roadLine()) { const [x, z] = labAt(s, t); pts.push([x, z, y]); } return (memo[v] = { P, isl, a, ca, sa, rb, at, pts, shore: labAt(HARBOR.s1, 0), dir: [ca, sa] });
}
// 点 (x, z) 离迷宫区的大道、码头、溪、水潭近不近（dist 照旧从路中间算，路半宽 4 米；新的路宽，所以换算成「离石头地的边几米」）
export const labNear = (v, x, z, dist) => nearRoad(x, z, dist - 4) || nearStream(x, z, dist - 4);

// 一座岛：{ land 近看的地, far 离岸 650 米外换的那份粗的（大岛才有）, knolls 半埋的石头, bush 灌木 }
const sizeOf = (isl) => { const rad = isl.R * 1.45; return { rad, dR: isl.kind === 'sand' ? 66 : Math.min(isl.v ? 158 : 112, Math.max(24, Math.round(rad / (isl.kind === 'forest' ? 4 : 3.4)))), dS: isl.kind === 'sand' ? 216 : Math.min(isl.v ? 466 : 330, Math.max(64, Math.round((Math.PI * 2 * rad) / (isl.kind === 'forest' ? 7 : 5.6)))) }; };
const offOf = (isl) => (x, z, d) => (isl.v && labNear(isl.v, x, z, d)) || (isl.foot && Math.hypot(x - isl.foot.x, z - isl.foot.z) < isl.foot.rb + d) || isl.huts.some((h) => Math.hypot(x - h.x, z - h.z) < Math.max(h.w, h.d) * 0.75 + d);
export function isletGeo(isl) {
  if (isl.id === 'conifer') return conLand({ C, fbm, noise2, rockCol, finish: terrainGeo, set: (k) => { terrRock = k; }, knollGeo, spotsOn, isl });   // 針葉島（2026-12-27 整座重做）：conland.js
  if (RK[isl.id]) return rockLand({ C, fbm, noise2, rockCol, finish: terrainGeo, set: (k) => { terrRock = k; }, isl, bush: ROCK_TREES[isl.id].bush.map(([x, z, s]) => ({ x, z, s, type: 'round', bush: 1 })) });   // 无名小岛（2026-12-29 重做）
  if (isl.v === 'low') {   // 迷宮島（2026-12-26 整座重建）：网格在 labland.js；半埋的石头、灌木照旧撒
    const colL = labColor({ C, fbm, noise2, rockCol, moss: LAB_MOSS, set: (k) => { terrRock = k; }, steepK: [0.20, 0.36] }), paint = (g) => { const p = g.attributes.position, Y = Float32Array.from({ length: p.count }, (_, i) => p.getY(i)); let i = 0; return terrainGeo(g, () => Y[i++], colL); };
    const land = labLandGeo(paint), top = labLandTop((globalThis.__labPos = land.attributes.position.array.slice(), land.attributes.position)), H = (x, z) => top(x, z) ?? labH(x, z), S = { x: isl.x, z: isl.z, R: isl.R * 0.97, seed: isl.seed * 3 }, near = (L, x, z, d) => L.some((t) => Math.hypot(t.x - x, t.z - z) < d), off = (x, z, m) => nearRoad(x, z, m) || nearStream(x, z, m) || Math.hypot(x - TW.x, z - TW.z) < TW.rb + 6 + m, r = { land, far: labFarGeo(paint), knolls: null, bush: [] };
    r.knolls = knollGeo(spotsOn(S, H, 300, (x, z, y, cv, sl) => (y < 2.6 || off(x, z, 6) || near(isl.trees, x, z, 3.4) ? 0 : 0.12 + 0.8 * smoothstep(0.15, 1.1, cv) + 0.5 * smoothstep(0.45, 0.95, sl))));
    for (const [x, z, , , , q] of spotsOn({ ...S, seed: S.seed + 50 }, H, 330, (x, z, y, cv, sl) => (y < 2.6 || sl > 0.8 || off(x, z, 5) || near(isl.trees, x, z, 4.0) || near(r.bush, x, z, 2.2) ? 0 : (0.1 + 0.7 * smoothstep(0.1, 0.9, cv)) * (0.35 + 1.3 * smoothstep(0.4, 0.7, noise2(x * 0.03, z * 0.03, 77)))))) r.bush.push({ x, z, s: 0.62 + 0.85 * q, type: 'round', bush: 1 });
    return r;
  }
  const { rad, dR, dS } = sizeOf(isl), offP = offOf(isl);
  const hRaw = (x, z) => { const h = isletH(isl, x, z), k = smoothstep(0.82, 1, Math.hypot(x - isl.x, z - isl.z) / rad); return h + (BED_Y - 0.5 - h) * k; };
  const hFn = (x, z) => { const h = hRaw(x, z); if (isl.id !== 'labyrinth' || h > 0.3 || h < -1.2) return h; let n = 0; for (let a = 0; a < 8; a++) if (hRaw(x + Math.cos(a * 0.7854) * 9, z + Math.sin(a * 0.7854) * 9) > 0.25 || hRaw(x + Math.cos(a * 0.7854) * 15, z + Math.sin(a * 0.7854) * 15) > 0.25) n++; return n === 8 ? 0.35 : h; };
  const toShore = (g, rings, segs) => {
    const p = g.attributes.position, at = (i, k) => 1 + (i - 1) * segs + k;
    for (let k = 0; k < segs; k++) {
      const a = (k / segs) * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), H = (r) => hRaw(isl.x + c * r, isl.z + q * r), R0 = (i) => (rad * i) / rings, hit = new Set(); let h1 = H(R0(rings));
      for (let i = rings - 1; i > 1; i--) { const h2 = h1, h0 = H(R0(i)); h1 = h0; if (h0 > 0 === h2 > 0) continue; let lo = R0(i), hi = R0(i + 1); for (let n = 0; n < 12; n++) { const m = (lo + hi) / 2; if (H(m) > 0 === h0 > 0) lo = m; else hi = m; } const r = (lo + hi) / 2, j = r - R0(i) < R0(i + 1) - r ? i : i + 1; if (hit.has(j) || j >= rings) continue; hit.add(j); p.setX(at(j, k), isl.x + c * r); p.setZ(at(j, k), isl.z + q * r); }
    }
    return g;
  };
  // 沙滩岛（2026-12-24）：哪里长沙丘草——沙丘背上一片片、树脚一圈；颜色混进草色，地形着色器和 sand.js 的草丛都照这个颜色认
  const veg = (x, y, z) => { let v = smoothstep(0.5, 0.68, noise2(x * 0.024, z * 0.024, 71) * 0.62 + noise2(x * 0.075, z * 0.075, 72) * 0.38) * smoothstep(3.2, 5.4, y); for (const t of isl.trees) { const d = Math.hypot(x - t.x, z - t.z); if (d < 1.9 * t.s) v = Math.max(v, 0.95 * (1 - smoothstep(0.7 * t.s, 1.9 * t.s, d))); } return v; };
  const disc = toShore(discGeo(isl.x, isl.z, rad, dR, dS), dR, dS);
  const colF = (c, x, y, z, ny) => {
    if (y < -0.2) { c.copy(C.shallow).lerp(C.deep, Math.min(1, -y / 14)).lerp(C.sand, smoothstep(-9, -3.5, y)); return; }   // 水下 3.5 米以内还是沙子色：以前一下水就是蓝的，跟岸上的点连成的大三角形把蓝色拖到草坡上，一道道淡蓝条纹
    if (y < 1.4 || isl.kind === 'sand') { c.copy(C.sand).lerp(C.sandRock, isl.kind === 'sand' ? 0.15 * fbm(x * 0.05, z * 0.05, 2) : 0); if (isl.kind === 'sand') c.lerp(C.wild, 0.68 * veg(x, y, z)); return; }
    const steep = 1 - ny;
    c.copy(isl.kind === 'forest' ? C.forest : C.wild).lerp(C.lawn2, fbm(x * 0.04, z * 0.04, isl.seed) * 0.5);
    { const k = smoothstep(0.27, 0.46, steep); if (k > 0) { c.lerp(rockCol(x, y, z), k); terrRock = k; } }   // 2026-12-24：陡的地方是真的岩壁（以前只是草皮染灰）；高处照样长草
    if (isl.id === 'labyrinth') c.lerp(LAB_MOSS, 0.45 * smoothstep(0.35, 0.7, fbm(x * 0.035, z * 0.035, 9)) * (1 - smoothstep(0.55, 0.85, steep)));
  };
  // 2026-12-24：山脊是「折纸」一样的尖棱 → 磨圆（石板路、码头、小屋、迷宫柱脚下的平台、水边不动）
  const round = isl.kind === 'sand' ? null : (p) => smoothDisc(p, dR, dS, (x, y, z) => { const k = smoothstep(2.5, 6, y); return k > 0 && !offP(x, z, 9) ? k : 0; });
  const r = { land: terrainGeo(disc, hFn, colF, round), far: null, knolls: null, bush: [] };
  // 山脊和坡上：半埋的石头、灌木（bush＝矮矮的圆树往下埋，跟树一起画、一起换远近）
  if (isl.kind !== 'sand') {
    const H = discH(disc.attributes.position, isl.x, isl.z, rad, dR, dS), big = isl.id === 'labyrinth', S = { x: isl.x, z: isl.z, R: isl.R * 0.97, seed: isl.seed * 3 }, near = (L, x, z, d) => L.some((t) => Math.hypot(t.x - x, t.z - z) < d);
    const list = spotsOn(S, H, big ? 260 : Math.round(isl.R * (isl.kind === 'forest' ? 0.14 : 0.36)), (x, z, y, cv, sl) => (offP(x, z, 7) || near(isl.trees, x, z, 3.4) ? 0 : 0.16 + 0.8 * smoothstep(0.15, 1.1, cv) + 0.35 * smoothstep(0.55, 0.95, sl)));
    r.knolls = knollGeo(list);
    for (const [x, z, , , , q] of spotsOn({ ...S, seed: S.seed + 50 }, H, big ? 240 : isl.kind === 'forest' ? 0 : Math.round(isl.R * 0.2), (x, z, y, cv, sl) => (sl > 0.95 || offP(x, z, 8) || near(isl.trees, x, z, 4.5) || near(r.bush, x, z, 2.2) ? 0 : (0.1 + 0.7 * smoothstep(0.1, 0.9, cv)) * (0.35 + 1.3 * smoothstep(0.4, 0.7, noise2(x * 0.03, z * 0.03, 77)))))) r.bush.push({ x, z, s: 0.62 + 0.85 * q, type: 'round', bush: 1 });
  }
  // 2026-12-23 大一点的岛：离岛边 650 米外换一份粗的（迷宫岛一份 3.2 万面，在城里每个镜头都整份画）；石阶路两边压低一点，免得粗地形盖住路
  if (rad > 140) r.far = terrainGeo(discGeo(isl.x, isl.z, rad, Math.round(rad / 21), Math.round((Math.PI * 2 * rad) / 45)), (x, z) => hFn(x, z) - (isl.v && labNear(isl.v, x, z, 16) ? 1.6 : 0), colF);
  return r;
}
// 地画好以后：(x, z) 那里真正画出来多高（太靠边、路和码头旁边回 null）
export function isletTop(isl, pos, g) { if (RK[isl.id]) return null;   /* rockisle.js 自己填 */ if (isl.id === 'conifer') return conTop(g); if (isl.v === 'low') return labLandTop(pos); const { rad, dR, dS } = sizeOf(isl), H = discH(pos, isl.x, isl.z, rad, dR, dS), offP = offOf(isl); return (x, z) => (Math.hypot(x - isl.x, z - isl.z) > rad * 0.8 || offP(x, z, 9) ? null : H(x, z)); }
// 是不是同一批岛（另外那条线自己排的，跟主程式排的要一样）
export const isletKey = (L) => L.map((i) => [i.id, i.v, i.R, i.trees.length, i.trees.reduce((s, t) => s + t.x + t.z * 3 + t.s * 7, 0), i.foot && [i.foot.x, i.foot.top, i.foot.rb], i.huts.map((h) => [h.x, h.z, h.w])].join()).join('|');
