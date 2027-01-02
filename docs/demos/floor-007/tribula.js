// tribula.js — Tribula 特里布拉村（第七層西北，非安全區村落）
// 定位：險地前哨。無傳送門、無賭場、無市集大攤；核心是五處傳聞紀錄，
// 集滿解鎖確定收入 +200（每處 40、只領一次），不改抗火/Boss 數值、不做 PvP。
// 教堂為全村最高建築（鐘塔剪影）；村口警告牌「非安全區」；村後墓園與
// 廢屋是傳聞落點。步行由主城西北外環沿之字山路抵達（非安全區的代價是路程）。
// 規模：民宅 14 棟＋教堂 1＋廢屋 1＝16 棟（草案 12–18 棟內；14 棟民宅讓
// 主巷兩側有密度、邊緣仍留白，不排格、不全藍頂：平頂/陶土坡頂/乾草頂混，
// 鈷藍只給教堂尖塔與少量窗板，60 暖白牆/30 石與橄欖/10 陶土與鈷藍）。
// 共用庫核查：docs/shared/models 有 landmark_monument_of_life_chapel
// （95,322 tris、2,142 KB、CC BY-SA 4.0）與湖畔小屋（141,644 tris），
// 皆為展示級 PBR，單件即吃掉手機 tris 預算大半，且禮拜堂是安全區聖堂
// 造型、與非安全區村教堂敘事不合；creature-library ACL 無教堂/村屋
// （生物庫）。故沿用本層程序化 paper() 等價實作（同 second-city.js），
// instanced 合批、calls 增量小。碰撞為座標式 OBB（index 讀 TRIBULA_COLLIDERS）。

import { addGroundDetail } from './ground-detail.js';
import { curveRoad } from './road-curve.js'; // 曲線路心單一實作（單向依賴，無循環）

export const TRIBULA = { name: 'Tribula', name_zh: '特里布拉', center: [-107, -98], rx: 29, rz: 23.5 };
// 之字山路：主城西北外環 → 村口。折返彎圓弧化、路段帶緩彎，全程曲線；
// 折返上山再緩降入村，坡度皆 <11%。控制點為骨架，路心為密取樣曲線。
export const TRIBULA_PATH_CONTROL = [
  [-58, -70, 0], [-76, -78, 1.6], [-64, -94, 2.6], [-84, -101, 1.2], [-91, -98, 0.4],
];
export const TRIBULA_PATH = curveRoad(TRIBULA_PATH_CONTROL, { radius: 9, bow: 1.8 });
export const TRIBULA_GATE = { x: -91, z: -98 };       // 村口（警告牌旁）
export const TRIBULA_CHURCH = { x: -121, z: -106, ry: 0.62, towerH: 15.5 }; // 全村最高
export const TRIBULA_RUIN = { x: -125, z: -92, ry: 0.4 };
export const TRIBULA_GRAVEYARD = { x: -128, z: -108 };
export const TRIBULA_WELL = { x: -106, z: -99 };
// 主巷：村口 → 井邊小廣場 → 教堂前；環路繞村一圈接回主巷（無斷頭）
export const TRIBULA_LANE = [[-91, -98], [-99, -99.5], [-106, -100.5], [-113, -103], [-117.5, -104.5]];
export const TRIBULA_RING = Array.from({ length: 28 }, (_, i) => {
  const a = i / 28 * Math.PI * 2;
  return [TRIBULA.center[0] + Math.cos(a) * 26, TRIBULA.center[1] + Math.sin(a) * 21.5]; // 環路走屋群外圈，不穿屋
});

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smoothstep = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
function mulberry(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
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
export const tribulaPathInfo = (x, z) => polyInfo(x, z, TRIBULA_PATH);
export const tribulaLaneInfo = (x, z) => Math.min(
  polyInfo(x, z, TRIBULA_LANE).d,
  polyInfo(x, z, [...TRIBULA_RING, TRIBULA_RING[0]]).d);
const ellipseE = (x, z) => Math.hypot((x - TRIBULA.center[0]) / TRIBULA.rx, (z - TRIBULA.center[1]) / TRIBULA.rz);

// 村基緩丘：村口 y0.4 → 教堂台 y2.4（西北高、東南低），主巷/環路壓平
function villageBase(x, z) {
  const rise = clamp01(((-(x + 91)) * 0.62 + (-(z + 98)) * 0.38) / 34);
  let h = 0.35 + rise * 2.1 + Math.sin(x * 0.21 + z * 0.13) * 0.14;
  const laneD = tribulaLaneInfo(x, z);
  if (laneD < 6) h = lerp(h, 0.4 + rise * 1.9, 1 - smoothstep(2.4, 6, laneD));
  return h;
}
// 高度單一真相源：村內/路廊用村基與路面，邊緣漸入主地形（mainH 由 index 傳入）
// 本區面片範圍與漸入權重（world-height.js 合成用；權重 0 處完全等於底層地形）
export const TRIBULA_PATCH = { x0: -148, x1: -48, z0: -132, z1: -58 };
const PATH_BOX = [...TRIBULA_PATH.map(([x, z]) => [x, z, 13]), ...[-1, 1].map((k) => [TRIBULA.center[0] + k * TRIBULA.rx * 1.28, TRIBULA.center[1] + k * TRIBULA.rz * 1.28, 0])]
  .reduce((b, [x, z, m]) => [Math.min(b[0], x - m), Math.max(b[1], x + m), Math.min(b[2], z - m), Math.max(b[3], z + m)], [1e9, -1e9, 1e9, -1e9]);
export function tribulaMaskAt(x, z) {
  if (x < PATH_BOX[0] || x > PATH_BOX[1] || z < PATH_BOX[2] || z > PATH_BOX[3]) return 0; // 框外權重必為 0，不必逐段量路（建地形時占大宗）
  return Math.max(1 - smoothstep(0.92, 1.28, ellipseE(x, z)), 1 - smoothstep(6, 13, tribulaPathInfo(x, z).d));
}
export function tribulaHeightAt(x, z, mainH = null) {
  const path = tribulaPathInfo(x, z);
  let h = villageBase(x, z);
  if (path.d < 10) h = lerp(h, path.y, 1 - smoothstep(3.0, 10, path.d));
  if (mainH === null) return h;
  return lerp(mainH, h, tribulaMaskAt(x, z));
}
export function inTribulaWalkable(x, z) {
  return ellipseE(x, z) < 1.02 || tribulaPathInfo(x, z).d < 9;
}

// ── 14 棟民宅：主巷兩側密、環路外緣疏，朝向面巷、大小高低錯落 ──
// [x, z, w, d, h, ry, roof]  roof: flat 平頂 / hip 陶土坡頂 / straw 乾草頂
const HOUSE_PLAN = [
  [-96, -112, 6.4, 5.2, 4.6, 0.08, 'hip'], [-106, -113.2, 7.2, 5.6, 5.4, -0.05, 'flat'],
  [-114, -112, 5.8, 5.0, 4.2, 0.14, 'straw'], [-97, -84, 6.8, 5.4, 5.0, -0.1, 'flat'],
  [-107, -82, 6.0, 5.0, 4.4, 0.06, 'hip'], [-116, -85, 7.4, 5.8, 5.8, -0.16, 'hip'],
  [-92.5, -108, 5.6, 4.8, 4.0, 0.5, 'straw'], [-93, -89, 6.2, 5.0, 4.8, -0.42, 'flat'],
  [-118, -111, 5.6, 4.6, 4.6, 0.3, 'hip'], [-102, -92, 5.4, 4.6, 3.9, -0.2, 'straw'],
  [-112, -93, 6.0, 5.0, 4.7, 0.12, 'flat'], [-100, -106.5, 5.8, 4.8, 4.3, 0.22, 'hip'],
  [-111, -108.5, 6.4, 5.2, 5.1, -0.08, 'straw'], [-118, -88, 5.6, 4.8, 4.1, 0.36, 'hip'],
];
export const TRIBULA_HOUSES = HOUSE_PLAN.map(([x, z, w, d, h, ry, roof], i) => ({
  x, z, w, d, h, ry, roof, y: villageBase(x, z), tint: (i * 0.37) % 1,
}));
export const TRIBULA_COLLIDERS = [
  ...TRIBULA_HOUSES.map((b) => ({ x: b.x, z: b.z, hw: b.w / 2 + .35, hd: b.d / 2 + .35, ry: b.ry })),
  { x: TRIBULA_CHURCH.x, z: TRIBULA_CHURCH.z, hw: 4.4, hd: 3.4, ry: TRIBULA_CHURCH.ry },
  { x: TRIBULA_CHURCH.x - 3.4, z: TRIBULA_CHURCH.z - 2.6, hw: 1.7, hd: 1.7, ry: TRIBULA_CHURCH.ry },
  { x: TRIBULA_RUIN.x, z: TRIBULA_RUIN.z, hw: 3.2, hd: 2.6, ry: TRIBULA_RUIN.ry },
  { x: TRIBULA_WELL.x, z: TRIBULA_WELL.z, hw: 1.1, hd: 1.1, ry: 0 },
];
export const BLACK_CLOAK_TRAVELLER = Object.freeze({ x: -85, z: -124 }); // 佈告欄傳聞的本人
// 傳聞事件點（純敘事）：index 讀此表掛互動，文案雙語、無獎勵無數值
export const TRIBULA_RUMOURS = [
  { id: 'gate-sign', x: -89.2, z: -95.4, r: 3.6,
    label_zh: '⚠️ 讀村口警告牌', label_en: '⚠️ Read the village warning sign',
    text_zh: '⚠️ 警告牌：「特里布拉——非安全區。此處無防犯罪守則，夜裡聽見鐘聲，不要回頭。」牌角有人用炭筆補了一行小字：「鐘早就壞了。」',
    text_en: '⚠️ The sign reads: "Tribula — not a safe zone. No anti-criminal code here. If you hear the bell at night, do not turn around." Someone added in charcoal: "The bell broke long ago."' },
  { id: 'rumour-board', x: -94, z: -93.2, r: 3.6,
    label_zh: '📌 看傳聞佈告欄', label_en: '📌 Read the rumour board',
    text_zh: '📌 佈告欄只剩三張紙：「披黑斗篷的旅人上週來過，買了鹽就走。」「教堂的鐘半夜自己響，數到七下就停。」「廢屋的門，推不開就別推第二次。」三張紙的筆跡一模一樣。',
    text_en: '📌 Three notes remain: "A black-cloaked traveller came last week, bought salt and left." "The church bell rings by itself at night, seven times, then stops." "The ruin door — if it will not open, do not push twice." All three are in the same handwriting.' },
  { id: 'church', x: -117.5, z: -104.5, r: 4.2,
    label_zh: '⛪ 推教堂的門', label_en: '⛪ Push the church door',
    text_zh: '⛪ 門軸很澀，只開了一條縫。裡面有蠟燭味，和一排擦得很亮的長椅——非安全區的村子，教堂卻是全村最乾淨的地方。鐘塔上沒有鐘，只有繩子垂著，繩尾打了七個結。',
    text_en: '⛪ The door opens a crack. Candle wax, and pews polished bright — in a village outside the safe zone, the church is the cleanest place of all. The tower holds no bell, only a rope with seven knots.' },
  { id: 'graveyard', x: -126, z: -106, r: 4.2,
    label_zh: '🪦 看村後墓園', label_en: '🪦 Look over the graveyard',
    text_zh: '🪦 八塊墓碑，七塊刻著名字，第八塊是新的，什麼都沒刻，土還是鬆的。碑前放著一小包鹽，和佈告欄說的一樣。',
    text_en: '🪦 Eight stones. Seven bear names; the eighth is new, blank, the soil still loose. A small packet of salt rests before it — just like the board said.' },
  { id: 'ruin', x: -121.5, z: -91, r: 4.2,
    label_zh: '🏚️ 探廢屋門口', label_en: '🏚️ Peer into the ruined house',
    text_zh: '🏚️ 屋頂塌了一半，門卻完好，門環上掛著一把沒有鏽的鎖。你想起佈告欄的話，沒有推第二次。屋裡傳來很輕的、像是有人翻身的聲音——也可能只是風。',
    text_en: '🏚️ Half the roof has fallen, yet the door is intact, its lock free of rust. You remember the board and do not push twice. Inside, something shifts softly — or it is only the wind.' },
];

// paper() 材質工廠（與 second-city.js 同規格：3 階 toon、陰影面偏冷、flat shading）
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

export function buildTribula(THREE, scene, { eco = false, mainHeightAt = null } = {}) {
  const group = new THREE.Group(); group.name = 'tribula'; scene.add(group);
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
  const local = (b, ox, oy, oz) => [
    b.x + ox * Math.cos(b.ry) + oz * Math.sin(b.ry), b.y + oy,
    b.z - ox * Math.sin(b.ry) + oz * Math.cos(b.ry)];
  const groundY = (x, z) => tribulaHeightAt(x, z, mainHeightAt ? mainHeightAt(x, z) : null);

  // ── 村基＋山路地形 patch：乾草/橄欖色、坡面岩土、路緣塵土 ──
  {
    const { x0: X0, x1: X1, z0: Z0, z1: Z1 } = TRIBULA_PATCH, SX = eco ? 84 : 132, SZ = eco ? 62 : 98;
    const geo = new THREE.PlaneGeometry(X1 - X0, Z1 - Z0, SX, SZ);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const C = (hex) => new THREE.Color(hex);
    const dryGrass = C(0xbdb37e), olive = C(0x8fa05e), lush = C(0x6f9152),
      earth = C(0xa3906f), rock = C(0x968a74), dust = C(0xd6c49c), c = new THREE.Color();
    const hash2 = (ix, iz) => { const v = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453; return v - Math.floor(v); };
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + (X0 + X1) / 2, z = pos.getZ(i) + (Z0 + Z1) / 2;
      const h = groundY(x, z) + 0.03;
      pos.setXYZ(i, x, h, z);
      const n = hash2(Math.floor(x * 0.35), Math.floor(z * 0.35));
      c.copy(olive).lerp(dryGrass, 0.35 + n * 0.55);
      c.lerp(lush, Math.max(0, Math.sin(x * 0.07 + z * 0.11)) * 0.28);
      const slope = Math.abs(groundY(x + 1.6, z) - h) + Math.abs(groundY(x, z + 1.6) - h);
      c.lerp(earth, Math.min(0.75, slope * 0.32));
      c.lerp(rock, Math.min(0.8, Math.max(0, slope - 1.1) * 0.5));
      const pd = Math.min(tribulaPathInfo(x, z).d, tribulaLaneInfo(x, z));
      if (pd < 4.6) c.lerp(dust, (1 - smoothstep(1.9, 4.6, pd)) * 0.62);
      colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const terrain = new THREE.Mesh(geo, addGroundDetail(THREE, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .96 })));
    terrain.receiveShadow = true; terrain.name = 'tribula-terrain'; group.add(terrain);
  }

  // ── 路面 ribbon：之字山路＋主巷＋環路（路肩土色過渡）──
  {
    const P = [], idx = [], SP = [], SI = [];
    const ribbon = (pts, width) => {
      let prev = -1, sPrev = -1;
      const sw = width + 1.9;
      pts.forEach(([x, y, z], i) => {
        const [px, , pz] = pts[Math.max(0, i - 1)], [nx, , nz] = pts[Math.min(pts.length - 1, i + 1)];
        let dx = nx - px, dz = nz - pz; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
        const base = P.length / 3;
        P.push(x - dz * width / 2, y, z + dx * width / 2, x + dz * width / 2, y, z - dx * width / 2);
        if (prev >= 0) idx.push(prev, prev + 1, base, prev + 1, base + 1, base);
        prev = base;
        const sBase = SP.length / 3;
        SP.push(x - dz * sw / 2, y - .035, z + dx * sw / 2, x + dz * sw / 2, y - .035, z - dx * sw / 2);
        if (sPrev >= 0) SI.push(sPrev, sPrev + 1, sBase, sPrev + 1, sBase + 1, sBase);
        sPrev = sBase;
      });
    };
    // 山路沿曲線路心取樣貼地（彎道不做平台）
    const pathPts = [];
    for (let i = 0; i < TRIBULA_PATH.length - 1; i++) {
      const [ax, az, ay] = TRIBULA_PATH[i], [bx, bz, by] = TRIBULA_PATH[i + 1];
      const steps = Math.max(3, Math.round(Math.hypot(bx - ax, bz - az) / 3.4));
      for (let k = i === 0 ? 0 : 1; k <= steps; k++) {
        const t = k / steps, x = lerp(ax, bx, t), z = lerp(az, bz, t);
        pathPts.push([x, lerp(ay, by, t) + .07, z]);
      }
    }
    ribbon(pathPts, 3.6);
    ribbon(TRIBULA_LANE.map(([x, z]) => [x, groundY(x, z) + .07, z]), 3.4);
    ribbon([...TRIBULA_RING, TRIBULA_RING[0]].map(([x, z]) => [x, groundY(x, z) + .06, z]), 2.6);
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    rg.setIndex(idx); rg.computeVertexNormals();
    const roads = new THREE.Mesh(rg, paper(THREE, 0xe0d0aa, { side: THREE.DoubleSide }));
    roads.receiveShadow = true; group.add(roads);
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(SP, 3));
    sg.setIndex(SI); sg.computeVertexNormals();
    const shoulders = new THREE.Mesh(sg, paper(THREE, 0xc2a87e, { side: THREE.DoubleSide }));
    shoulders.receiveShadow = true; group.add(shoulders);
  }

  // ── 民宅＋教堂＋廢屋：instanced 牆/頂/門窗 ──
  {
    const walls = [], plinths = [], slabs = [], hips = [], doors = [], windows = [], shutters = [];
    const wallTints = [0xf3ead8, 0xefe3cc, 0xe9dcc2, 0xf6f1e2, 0xe6d7ba];
    for (const b of TRIBULA_HOUSES) {
      walls.push({ p: [b.x, b.y + b.h / 2 - .3, b.z], ry: b.ry, s: [b.w, b.h + .6, b.d], c: wallTints[Math.floor(b.tint * wallTints.length)] });
      plinths.push({ p: [b.x, b.y + .18, b.z], ry: b.ry, s: [b.w + .5, .75, b.d + .5], c: 0xa89474 });
      if (b.roof === 'flat') slabs.push({ p: [b.x, b.y + b.h + .14, b.z], ry: b.ry, s: [b.w + .55, .3, b.d + .55], c: 0xcbb98f });
      else hips.push({ p: [b.x, b.y + b.h + .85, b.z], ry: b.ry + Math.PI / 4, s: [b.w * .78, 1.7, b.d * .78], c: b.roof === 'straw' ? 0xc9a86a : 0xb75d43 });
      doors.push({ p: local(b, (b.tint - .5) * b.w * .4, 1.05, b.d / 2 + .04), ry: b.ry, c: pick([0x6e5638, 0x2456a6, 0x7a4a34]) });
      for (const ox of [-b.w * .28, b.w * .28]) {
        windows.push({ p: local(b, ox, b.h * .58, b.d / 2 + .04), ry: b.ry, c: 0xffe2a8 });
        shutters.push({ p: local(b, ox - .48, b.h * .58, b.d / 2 + .03), ry: b.ry, c: pick([0x5d7f45, 0x2456a6, 0xb75d43]) });
      }
    }
    im(new THREE.BoxGeometry(1, 1, 1), paper(THREE, 0xffffff), [...walls, ...plinths, ...slabs]);
    im(new THREE.ConeGeometry(.72, 1, 4), paper(THREE, 0xffffff), hips);
    im(new THREE.PlaneGeometry(1.0, 2.1), paper(THREE, 0xffffff), doors, { shadow: false });
    im(new THREE.PlaneGeometry(.62, .85),
      new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffb84d, emissiveIntensity: .55 }), windows, { shadow: false });
    im(new THREE.PlaneGeometry(.3, .85), paper(THREE, 0xffffff), shutters, { shadow: false });
  }
  // 教堂：石砌 nave＋鐘塔（全村最高）＋鈷藍尖塔＋拱窗
  {
    const ch = TRIBULA_CHURCH, cy = villageBase(ch.x, ch.z);
    const stone = paper(THREE, 0xd9d2bd), white = paper(THREE, 0xf3ead8), cobalt = paper(THREE, 0x2456a6);
    const nave = new THREE.Mesh(new THREE.BoxGeometry(8.6, 5.6, 6.4), white);
    nave.position.set(ch.x, cy + 2.8, ch.z); nave.rotation.y = ch.ry; nave.castShadow = true; group.add(nave);
    const naveRoof = new THREE.Mesh(new THREE.ConeGeometry(4.6, 2.6, 4), paper(THREE, 0x8d968c));
    naveRoof.position.set(ch.x, cy + 6.9, ch.z); naveRoof.rotation.y = ch.ry + Math.PI / 4;
    naveRoof.scale.set(1.25, 1, .95); naveRoof.castShadow = true; group.add(naveRoof);
    const tx = ch.x - 3.4, tz = ch.z - 2.6;
    const tower = new THREE.Mesh(new THREE.BoxGeometry(3.1, ch.towerH, 3.1), stone);
    tower.position.set(tx, cy + ch.towerH / 2, tz); tower.rotation.y = ch.ry; tower.castShadow = true; group.add(tower);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(2.5, 4.6, 4), cobalt);
    spire.position.set(tx, cy + ch.towerH + 2.3, tz); spire.rotation.y = ch.ry + Math.PI / 4;
    spire.castShadow = true; group.add(spire);
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(.14, 1.5, .14), paper(THREE, 0xd9b45b));
    crossV.position.set(tx, cy + ch.towerH + 5.2, tz); group.add(crossV);
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(.85, .14, .14), paper(THREE, 0xd9b45b));
    crossH.position.set(tx, cy + ch.towerH + 5.35, tz); group.add(crossH);
    // 鐘室開口（暗面）＋拱窗（夜裡透暖光）
    const belfry = [], archWin = [];
    for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      belfry.push({ p: [tx + Math.sin(a + ch.ry) * 1.58, cy + ch.towerH - 2.2, tz + Math.cos(a + ch.ry) * 1.58], ry: a + ch.ry, c: 0x2c3038 });
    }
    for (const ox of [-2.6, 0, 2.6]) archWin.push({ p: local({ x: ch.x, z: ch.z, y: cy, ry: ch.ry }, ox, 3.1, 3.24), ry: ch.ry, c: 0xffd9a0 });
    im(new THREE.PlaneGeometry(1.15, 2.3), paper(THREE, 0xffffff), belfry, { shadow: false });
    im(new THREE.PlaneGeometry(.8, 2.2),
      new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffb84d, emissiveIntensity: .8 }), archWin, { shadow: false });
    const door = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2.9), paper(THREE, 0x4a3826));
    const dp = local({ x: ch.x, z: ch.z, y: cy, ry: ch.ry }, 3.2, 1.45, 3.24);
    door.position.set(...dp); door.rotation.y = ch.ry; group.add(door);
  }
  // 廢屋：半塌屋頂＋完好門（傳聞落點）＋墓園石碑/枯樹/矮籬
  {
    const r = TRIBULA_RUIN, ry0 = villageBase(r.x, r.z);
    const walls = [
      { p: [r.x, ry0 + 1.9, r.z], ry: r.ry, s: [6.2, 4.4, 5.0], c: 0xe2d6bc },
      { p: [r.x + 1.8, ry0 + 4.6, r.z - .6], ry: r.ry + .5, rz: .42, s: [4.6, .28, 3.4], c: 0x9a7a52 },
      { p: [r.x - 2.4, ry0 + 4.35, r.z + .8], ry: r.ry, s: [2.6, .3, 5.4], c: 0xb75d43 },
    ];
    im(new THREE.BoxGeometry(1, 1, 1), paper(THREE, 0xffffff), walls);
    const door = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 2.2), paper(THREE, 0x3a2c1e));
    const dp = local({ x: r.x, z: r.z, y: ry0, ry: r.ry }, .6, 1.1, 2.54);
    door.position.set(...dp); door.rotation.y = r.ry; group.add(door);
    const stones = [], gy = TRIBULA_GRAVEYARD;
    for (let i = 0; i < 8; i++) {
      const x = gy.x + (i % 4) * 1.9 - 2.8, z = gy.z + Math.floor(i / 4) * 2.6 - 1.3;
      stones.push({ p: [x, groundY(x, z) + .55, z], ry: .5 + (rng() - .5) * .3, rz: (rng() - .5) * .14,
        s: [.85, 1.15 + rng() * .4, .22], c: i === 7 ? 0xd9d2bd : 0xa8a294 });
    }
    im(new THREE.BoxGeometry(1, 1, 1), paper(THREE, 0xffffff), stones);
    // 枯樹：斜幹＋兩枝（夜間剪影）
    const deadMat = paper(THREE, 0x4a3b2c);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.16, .34, 4.6, 6), deadMat);
    trunk.position.set(gy.x + 3.4, groundY(gy.x + 3.4, gy.z - 2) + 2.1, gy.z - 2);
    trunk.rotation.z = .16; trunk.castShadow = true; group.add(trunk);
    for (const [rz, len, oy] of [[.9, 2.6, 3.6], [-1.1, 2.1, 4.1]]) {
      const branch = new THREE.Mesh(new THREE.CylinderGeometry(.05, .13, len, 5), deadMat);
      branch.position.set(gy.x + 3.4 + Math.sin(rz) * len * .4, groundY(gy.x + 3.4, gy.z - 2) + oy, gy.z - 2);
      branch.rotation.z = rz; group.add(branch);
    }
  }

  // ── 村口警告牌＋傳聞佈告欄＋井＋燈籠（夜間氛圍：暖光點綴、不加真光源）──
  {
    const posts = [], boards = [], lamps = [], lampPosts = []; // 燈籠柱先收集、迴圈後一次合批
    const sign = (x, z, ry, w = 2.2) => {
      const y = groundY(x, z);
      posts.push({ p: [x - Math.cos(ry) * w * .38, y + 1.15, z + Math.sin(ry) * w * .38], s: [1, 1, 1] });
      posts.push({ p: [x + Math.cos(ry) * w * .38, y + 1.15, z - Math.sin(ry) * w * .38], s: [1, 1, 1] });
      boards.push({ p: [x, y + 1.95, z], ry, s: [w, .95, .1], c: 0xf2e8d2 });
      boards.push({ p: [x, y + 2.5, z], ry, s: [w + .25, .14, .34], c: 0xb75d43 });
    };
    sign(-89.2, -95.4, -0.7, 2.5);          // 村口警告牌（面東南來路）
    sign(-94, -93.2, -0.35, 2.9);          // 傳聞佈告欄
    im(new THREE.CylinderGeometry(.09, .11, 2.3, 6), paper(THREE, 0x7a5c38), posts);
    im(new THREE.BoxGeometry(1, 1, 1), paper(THREE, 0xffffff), boards);
    // 井：石圈＋雙柱＋小頂
    const wy = groundY(TRIBULA_WELL.x, TRIBULA_WELL.z);
    const wellRing = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.2, .95, 10), paper(THREE, 0xa89474));
    wellRing.position.set(TRIBULA_WELL.x, wy + .48, TRIBULA_WELL.z); wellRing.castShadow = true; group.add(wellRing);
    const wellRoof = new THREE.Mesh(new THREE.ConeGeometry(1.7, .9, 4), paper(THREE, 0xb75d43));
    wellRoof.position.set(TRIBULA_WELL.x, wy + 2.85, TRIBULA_WELL.z); wellRoof.rotation.y = Math.PI / 4; group.add(wellRoof);
    im(new THREE.CylinderGeometry(.08, .1, 2.1, 6), paper(THREE, 0x7a5c38), [
      { p: [TRIBULA_WELL.x - 1.05, wy + 1.5, TRIBULA_WELL.z] }, { p: [TRIBULA_WELL.x + 1.05, wy + 1.5, TRIBULA_WELL.z] }]);
    // 燈籠柱：主巷＋環路節點，夜裡是村子的暖點
    const lampPts = [[-91, -96.2], [-99, -97.8], [-106, -98.6], [-113, -101.4], [-95, -110], [-119, -96], [-104, -85.5]];
    for (const [x, z] of lampPts) {
      const y = groundY(x, z);
      lampPosts.push({ p: [x, y + 1.15, z] });
      lamps.push({ p: [x, y + 2.35, z] });
      // 柱身不在迴圈內建 mesh，迴圈後與燈球各一次 im 合批（視覺同原逐根）
    }
    im(new THREE.CylinderGeometry(.07, .09, 2.3, 6), paper(THREE, 0x4a3b2c), lampPosts); im(new THREE.SphereGeometry(.3, 9, 7),
      new THREE.MeshStandardMaterial({ color: 0xffe2a8, emissive: 0xffc46b, emissiveIntensity: 1.5 }), lamps, { shadow: false });
  }

  // ── 植被 scatter：橄欖/柏樹/灌木/乾草，避巷避屋、中心密邊緣疏 ──
  {
    const clearOf = (x, z) => tribulaLaneInfo(x, z) > 3.4 && tribulaPathInfo(x, z).d > 3.6
      && !TRIBULA_HOUSES.some((b) => Math.hypot(x - b.x, z - b.z) < 6.4)
      && Math.hypot(x - TRIBULA_CHURCH.x, z - TRIBULA_CHURCH.z) > 8
      && Math.hypot(x - TRIBULA_GRAVEYARD.x, z - TRIBULA_GRAVEYARD.z) > 5;
    const scatter = (count) => {
      const pts = []; let guard = count * 50;
      while (pts.length < count && guard-- > 0) {
        const a = rng() * Math.PI * 2, r = Math.sqrt(rng());
        const x = TRIBULA.center[0] + Math.cos(a) * r * 34, z = TRIBULA.center[1] + Math.sin(a) * r * 27;
        if (clearOf(x, z)) pts.push([x, groundY(x, z), z]);
      }
      return pts;
    };
    const treePts = scatter(eco ? 14 : 26);
    im(new THREE.CylinderGeometry(.16, .3, 1.8, 6), paper(THREE, 0x6e5638),
      treePts.map(([x, y, z]) => ({ p: [x, y + .85, z], rz: (rng() - .5) * .16 })));
    im(new THREE.IcosahedronGeometry(1.35, 1), paper(THREE, 0xffffff),
      treePts.map(([x, y, z]) => { const s = .85 + rng() * .7; return { p: [x, y + 1.9 * s, z], ry: rng() * 6.28, s: [s * 1.25, s * .72, s * 1.25], c: pick([0x74904e, 0x86a45c, 0x5d7f45, 0x93a75e]) }; }));
    const cypress = scatter(eco ? 6 : 11);
    im(new THREE.ConeGeometry(.62, 4.6, 7), paper(THREE, 0x3f6142),
      cypress.map(([x, y, z]) => ({ p: [x, y + 2.3, z], s: [1, .85 + rng() * .5, 1] })));
    const shrubs = scatter(eco ? 36 : 72);
    im(new THREE.IcosahedronGeometry(.8, 1), paper(THREE, 0xffffff),
      shrubs.map(([x, y, z]) => { const s = .6 + rng() * .9; return { p: [x, y + .4 * s, z], ry: rng() * 6.28, s: [s * 1.25, s * .7, s * 1.25], c: pick([0x86a45c, 0xa4a75e, 0x74904e]) }; }));
    const grass = scatter(eco ? 60 : 120);
    im(new THREE.ConeGeometry(.4, .8, 5), paper(THREE, 0xffffff),
      grass.map(([x, y, z]) => { const s = .8 + rng(); return { p: [x, y + .32 * s, z], ry: rng() * 6.28, rz: (rng() - .5) * .3, s: [s, s, s], c: pick([0xbdb37e, 0xa4bd72, 0xc9bd8a]) }; }),
      { shadow: false });
    // 路緣護石：之字山路外側緣石（擋土/護欄感，不擋路心）
    const edgeStones = [];
    for (let i = 0; i < TRIBULA_PATH.length - 1; i++) {
      const [ax, az, ay] = TRIBULA_PATH[i], [bx, bz, by] = TRIBULA_PATH[i + 1];
      const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
      for (let d = 2.5; d < len; d += 3.1) {
        const t = d / len, x = lerp(ax, bx, t), z = lerp(az, bz, t), y = lerp(ay, by, t);
        for (const s of [-1, 1]) {
          const ex = x - dz / len * 2.35 * s, ez = z + dx / len * 2.35 * s;
          edgeStones.push({ p: [ex, groundY(ex, ez) + .22, ez], ry: rng() * 6.28, s: [.55 + rng() * .4, .5, .55 + rng() * .4], c: pick([0xa89474, 0x968a74, 0xb5a582]) });
        }
      }
    }
    im(new THREE.DodecahedronGeometry(.62, 0), paper(THREE, 0xffffff), edgeStones);
  }
  // ── 爬藤：每屋兩叢貼牆、一盆門邊草藥；植物是這個村的識別 ──
  im(new THREE.IcosahedronGeometry(1, 0), paper(THREE, 0xffffff), TRIBULA_HOUSES.flatMap((b, i) => { const s = i % 2 ? 1 : -1, green = [0x68785a, 0x75835f, 0x5c6c50][i % 3]; return [
    { p: local(b, s * b.w * .46, b.h * .42, b.d * .5), ry: b.ry, s: [.75, b.h * .4, .3], c: green }, { p: local(b, s * b.w * .36, b.h * .68, b.d * .5), ry: b.ry + .3, s: [1.05, .6, .26], c: green }, { p: local(b, -s * b.w * .36, .4, b.d * .5 + .5), ry: i, s: [.42, .5, .42], c: i % 3 ? 0x75835f : 0x7d7690 }]; }), { shadow: false });
  { // 黑斗篷旅人：純裝飾，站在村東樹宮方向的路旁；無碰撞、無互動、無數值
    const { x, z } = BLACK_CLOAK_TRAVELLER, y = groundY(x, z), cloak = paper(THREE, 0xffffff, { side: THREE.DoubleSide });
    im(new THREE.ConeGeometry(.5, 1.62, 7, 2, true).translate(0, .81, 0), cloak, [{ p: [x, y, z], ry: .4, s: [1, 1, .8], c: 0x17181d }]);
    im(new THREE.SphereGeometry(.24, 7, 5), cloak, [{ p: [x, y + 1.58, z], s: [1, 1.15, 1.1], c: 0x1e2027 }, { p: [x - .1, y + 1.55, z + .15], s: [.62, .75, .5], c: 0x070709 }], { shadow: false }).name = 'black-cloak-traveller';
  }

  return { group };
}

// 特里布拉傳聞紀錄：五點各 40、集滿 200；與驛站六點探索分開，不重複計算。
export function createTribulaRecord({ storage, key = 'f007-tribula-rumours-v1', onComplete } = {}) {
  const ids = new Set(TRIBULA_RUMOURS.map(r => r.id));
  let seen = new Set();
  try {
    const raw = storage?.getItem?.(key);
    const parsed = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) seen = new Set(parsed.filter(id => ids.has(id)));
  } catch { seen = new Set(); }
  const save = () => { try { storage?.setItem?.(key, JSON.stringify([...seen])); } catch {} };
  return {
    record(id) {
      if (!ids.has(id) || seen.has(id)) return { ok: false, count: seen.size, total: ids.size, complete: seen.size === ids.size };
      seen.add(id); save();
      const complete = seen.size === ids.size;
      if (complete) onComplete?.();
      return { ok: true, count: seen.size, total: ids.size, complete };
    },
    has: id => seen.has(id),
    count: () => seen.size,
    total: () => ids.size,
    complete: () => seen.size === ids.size,
    reset() { seen.clear(); save(); },
  };
}
