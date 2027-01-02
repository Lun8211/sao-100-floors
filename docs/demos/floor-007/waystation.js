// waystation.js — 山路驛站（第七層東北，兩城之字山路旁）
// 原則：之前的遠景是現在的生活功能區。舊東北遠景聚落（中央藍圓頂＋
// 北側新月帶 14 棟藍頂白屋，純背景無功能、無碰撞、不可達）全數轉化：
// 中央藍圓頂改驛站主屋（休息互動沿用 Lectio 旅店等價機制：狀態提示＋
// 提示音，零數值）；14 棟背景圓屋全拿掉，改水井／補給棚／路牌三個
// 生活設施＋北側橄欖林、柏樹、岩與草的非建築景觀，藍只留主屋圓頂
// 一個焦點（60 暖白牆與草地／30 石與橄欖／10 陶土與鈷藍）。
// 探索：主屋門口調查（旅客留言簿線索指向 Tribula 傳聞）、設施調查、
// 屋後隱藏觀景點，皆入發現紀錄（沿用稀有魚圖鑑等價模式：id 清單存
// localStorage、首次登錄提示；首次完整登錄（6/6）後由宿主解鎖一次
// 固定收入（casino explore +300），不隨機、不重複領取）。
// 步行：支路由之字山路曲線路心分出，帶緩彎緩降至驛站廣場，無傳送門。
// 共用庫核查：docs/shared/models 無驛站／圓屋／水井／補給棚；最接近的
// 湖畔小屋 141,644 tris、禮拜堂 95,322 tris、任務佈告欄 95,000 tris
// 皆展示級 PBR，單件吃掉手機預算大半；creature-library ACL 為生物庫，
// 無建築。沿用本層程序化 paper() 等價實作，instanced 合批。

import { curveRoad } from './road-curve.js'; // 曲線路心單一實作
import { eastRoadInfo } from './east-plain.js';
import { addGroundDetail } from './ground-detail.js';
import { groundTint } from './ground-tint.js';

export const WAYSTATION = { name: 'Mountain Waystation', name_zh: '山路驛站', center: [128, -118], plazaY: 1.5 };
// 支路控制點：起點落在之字山路曲線路心（133.2,-85.1，路面 y5.9），
// S 彎緩降至廣場南緣；骨架折返圓弧化、路段帶緩彎，不留筆直長段。
export const WAYSTATION_BRANCH_CONTROL = [
  [133.2, -85.1, 5.9], [116, -89, 4.8], [108, -100, 3.6],
  [114, -111, 2.3], [126, -106.5, 1.5],
];
export const WAYSTATION_BRANCH = curveRoad(WAYSTATION_BRANCH_CONTROL, { radius: 8, bow: 1.6 });
export const WAYSTATION_MAIN = { x: 128, z: -118, r: 8.6, doorX: 128, doorZ: -106.6 };
export const WAYSTATION_WELL = { x: 113, z: -114 };
export const WAYSTATION_SHED = { x: 144, z: -112, ry: -0.4 };
export const WAYSTATION_SIGN = { x: 121, z: -104 };
export const WAYSTATION_VIEWPOINT = { x: 128, z: -135 }; // 屋後隱藏觀景點
// 骸骨草原（迷宮塔前巨型獸骨，舊遠景地標）：頭骨在可走半徑內，
// 本包順手賦探索調查點＋頭骨碰撞（肋骨拱門保留可穿行）。
export const BONE_PLAIN = { skullX: -88, skullZ: 2, skullR: 3.4, x: -82.5, z: 5.5 };

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smoothstep = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
function mulberry(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function polyInfo(x, z, line) {
  let best = { d: Infinity, y: 0 };
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, az, ay = 0] = line[i], [bx, bz, by = 0] = line[i + 1];
    const dx = bx - ax, dz = bz - az;
    const t = clamp01(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz));
    const d = Math.hypot(x - (ax + dx * t), z - (az + dz * t));
    if (d < best.d) best = { d, y: lerp(ay, by, t) };
  }
  return best;
}
export const waystationBranchInfo = (x, z) => polyInfo(x, z, WAYSTATION_BRANCH);
const ellipseE = (x, z) => Math.hypot((x - 128) / 31, (z + 114) / 25);

// 驛站基面：廣場 y1.5 向北緩升至觀景點，支路壓到路面高，邊緣漸入主地形
function stationBase(x, z) {
  let h = WAYSTATION.plazaY + clamp01((-z - 108) / 32) * 0.9
    + Math.sin(x * 0.19 + z * 0.14) * 0.08;
  const plazaD = Math.hypot(x - 128, z + 108);
  if (plazaD < 13) h = lerp(h, WAYSTATION.plazaY, 1 - smoothstep(8, 13, plazaD));
  return h;
}
// 本區面片範圍與漸入權重（world-height.js 合成用；權重 0 處完全等於底層地形）
export const WAYSTATION_PATCH = { x0: 88, x1: 168, z0: -148, z1: -76 };
const BRANCH_BOX = [...WAYSTATION_BRANCH.map(([x, z]) => [x, z, 13]), [128 - 31 * 1.3, -114 - 25 * 1.3, 0], [128 + 31 * 1.3, -114 + 25 * 1.3, 0]]
  .reduce((b, [x, z, m]) => [Math.min(b[0], x - m), Math.max(b[1], x + m), Math.min(b[2], z - m), Math.max(b[3], z + m)], [1e9, -1e9, 1e9, -1e9]);
export function waystationMaskAt(x, z) {
  if (x < BRANCH_BOX[0] || x > BRANCH_BOX[1] || z < BRANCH_BOX[2] || z > BRANCH_BOX[3]) return 0; // 框外權重必為 0，不必逐段量路
  const m = Math.max(1 - smoothstep(0.92, 1.3, ellipseE(x, z)), 1 - smoothstep(6, 13, waystationBranchInfo(x, z).d));
  return m > 0 ? m * smoothstep(3, 8, eastRoadInfo(x, z).d) : 0; // 主山路優先：驛站漸變層不把路面往下拉
}
export function waystationHeightAt(x, z, mainH = null) {
  const branch = waystationBranchInfo(x, z);
  let h = stationBase(x, z);
  if (branch.d < 10) h = lerp(h, branch.y, 1 - smoothstep(3.0, 10, branch.d));
  if (mainH === null) return h;
  return lerp(mainH, h, waystationMaskAt(x, z));
}
export function inWaystationWalkable(x, z) {
  return ellipseE(x, z) < 1.02 || waystationBranchInfo(x, z).d < 7.5;
}

export const WAYSTATION_CIRCLE_COLLIDERS = [
  { x: WAYSTATION_MAIN.x, z: WAYSTATION_MAIN.z, r: WAYSTATION_MAIN.r + 0.25 },
  { x: WAYSTATION_WELL.x, z: WAYSTATION_WELL.z, r: 1.3 },
  { x: WAYSTATION_SIGN.x, z: WAYSTATION_SIGN.z, r: 0.45 },
  { x: BONE_PLAIN.skullX, z: BONE_PLAIN.skullZ, r: BONE_PLAIN.skullR },
];
export const WAYSTATION_BOX_COLLIDERS = [
  { x: WAYSTATION_SHED.x, z: WAYSTATION_SHED.z, hw: 3.7, hd: 2.5, ry: WAYSTATION_SHED.ry },
  { x: WAYSTATION_VIEWPOINT.x, z: WAYSTATION_VIEWPOINT.z, hw: 1.5, hd: 0.55, ry: 0 },
];

// 探索／生活互動點（雙語、零數值）：index 讀此表掛互動＋發現紀錄。
// rest 沿用 Lectio 旅店等價機制；其餘為調查敘事，線索串連 Tribula。
export const DISCOVERY_POINTS = [
  { id: 'waystation-rest', kind: 'rest', x: WAYSTATION_MAIN.doorX, z: WAYSTATION_MAIN.doorZ, r: 4.2,
    label_zh: '🛏️ 山路驛站：休息＋看留言簿', label_en: '🛏️ Mountain Waystation: Rest & guest book',
    text_zh: '🛏️ 山路驛站：休息好了。門口留言簿最後一頁寫著：「往西北去特里布拉的人，記得帶鹽。村口的牌子說夜裡聽見鐘聲不要回頭——可鐘早就壞了。」筆跡和驛站的補給清單一模一樣。',
    text_en: '🛏️ Mountain Waystation: rested. The guest book\'s last page reads: "Heading northwest to Tribula? Take salt. The village sign says do not turn around if you hear the bell at night — but the bell broke long ago." The handwriting matches the supply list exactly.' },
  { id: 'waystation-well', kind: 'well', x: WAYSTATION_WELL.x, z: WAYSTATION_WELL.z + 2.4, r: 3.4,
    label_zh: '💧 驛站水井：打水', label_en: '💧 Waystation well: Draw water',
    text_zh: '💧 井水很涼。井欄內側刻著一排小字，是歷年驛卒記的水位——今年的水位線旁多刻了一句：「特里布拉的井，去年就乾了。」',
    text_en: '💧 The water is cold. Inside the well rim, keepers carved yearly water levels — beside this year\'s mark, a newer line: "Tribula\'s well dried up last year."' },
  { id: 'waystation-supply', kind: 'supply', x: WAYSTATION_SHED.x, z: WAYSTATION_SHED.z + 3.6, r: 3.8,
    label_zh: '📦 補給棚：查看貨物', label_en: '📦 Supply shed: Inspect the goods',
    text_zh: '📦 補給棚裡是鹽、繩索和燈油，都標了去向：萊克西奧、沃爾普塔，還有一小包鹽只寫了「特里布拉，墓園」。驛卒說那包鹽每個月都有人領走，從沒人看見是誰。',
    text_en: '📦 Salt, rope and lamp oil, each tagged: Lectio, Volupta — and one small packet of salt marked only "Tribula, graveyard". The keeper says someone collects it every month; no one has ever seen who.' },
  { id: 'waystation-sign', kind: 'sign', x: WAYSTATION_SIGN.x, z: WAYSTATION_SIGN.z, r: 3.4,
    label_zh: '🪧 讀驛站路牌', label_en: '🪧 Read the waystation signpost',
    text_zh: '🪧 路牌三面：東面過石橋往萊克西奧，西南回沃爾普塔賭場，北面屋後有一條小徑——牌子背面用炭筆補了一行：「觀景點，傍晚最好。西北的村子，夜裡不要去。」',
    text_en: '🪧 Three faces: east over the stone bridge to Lectio, southwest back to Volupta casino, and a path behind the house to the north. On the back, in charcoal: "Viewpoint, best at dusk. The northwest village — do not go at night."' },
  { id: 'waystation-viewpoint', kind: 'viewpoint', x: WAYSTATION_VIEWPOINT.x, z: WAYSTATION_VIEWPOINT.z + 2.2, r: 3.6,
    label_zh: '🔭 隱藏觀景點：遠望兩城', label_en: '🔭 Hidden viewpoint: Two cities',
    text_zh: '🔭 屋後的橄欖林間藏著一張長椅。往東看得見河、石橋和萊克西奧的鐘塔，往西南是沃爾普塔的藍圓頂，往西北——特里布拉教堂的鐘塔只剩一個小小的剪影。長椅扶手上刻著七道痕。',
    text_en: '🔭 A bench hides among the olives behind the house. East: the river, the stone bridge and Lectio\'s bell tower. Southwest: Volupta\'s blue dome. Northwest — Tribula\'s church tower, a small silhouette. Seven notches are carved into the armrest.' },
  { id: 'bone-plain', kind: 'bone', x: BONE_PLAIN.x, z: BONE_PLAIN.z, r: 4.2,
    label_zh: '🦴 調查骸骨草原', label_en: '🦴 Investigate the bone plain',
    text_zh: '🦴 迷宮塔前的巨型獸骨，肋骨拱成一排門框。頭骨眼窩裡放著一小包鹽，和驛站補給棚裡那包一模一樣——有人把往特里布拉的鹽，先放在這裡。',
    text_en: '🦴 Giant bones before the labyrinth tower, ribs arched like doorframes. In the skull\'s eye socket sits a small packet of salt, identical to the one in the waystation shed — someone leaves the Tribula salt here first.' },
];

// 發現紀錄（等價稀有魚圖鑑：id 清單持久化、首次登錄提示、零獎勵）
export const DISCOVERY_STORAGE_KEY = 'f007_discovery_v1';
export function createDiscoveryRecord(storage = null) {
  let found = [];
  try {
    const raw = storage?.getItem(DISCOVERY_STORAGE_KEY);
    if (raw) found = JSON.parse(raw).filter((id) => DISCOVERY_POINTS.some((p) => p.id === id));
  } catch { found = []; }
  return {
    record(id) {
      const isNew = !found.includes(id) && DISCOVERY_POINTS.some((p) => p.id === id);
      if (isNew) {
        found.push(id);
        try { storage?.setItem(DISCOVERY_STORAGE_KEY, JSON.stringify(found)); } catch { /* 靜默降級 */ }
      }
      return { isNew, count: found.length, total: DISCOVERY_POINTS.length };
    },
    found: () => [...found],
  };
}

let _toonMap = null;
function paper(THREE, color, opts = {}) {
  if (!_toonMap) {
    _toonMap = new THREE.DataTexture(new Uint8Array([
      77, 94, 138, 255, 171, 176, 184, 255, 255, 252, 242, 255,
    ]), 3, 1, THREE.RGBAFormat);
    _toonMap.minFilter = _toonMap.magFilter = THREE.NearestFilter;
    _toonMap.needsUpdate = true;
  }
  const m = new THREE.MeshToonMaterial({ color, gradientMap: _toonMap, ...opts });
  m.flatShading = true;
  return m;
}

export function buildWaystation(THREE, scene, { eco = false, mainHeightAt = null } = {}) {
  const group = new THREE.Group(); group.name = 'waystation'; scene.add(group);
  const dummy = new THREE.Object3D();
  const rng = mulberry(20261221);
  const pick = (arr) => arr[Math.floor(rng() * arr.length)];
  function im(geo, mat, items, { shadow = true } = {}) {
    if (!items.length) return null;
    const m = new THREE.InstancedMesh(geo, mat, items.length);
    const col = new THREE.Color();
    items.forEach((it, i) => {
      dummy.position.set(...it.p);
      dummy.rotation.order = it.order || 'XYZ'; dummy.rotation.set(it.rx || 0, it.ry || 0, it.rz || 0);
      dummy.scale.set(...(it.s || [1, 1, 1]));
      dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix);
      if (it.c !== undefined) m.setColorAt(i, col.set(it.c));
    });
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.castShadow = shadow; m.receiveShadow = true;
    group.add(m); return m;
  }
  const groundY = (x, z) => waystationHeightAt(x, z, mainHeightAt ? mainHeightAt(x, z) : null);
  const add = (geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z);
    m.castShadow = true; m.receiveShadow = true; group.add(m); return m;
  };

  // ── 地形 patch：橄欖/乾草、支路與廣場塵土，邊緣漸入主地形 ──
  {
    const { x0: X0, x1: X1, z0: Z0, z1: Z1 } = WAYSTATION_PATCH, SX = eco ? 64 : 104, SZ = eco ? 58 : 94;
    const geo = new THREE.PlaneGeometry(X1 - X0, Z1 - Z0, SX, SZ);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const C = (hex) => new THREE.Color(hex);
    const dryGrass = C(0xbdb37e), olive = C(0x8fa05e), lush = C(0x6f9152),
      earth = C(0xa3906f), dust = C(0xd6c49c), c = new THREE.Color(), outer = new THREE.Color(), tint = groundTint(THREE);
    const hash2 = (ix, iz) => { const v = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453; return v - Math.floor(v); };
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + (X0 + X1) / 2, z = pos.getZ(i) + (Z0 + Z1) / 2;
      const h = groundY(x, z) + 0.03;
      pos.setXYZ(i, x, h, z);
      const n = hash2(Math.floor(x * 0.35), Math.floor(z * 0.35));
      c.copy(olive).lerp(dryGrass, 0.35 + n * 0.55);
      c.lerp(lush, Math.max(0, Math.sin(x * 0.07 + z * 0.11)) * 0.28);
      const slope = Math.abs(groundY(x + 1.6, z) - h) + Math.abs(groundY(x, z + 1.6) - h);
      c.lerp(earth, Math.min(0.7, slope * 0.3));
      const pd = Math.min(waystationBranchInfo(x, z).d,
        Math.max(0, Math.hypot(x - 128, z + 108) - 7));
      if (pd < 4.6) c.lerp(dust, (1 - smoothstep(1.9, 4.6, pd)) * 0.62);
      c.lerp(tint(outer, x, z, h), 1 - waystationMaskAt(x, z)); // 遮罩外用平原底色，面片邊緣不留直線
      colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const terrain = new THREE.Mesh(geo, addGroundDetail(THREE, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .96 })));
    terrain.receiveShadow = true; terrain.name = 'waystation-terrain'; group.add(terrain);
  }

  // ── 支路 ribbon＋路肩（沿曲線路心貼地，彎道不另建台面）──
  {
    const P = [], idx = [], SP = [], SI = [];
    const pts = [];
    for (let i = 0; i < WAYSTATION_BRANCH.length - 1; i++) {
      const [ax, az, ay] = WAYSTATION_BRANCH[i], [bx, bz, by] = WAYSTATION_BRANCH[i + 1];
      const steps = Math.max(3, Math.round(Math.hypot(bx - ax, bz - az) / 3));
      for (let k = i === 0 ? 0 : 1; k <= steps; k++) {
        const t = k / steps;
        pts.push([lerp(ax, bx, t), lerp(ay, by, t) + .07, lerp(az, bz, t)]);
      }
    }
    pts.forEach(([x, y, z], i) => {
      const [px, , pz] = pts[Math.max(0, i - 1)], [nx, , nz] = pts[Math.min(pts.length - 1, i + 1)];
      let dx = nx - px, dz = nz - pz; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      const base = P.length / 3, w = 1.7, sw = 2.65;
      P.push(x - dz * w, y, z + dx * w, x + dz * w, y, z - dx * w);
      if (i) idx.push(base - 2, base - 1, base, base - 1, base + 1, base);
      const sBase = SP.length / 3;
      SP.push(x - dz * sw, y - .04, z + dx * sw, x + dz * sw, y - .04, z - dx * sw);
      if (i) SI.push(sBase - 2, sBase - 1, sBase, sBase - 1, sBase + 1, sBase);
    });
    for (const [verts, indices, color] of [[SP, SI, 0xc2a87e], [P, idx, 0xe0d0aa]]) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      g.setIndex(indices); g.computeVertexNormals();
      const m = new THREE.Mesh(g, paper(THREE, color, { side: THREE.DoubleSide }));
      m.receiveShadow = true; group.add(m);
    }
    // 廣場石盤（主屋南側）
    const plaza = add(new THREE.CylinderGeometry(10.5, 11, .22, 28),
      paper(THREE, 0xd9cdb2), 128, WAYSTATION.plazaY + .05, -108);
    plaza.castShadow = false;
  }

  // ── 主屋：白圓牆＋鈷藍圓頂（全區唯一藍焦點）＋門/招牌/燈籠/暖窗 ──
  {
    const { x, z } = WAYSTATION_MAIN, base = WAYSTATION.plazaY;
    const white = paper(THREE, 0xf6f1e2), cobalt = paper(THREE, 0x2456a6),
      stone = paper(THREE, 0xa89474), wood = paper(THREE, 0x6e5638);
    add(new THREE.CylinderGeometry(9.4, 10, 1.5, 24), stone, x, base + .35, z); // 石裙座嵌坡
    add(new THREE.CylinderGeometry(8.2, 8.6, 6.8, 24), white, x, base + 4.2, z);
    add(new THREE.TorusGeometry(8.35, .32, 8, 28), stone, x, base + 7.6, z).rotation.x = Math.PI / 2;
    const dome = add(new THREE.SphereGeometry(8.5, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      cobalt, x, base + 7.6, z);
    dome.scale.y = .74;
    add(new THREE.ConeGeometry(.55, 1.7, 8), paper(THREE, 0xd9b45b), x, base + 14.6, z);
    add(new THREE.SphereGeometry(.42, 10, 8), paper(THREE, 0xd9b45b), x, base + 13.9, z);
    // 南門＋陶土雨棚＋藍招牌＋雙燈籠（同 Lectio 旅店語彙）
    const door = add(new THREE.PlaneGeometry(1.9, 3.1), paper(THREE, 0x4a3826), x, base + 1.85, z + 8.62);
    door.castShadow = false;
    const awning = add(new THREE.BoxGeometry(4.6, .18, 2.2), paper(THREE, 0xb75d43), x, base + 3.75, z + 9.3);
    awning.rotation.x = .32;
    add(new THREE.BoxGeometry(3.6, .9, .18), cobalt, x, base + 4.7, z + 8.55);
    const lamps = [];
    for (const sgn of [-1, 1]) {
      add(new THREE.CylinderGeometry(.09, .11, 3, 6), wood, x + sgn * 3.1, base + 1.5, z + 10.6);
      lamps.push({ p: [x + sgn * 3.1, base + 3.15, z + 10.6] });
    }
    im(new THREE.SphereGeometry(.3, 9, 7),
      new THREE.MeshStandardMaterial({ color: 0xffe2a8, emissive: 0xffc46b, emissiveIntensity: 1.5 }),
      lamps, { shadow: false });
    // 暖窗環牆（南/東/西，北面留白給觀景林）
    const windows = [];
    for (const a of [-1.15, -0.62, 0.62, 1.15, 1.85, -1.85]) {
      windows.push({ p: [x + Math.sin(a) * 8.48, base + 4.6, z + Math.cos(a) * 8.48], ry: a, c: 0xffd9a0 });
    }
    im(new THREE.PlaneGeometry(.95, 1.5),
      new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffb84d, emissiveIntensity: .7 }),
      windows, { shadow: false });
  }

  // ── 水井／補給棚／路牌／觀景長椅（生活設施，陶土與木、不用藍）──
  {
    const wood = paper(THREE, 0x7a5c38);
    const wy = groundY(WAYSTATION_WELL.x, WAYSTATION_WELL.z);
    add(new THREE.CylinderGeometry(1.05, 1.22, .95, 10), paper(THREE, 0xa89474),
      WAYSTATION_WELL.x, wy + .48, WAYSTATION_WELL.z);
    add(new THREE.CylinderGeometry(.88, .88, .1, 10), paper(THREE, 0x3d6e7a),
      WAYSTATION_WELL.x, wy + .82, WAYSTATION_WELL.z).castShadow = false; // 井水面
    const wellRoof = add(new THREE.ConeGeometry(1.75, .9, 4), paper(THREE, 0xb75d43),
      WAYSTATION_WELL.x, wy + 2.85, WAYSTATION_WELL.z);
    wellRoof.rotation.y = Math.PI / 4;
    im(new THREE.CylinderGeometry(.08, .1, 2.1, 6), wood, [
      { p: [WAYSTATION_WELL.x - 1.05, wy + 1.5, WAYSTATION_WELL.z] },
      { p: [WAYSTATION_WELL.x + 1.05, wy + 1.5, WAYSTATION_WELL.z] }]);

    const sh = WAYSTATION_SHED, sy = groundY(sh.x, sh.z);
    const local = (ox, oy, oz) => [
      sh.x + ox * Math.cos(sh.ry) + oz * Math.sin(sh.ry), sy + oy,
      sh.z - ox * Math.sin(sh.ry) + oz * Math.cos(sh.ry)];
    const posts = [], crates = [], barrels = [];
    for (const [ox, oz] of [[-3.2, -2], [3.2, -2], [-3.2, 2], [3.2, 2]])
      posts.push({ p: local(ox, 1.6, oz) });
    im(new THREE.CylinderGeometry(.13, .16, 3.2, 6), wood, posts);
    const back = add(new THREE.BoxGeometry(7.2, 2.6, .24), paper(THREE, 0xe9dcc2), ...local(0, 1.5, -2.1));
    back.rotation.y = sh.ry;
    const roof = add(new THREE.ConeGeometry(4.9, 1.9, 4), paper(THREE, 0xb75d43), sh.x, sy + 4.1, sh.z);
    roof.rotation.y = sh.ry + Math.PI / 4; roof.scale.set(1.22, 1, .82);
    for (const [ox, oz, s] of [[-2.2, .6, 1.15], [-1, .9, .95], [-1.7, .7, .8], [2.3, .4, 1.05], [1.2, 1, .85]])
      crates.push({ p: local(ox, s / 2 + (s < .85 ? 1.05 : 0), oz), ry: sh.ry + rng() * .5, s: [s, s, s], c: pick([0xb08a5e, 0x9a7a52, 0xc2a87e]) });
    im(new THREE.BoxGeometry(1, 1, 1), paper(THREE, 0xffffff), crates);
    for (const [ox, oz] of [[2.9, 1.3], [-2.9, 1.5], [.2, .2]])
      barrels.push({ p: local(ox, .55, oz), c: pick([0x8a6a44, 0x7a5c38]) });
    im(new THREE.CylinderGeometry(.42, .48, 1.1, 9), paper(THREE, 0xffffff), barrels);
    const hay = add(new THREE.CylinderGeometry(.75, .75, 1.3, 9), paper(THREE, 0xc9a86a), ...local(.9, .75, -1.2));
    hay.rotation.z = Math.PI / 2; hay.rotation.y = sh.ry;

    const sg = WAYSTATION_SIGN, gy = groundY(sg.x, sg.z);
    add(new THREE.CylinderGeometry(.1, .13, 3.1, 6), wood, sg.x, gy + 1.55, sg.z);
    const boards = [
      { p: [sg.x + .8, gy + 2.75, sg.z], ry: .5, s: [2.5, .5, .1], c: 0xf2e8d2 },
      { p: [sg.x - .75, gy + 2.25, sg.z + .15], ry: -2.6, s: [2.3, .5, .1], c: 0xb75d43 },
      { p: [sg.x + .1, gy + 1.78, sg.z - .7], ry: 1.65, s: [2.1, .45, .1], c: 0x8fa05e },
    ];
    im(new THREE.BoxGeometry(1, 1, 1), paper(THREE, 0xffffff), boards);

    const vp = WAYSTATION_VIEWPOINT, vy = groundY(vp.x, vp.z);
    const bench = add(new THREE.BoxGeometry(2.8, .18, .85), wood, vp.x, vy + .62, vp.z);
    bench.castShadow = true;
    im(new THREE.BoxGeometry(1, 1, 1), paper(THREE, 0xa89474), [
      { p: [vp.x - 1.15, vy + .3, vp.z], s: [.4, .6, .7] },
      { p: [vp.x + 1.15, vy + .3, vp.z], s: [.4, .6, .7] },
      { p: [vp.x + 2.3, vy + .75, vp.z - .4], ry: .4, s: [.7, 1.5, .5] }, // 觀景石標
    ]);
  }

  // ── 探索標示：小金菱（調查點可見標記，骨原點同）──
  im(new THREE.OctahedronGeometry(.24),
    new THREE.MeshStandardMaterial({ color: 0xffd166, emissive: 0xd9a441, emissiveIntensity: .9 }),
    DISCOVERY_POINTS.map((p) => ({
      p: [p.x, (p.id === 'bone-plain' ? 3.4 : groundY(p.x, p.z) + 2.9), p.z],
    })), { shadow: false });

  // ── 非建築景觀取代 14 棟背景圓屋：橄欖林新月＋柏樹＋灌木草岩＋矮石牆 ──
  {
    const clearOf = (x, z) => waystationBranchInfo(x, z).d > 4.2
      && Math.hypot(x - 128, z + 118) > 12.5 && Math.hypot(x - 128, z + 108) > 12
      && Math.hypot(x - WAYSTATION_WELL.x, z - WAYSTATION_WELL.z) > 4.5
      && Math.hypot(x - WAYSTATION_SHED.x, z - WAYSTATION_SHED.z) > 7
      && Math.hypot(x - WAYSTATION_VIEWPOINT.x, z - WAYSTATION_VIEWPOINT.z) > 5;
    const scatter = (count, northOnly = false) => {
      const pts = []; let guard = count * 60;
      while (pts.length < count && guard-- > 0) {
        const a = rng() * Math.PI * 2, r = Math.sqrt(rng());
        const x = 128 + Math.cos(a) * r * 34, z = -114 + Math.sin(a) * r * 27;
        if (northOnly && z > -116) continue;
        if (clearOf(x, z)) pts.push([x, groundY(x, z), z]);
      }
      return pts;
    };
    const olives = scatter(eco ? 10 : 18, true);
    im(new THREE.CylinderGeometry(.17, .32, 1.9, 6), paper(THREE, 0x6e5638),
      olives.map(([x, y, z]) => ({ p: [x, y + .9, z], rz: (rng() - .5) * .18 })));
    im(new THREE.IcosahedronGeometry(1.45, 1), paper(THREE, 0xffffff),
      olives.map(([x, y, z]) => { const s = .9 + rng() * .75; return { p: [x, y + 2.05 * s, z], ry: rng() * 6.28, s: [s * 1.3, s * .72, s * 1.3], c: pick([0x74904e, 0x86a45c, 0x5d7f45, 0x93a75e]) }; }));
    const cypress = scatter(eco ? 5 : 9);
    im(new THREE.ConeGeometry(.65, 4.8, 7), paper(THREE, 0x3f6142),
      cypress.map(([x, y, z]) => ({ p: [x, y + 2.4, z], s: [1, .85 + rng() * .5, 1] })));
    const shrubs = scatter(eco ? 30 : 60);
    im(new THREE.IcosahedronGeometry(.8, 1), paper(THREE, 0xffffff),
      shrubs.map(([x, y, z]) => { const s = .6 + rng() * .9; return { p: [x, y + .4 * s, z], ry: rng() * 6.28, s: [s * 1.25, s * .7, s * 1.25], c: pick([0x86a45c, 0xa4a75e, 0x74904e]) }; }));
    const grass = scatter(eco ? 50 : 100);
    im(new THREE.ConeGeometry(.4, .8, 5), paper(THREE, 0xffffff),
      grass.map(([x, y, z]) => { const s = .8 + rng(); return { p: [x, y + .32 * s, z], ry: rng() * 6.28, rz: (rng() - .5) * .3, s: [s, s, s], c: pick([0xbdb37e, 0xa4bd72, 0xc9bd8a]) }; }),
      { shadow: false });
    const rocks = scatter(eco ? 10 : 18);
    im(new THREE.DodecahedronGeometry(.62, 0), paper(THREE, 0xffffff),
      rocks.map(([x, y, z]) => { const s = .6 + rng() * 1.1; return { p: [x, y + .25 * s, z], ry: rng() * 6.28, s: [s, s * .75, s], c: pick([0xa89474, 0x968a74, 0xb5a582]) }; }));
    // 北側矮石牆弧（原新月屋帶位置，改景觀邊界、不擋觀景小徑）
    const wallSegs = [];
    for (let i = 0; i < 16; i++) {
      const a = Math.PI * (0.12 + i / 15 * 0.76);
      if (Math.abs(a - Math.PI / 2) < .14) continue; // 觀景點缺口
      const x = 128 + Math.cos(a) * 27, z = -118 - Math.sin(a) * 22;
      wallSegs.push({ p: [x, groundY(x, z) + .45, z], ry: -a + Math.PI / 2, s: [3.4, .9, .7], c: pick([0xa89474, 0xb5a582, 0x968a74]) });
    }
    im(new THREE.BoxGeometry(1, 1, 1), paper(THREE, 0xffffff), wallSegs);
    // 支路燈籠＋路緣護石
    const lamps = [], lampPosts = [], edgeStones = []; // 燈籠柱先收集、迴圈後一次合批
    for (let i = 2; i < WAYSTATION_BRANCH.length - 1; i += 3) {
      const [x, z, y] = WAYSTATION_BRANCH[i];
      lamps.push({ p: [x + 2.6, y + 2.2, z + 1.2] });
      lampPosts.push({ p: [x + 2.6, y + 1.1, z + 1.2] });
        // 柱身不在迴圈內建 mesh，迴圈後與燈球各一次 im 合批（視覺同原逐根）
    }
    im(new THREE.CylinderGeometry(.07, .09, 2.2, 6), paper(THREE, 0x4a3b2c), lampPosts); im(new THREE.SphereGeometry(.27, 9, 7),
      new THREE.MeshStandardMaterial({ color: 0xffe2a8, emissive: 0xffc46b, emissiveIntensity: 1.5 }),
      lamps, { shadow: false });
    for (let i = 0; i < WAYSTATION_BRANCH.length - 1; i++) {
      const [ax, az, ay] = WAYSTATION_BRANCH[i], [bx, bz, by] = WAYSTATION_BRANCH[i + 1];
      const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
      for (let d = 2.2; d < len; d += 3.1) {
        const t = d / len, x = lerp(ax, bx, t), z = lerp(az, bz, t), y = lerp(ay, by, t);
        for (const s of [-1, 1]) {
          const ex = x - dz / len * 2.3 * s, ez = z + dx / len * 2.3 * s;
          edgeStones.push({ p: [ex, groundY(ex, ez) + .2, ez], ry: rng() * 6.28, s: [.55 + rng() * .4, .5, .55 + rng() * .4], c: pick([0xa89474, 0x968a74, 0xb5a582]) });
        }
      }
    }
    im(new THREE.DodecahedronGeometry(.6, 0), paper(THREE, 0xffffff), edgeStones);
  }
  return { group };
}
