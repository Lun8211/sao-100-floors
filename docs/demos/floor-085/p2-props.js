// R18 加入薄層破岩（水閘谷岩壁）。
// P2 近景道具（models/props/）：
// 柱腳套環（石廳外圈 8 柱）、板根（近路松樹基部）、
// 廣場壓邊石（R 23.5 一圈）、紅果藤籃（攤位櫃台）、橡樹斷枝（豐饒林道路旁）。
// 每件 glb 依子網格各建一個 InstancedMesh；桌機細模、手機 _low。
import * as T from '../floor-041/three.module.min.js';
import { glb } from './glb.js';
import { meshH } from './set-pieces.js';
import { thinProp } from './sight.js';
import { SLUICE } from './quest.js';
import { addShell, groundAt } from './ground.js';
import { heightAt, NODES, rng, routeDist, ROUTE, WATER_LEVEL } from './data.js';

const node = (id) => NODES.find((n) => n.id === id);
const yawTo = (fx, fy) => Math.atan2(fx, -fy);

const SOLID = /curb|ledge|jetty|collar/; // 腳下踩的與貼在牆柱上的不變透
async function kitOf(loader, name, lowSpec) {
  const g = await loader.loadAsync(propFile(name, lowSpec));
  g.scene.updateMatrixWorld(true);
  const parts = [];
  if (!SOLID.test(name)) { const mats = new Set(); g.scene.traverse((o) => { if (o.isMesh) mats.add(o.material); }); mats.forEach(thinProp); }
  g.scene.traverse((o) => { if (o.isMesh && !/^COL_/.test(o.name)) parts.push({ geo: o.geometry, mat: o.material, m: o.matrixWorld.clone() }); });
  return parts;
}

function instance(scene, parts, mats, tag) {
  const out = [], m4 = new T.Matrix4();
  if (!mats.length) return out;
  for (const p of parts) {
    const im = new T.InstancedMesh(p.geo, p.mat, mats.length);
    mats.forEach((M, i) => im.setMatrixAt(i, m4.multiplyMatrices(M, p.m)));
    im.computeBoundingSphere(); im.name = `p2-${tag}`; im.receiveShadow = true; scene.add(im); out.push(im);
  }
  return out;
}

const place = (x, y, h, ry, s = 1) => new T.Matrix4().compose(new T.Vector3(x, h, -y), new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), ry), new T.Vector3(s, s, s));

const PROPS = ['pillar-collar', 'buttress-root', 'plaza-curb', 'berry-basket', 'bounty-branch', 'thin-ledge', 'shroud-leaves', 'sluice-winch', 'hall-candle', 'street-lantern', 'maze-log', 'lake-jetty', 'corridor-lamp', 'bounty-sign'];
const propFile = (name, lowSpec) => `./models/props/${name}${lowSpec ? '_low' : ''}.glb`;
export const propFiles = (lowSpec) => PROPS.map((n) => propFile(n, lowSpec));

export async function buildP2Props(scene, lowSpec, trees, terrain, collider = null) {
  const gy = (x, y) => meshH(terrain, x, y); // 貼地形網格（非解析高度），避免沉進粗格地表
  const loader = glb;
  const [collar, root, curb, basket, branch, ledge, leaves, winch, candle, lantern, mlog, jetty, clamp, bsign] = await Promise.all(PROPS.map((n) => kitOf(loader, n, lowSpec)));
  // 套環：與 cliff.js 外圈列柱同一公式（半徑 34.2、每 45°），坐在柱礎頂（hh+0.8）
  const h9 = node('hall'), hh = heightAt(h9.x, h9.y), cm = [];
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + Math.PI / 8 + 0.2; cm.push(place(h9.x + Math.cos(a) * 34.2, h9.y + Math.sin(a) * 34.2, hh + 0.8, a)); }
  // 板根：流水迴廊與霧林路旁最近的松樹；P_trunk(0,0,-1.16) 對到樹心
  const pines = trees.kinds.find((k) => k.near[0]?.name.startsWith('tree_pine'))?.arr || [];
  const pick = (n, cnt) => pines.map((t) => ({ t, d: Math.hypot(t.x - n.x, t.y - n.y) + routeDist(t.x, t.y) * 3 })).sort((a, b) => a.d - b.d).slice(0, cnt).map((e) => e.t);
  const rootAt = (list) => list.map((t) => { const s = t.s * 0.9, v = new T.Vector3(0, 0, -1.16 * s).applyAxisAngle(new T.Vector3(0, 1, 0), t.ry); return place(t.x - v.x, t.y + v.z, t.h + 0.25, t.ry, s); });
  // 壓邊石：廣場圓心 + 23.5 × 段中線方向，+z 朝外，y 0.60；每 5° 一段
  const km = [];
  for (let i = 0; i < 72; i++) { const a = (i + 0.5) * (Math.PI / 36), dx = Math.cos(a), dy = Math.sin(a); km.push(place(dx * 23.5, dy * 23.5, 0.65, yawTo(dx, dy))); }
  // 藤籃：兩個攤位（dress.js stalls）櫃台。攤位網格為單件本地幾何；在本地中心往下射線量櫃台高，再加攤位底高
  const bm = [], ray = new T.Raycaster(); let st = null;
  scene.traverse((o) => { if (o.name === 'prop:stall:main') st = o; });
  if (st) {
    const tmp = new T.Mesh(st.geometry); ray.set(new T.Vector3(0, 1.8, 0), new T.Vector3(0, -1, 0));
    const hit = ray.intersectObject(tmp, false).find((h) => h.point.y > 0.5), hc = hit ? hit.point.y : 0.9;
    for (const [x, y, ry] of [[-22, 24, yawTo(1, -0.3)], [-23, 5, yawTo(1, 0.3)]]) bm.push(place(x, y, heightAt(x, y) + hc, ry));
  }
  // 斷枝：豐饒林道路緣，斷口（+x）朝路
  const b3 = node('bounty'), rb = rng(3303), brm = [];
  // R13：除節點周邊外，再撒在林道固定鏡頭（-401, 485）前後 20 m 的路緣
  const near = ROUTE.filter((p) => Math.hypot(p.x - b3.x, p.y - b3.y) < 60), cam = ROUTE.filter((p) => Math.hypot(p.x + 401, p.y - 485) < 20);
  for (let i = 0; i < (lowSpec ? 5 : 10) && near.length; i++) {
    const pool = i % 2 && cam.length > 1 ? cam : near;
    const p = pool[(rb() * pool.length) | 0], q = pool[Math.min(pool.length - 1, pool.indexOf(p) + 1)], tx = q.x - p.x || 1, ty = q.y - p.y, L = Math.hypot(tx, ty), side = rb() < 0.5 ? -1 : 1;
    const nx = (-ty / L) * side, ny = (tx / L) * side, x = p.x + nx * (3.4 + rb()), y = p.y + ny * (3.4 + rb());
    brm.push(place(x, y, gy(x, y) - 0.02, Math.atan2(-ny, -nx), 0.9 + rb() * 0.3));
  }
  // R13：林道固定鏡頭前景兩根（以 pick.py 量到的路緣點，斷口朝路）
  for (const [x, y, ry] of [[-407.5, 487.6, 0.4], [-404.6, 484.1, 2.6]]) brm.push(place(x, y, gy(x, y) - 0.02, ry, 1.1));
  // 板根樹皮在日光下偏橘紅：壓暗、降彩度，跟松樹幹同色調
  root.forEach((p) => { if (p.mat.color && !p.mat.userData.r13) { p.mat.userData.r13 = 1; if (/Bark/.test(p.mat.name)) p.mat.color.setRGB(0.42, 0.5, 0.52); else p.mat.color.multiplyScalar(0.6); } }); // R14：冷色乘掉樹皮貼圖的紅
  // R14 迷樹（目標卡 maze P1）：鏡頭 (-231, 744) 附近的松樹補板根、路緣兩根斷枝
  const mzBr = [];
  { const P = ROUTE.filter((p) => Math.hypot(p.x + 231, p.y - 744) < 25);
    for (let i = 0; i < (lowSpec ? 2 : 4) && P.length > 1; i++) {
      const k = Math.min(P.length - 2, (rb() * P.length) | 0), p = P[k], q = P[k + 1], L = Math.hypot(q.x - p.x, q.y - p.y) || 1, sd = i % 2 ? 1 : -1;
      const nx = (-(q.y - p.y) / L) * sd, ny = ((q.x - p.x) / L) * sd, x = p.x + nx * 3.8, y = p.y + ny * 3.8;
      mzBr.push(place(x, y, gy(x, y) - 0.02, Math.atan2(-ny, -nx), 1.0));
    } }
  // R18 薄層破岩：水閘谷兩側岩壁，水平射線打到牆面後沿法線外挑；第一片在希爾文棲架下方
  const sat = (a, b) => ({ x: SLUICE.c.x + SLUICE.u.x * a + SLUICE.p.x * b, y: SLUICE.c.y + SLUICE.u.y * a + SLUICE.p.y * b });
  const sh0 = heightAt(SLUICE.c.x, SLUICE.c.y), lm = [], rc = new T.Raycaster(), walls = scene.children.filter((o) => o.isMesh && !o.isInstancedMesh && !o.material.transparent);
  const spots = [[-2, -1, 3.5 - 0.5, 3.0], [-12, -1, 2.6, 2.4], [8, -1, 5.2, 2.6], [-6, 1, 3.4, 2.5], [10, 1, 2.2, 2.2], [16, -1, 1.6, 2.0]].slice(0, lowSpec ? 2 : 6);
  for (const [a, sg, dh, sc] of spots) {
    const o = sat(a, 0), q = sat(a, sg * 40); rc.set(new T.Vector3(o.x, sh0 + dh, -o.y), new T.Vector3(q.x - o.x, 0, -(q.y - o.y)).normalize()); rc.far = 40;
    const hit = rc.intersectObjects(walls, true)[0]; if (!hit || !hit.face) continue;
    const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld); n.y = 0; if (n.lengthSq() < 0.1) continue; n.normalize();
    lm.push(new T.Matrix4().compose(hit.point.clone().addScaledVector(n, -0.04), new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), Math.atan2(n.x, n.z)), new T.Vector3(sc, sc, sc)));
  }
  // R19 霧林：(-156,236) 一帶地面平淡，散放斷枝當落葉堆，避開路面
  const sr = rng(1907), sfm = [];
  for (let k = 0; k < 400 && sfm.length < (lowSpec ? 5 : 16); k++) { const a = sr() * 6.283, d = 2.5 + sr() * 11, x = -154 + Math.cos(a) * d, y = 233 + Math.sin(a) * d; if (routeDist(x, y) < 2.2) continue; sfm.push(place(x, y, gy(x, y) - 0.02, sr() * 6.283, 1.3 + sr() * 0.7)); }
  // R20 各固定鏡頭近景（點位用 pick.py 打前景地面取得）
  const at = (pts, s0 = 1) => pts.map(([x, y, ry = sr() * 6.283, s = s0]) => place(x, y, gy(x, y) - 0.02, ry, s));
  const fg = [
    [[-406, 484], instance(scene, branch, at([[-409, 483], [-400, 483.6], [-411.5, 487.2]], 1.3), 'fg-branch')],
    [[-231, 744], instance(scene, mlog, [place(-236, 741.6, gy(-236, 741.6) - 0.04, 0.79, 1.35)], 'maze-log')], // R27 P4：苔石倒木取代迷樹鏡頭前的 3 根碎枝
    [[-100, 1340], instance(scene, branch, at([[-101.7, 1335.6, 0.6, 2.8], [-106, 1336.5, 2.2, 2.5], [-95.4, 1340, 1.1, 2.7], [-93.4, 1347.2, 2.8, 2.4]]), 'fg-branch')],
    [[140, 790], instance(scene, jetty, [place(157.9, 805, WATER_LEVEL, 0, 1.3)], 'lake-jetty')], // R27 P4：東岸水線的系舟短棧（原點在水線）
    [[100, 1035], instance(scene, clamp, [place(105.2, 1038.8, heightAt(105.2, 1038.8), 0, 1.2)], 'corridor-lamp')], // R27 P4：第一節拱橋右側橋頭石燈
    [[-406, 484], instance(scene, bsign, [place(-412.3, 489.2, gy(-412.3, 489.2) - 0.03, 0, 1.25)], 'bounty-sign')], // R27 P4：林道左路肩舊路牌
  ];
  const ledges = instance(scene, ledge, lm, 'ledge');
  if (collider) for (const im of [...fg[2][1], ...ledges]) { im.updateMatrixWorld(); const M = new T.Matrix4(); for (let i = 0; i < im.count; i++) { im.getMatrixAt(i, M); addShell(collider, im.geometry, M, 'branch'); } } // 機關房口的大斷枝與低處的薄岩
  // R23 P3 道具（擺放依 preview-p2-props/README.md 的 P3 章節）
  // 路肩落葉堆：霧林節點與 (-152,237) 一帶，離路 2.4–3.4 m，每格約 8 m 一堆
  const lvm = [], lr = rng(2301), cells = new Set();
  for (let k = 0; k < 6000 && lvm.length < (lowSpec ? 6 : 16); k++) { const c = k % 2 ? node('shroud') : { x: -154, y: 233 }, a = lr() * 6.283, d = 3 + lr() * (k % 2 ? 30 : 12), x = c.x + Math.cos(a) * d, y = c.y + Math.sin(a) * d, rd = routeDist(x, y), key = Math.round(x / 5) + ',' + Math.round(y / 5);
    if (rd < 2.2 || (k % 2 && rd > 3.4) || cells.has(key)) continue; /* 鏡頭前那塊不在路邊，只避開路面 */ cells.add(key); lvm.push(place(x, y, gy(x, y) - 0.02, lr() * 6.283, 1.6 + lr() * 0.5)); }

  // 鐵鏈絞盤：水閘兩道閘板旁的側牆，鏈條朝水槽
  const wnm = [[-5, 10.5], [5, -10.5]].map(([a, b]) => { const q = sat(a, b), w = sat(a, 0), ry = yawTo(w.x - q.x, w.y - q.y);
    collider?.addBox(q.x, q.y, 0.66 * 1.25, 0.42 * 1.25, ry, 'winch'); // R24：COL_SluiceWinch_0（1.31×0.84，含石基與支架）
    return place(q.x, q.y, groundAt(q.x, q.y), ry, 1.25); });
  // R24 潮石三燭台：外圈兩根柱腳內側（與套環同一組柱，取第 2、6 根），走近時看得到
  const cdm = [1, 5].map((i) => { const a = (i / 8) * Math.PI * 2 + Math.PI / 8 + 0.2, x = h9.x + Math.cos(a) * 32.6, y = h9.y + Math.sin(a) * 32.6; collider?.addCircle(x, y, 0.35, 'candle'); return place(x, y, hh + 0.44, yawTo(h9.x - x, h9.y - y), 1.6); });
  // R24 屋簷吊燈：街心水平射線打到的房屋立面，往街心推 0.35 m；原點在頂鉤，燈底離地 3.35 − 0.72×1.3 = 2.41 m
  const sd = { x: -200 / 297, y: 220 / 297 }, ltm = [];
  // R25：射線在載入時就打得到（建築此時尚未合併，先更新世界矩陣）。R24 失敗是因為每個取樣點只往一側打，剛好都打在沒有房子的那側；改成兩側都掃、每棟最多一盞，再隔棟取一盞
  { scene.updateMatrixWorld(true); const bm = []; scene.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && /^bld85_main/.test(o.material?.name || '')) bm.push(o); });
    const seen = new Map();
    for (let t = 26; t <= 120; t += 4) for (const side of [1, -1]) {
      const sx = sd.x * t, sy = sd.y * t, nx = sd.y * side, ny = -sd.x * side; rc.set(new T.Vector3(sx, gy(sx, sy) + 3.0, -sy), new T.Vector3(nx, 0, -ny)); rc.far = 18;
      const h = rc.intersectObjects(bm, false)[0]; if (!h || !h.face || seen.has(h.object.uuid)) continue;
      const fn = h.face.normal.clone().transformDirection(h.object.matrixWorld); if (Math.abs(fn.y) > 0.3) continue; // 只掛牆面，不掛屋頂
      const px = h.point.x - nx * 0.35, py = -h.point.z + ny * 0.35; seen.set(h.object.uuid, place(px, py, gy(px, py) + 3.35, yawTo(-nx, -ny), 1.3));
    }
    [...seen.values()].forEach((M, i) => { if (i % 2 === 0) ltm.push(M); }); }
  return {
    p3: [[[h9.x, h9.y], instance(scene, candle, cdm, 'candle')], [[-20, 30], instance(scene, lantern, ltm, 'lantern')], [[-152, 237], instance(scene, leaves, lvm, 'leaves')], [[SLUICE.c.x, SLUICE.c.y], instance(scene, winch, wnm, 'winch')]],
    fg,
    sluice: (() => { const l = ledges, c = new T.Color(0.42, 0.46, 0.5); for (const im of l) { for (let i = 0; i < im.count; i++) im.setColorAt(i, c); } return l; })(), // 洞內暗，壓低亮度貼合岩壁
    hall: instance(scene, collar, cm, 'collar'),
    passage: instance(scene, root, rootAt([...new Set([...pick(node('passage'), lowSpec ? 3 : 6), ...pick({ x: 100, y: 1040 }, lowSpec ? 3 : 6)])]), 'root'), shroud: instance(scene, root, rootAt([...new Set([...pick(node('shroud'), lowSpec ? 3 : 6), ...pick({ x: -152, y: 237 }, lowSpec ? 2 : 5)])]), 'root').concat(instance(scene, branch, sfm, 'branch')),
    maze: [...instance(scene, root, rootAt(pick({ x: -231, y: 744 }, lowSpec ? 2 : 4)), 'root'), ...instance(scene, branch, mzBr, 'branch')],
    plaza: [...instance(scene, curb, km, 'curb'), ...instance(scene, basket, bm, 'basket')], bounty: instance(scene, branch, brm, 'branch'),
  };
}
